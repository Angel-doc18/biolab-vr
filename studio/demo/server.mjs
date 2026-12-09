// The Studio's demo stack in one process: a fresh seeded demo school, the
// Klass8 API (the same code as production) in demo mode, the app's web build,
// and a small control port the Studio uses to reset the data before a take.
//
// It refuses to start unless DEMO_MODE=1, and refuses when any real secret is
// in its environment: the API child gets a clean environment with a random
// signing key made here, so no AI, email, SMS, payment or push key can reach
// it, and nothing it does leaves the demo. Run on a Docker network with no
// route to the internet (see studio/docker-compose.yml).
//
//   DEMO_MODE=1                     required
//   DEMO_DATA      /demo-data       where the demo database lives (wiped on reset)
//   DEMO_APPDATA   appdata.json     from studio/demo/appdata.cjs
//   DEMO_PRACTICE  practice-papers.json (from worker/tools/build-practice.cjs)
//   DEMO_API_PORT  8787             the API
//   DEMO_WEB_DIR   (optional)       the web build to serve on DEMO_WEB_PORT (8081)
//   DEMO_ORIGINS   allowed browser origins for the API (comma separated)
//   DEMO_CONTROL_PORT 8090          GET /health, POST /reset (header x-demo-token = DEMO_CONTROL_TOKEN)
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKER = resolve(HERE, '..', '..', 'worker');

// ---------- refuse anything that is not a demo ----------
export function demoProblems(env) {
  const out = [];
  if (env.DEMO_MODE !== '1') out.push('DEMO_MODE must be 1');
  const allowed = new Set(['DEMO_CONTROL_TOKEN']);
  const secretish = /(KEY|SECRET|TOKEN|PASSWORD|PASS|GROQ|GEMINI|OPENAI|ANTHROPIC|MISTRAL|DEEPSEEK|OPENROUTER|FAPSHI|BREVO|GMAIL|SMTP|TWILIO|FCM|AWS_|STRIPE|VOICE_URL)/i;
  for (const [k, v] of Object.entries(env)) if (v && secretish.test(k) && !allowed.has(k)) out.push(`refusing to run with ${k} set`);
  return out;
}

const MAIN = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const problems = MAIN ? demoProblems(process.env) : [];
if (problems.length) {
  console.error(`demo: not starting. ${problems.join('; ')}`);
  process.exit(1);
}

const DATA = process.env.DEMO_DATA || '/demo-data';
const API_PORT = Number(process.env.DEMO_API_PORT || 8787);
const WEB_PORT = Number(process.env.DEMO_WEB_PORT || 8081);
const CONTROL_PORT = Number(process.env.DEMO_CONTROL_PORT || 8090);
const WEB_DIR = process.env.DEMO_WEB_DIR || '';
const CONTROL_TOKEN = process.env.DEMO_CONTROL_TOKEN || '';

let api = null;
let busy = Promise.resolve();
let state = { ready: false, seededAt: null, lastError: null };

function seed() {
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, [join(HERE, 'seed.mjs'), DATA, process.env.DEMO_APPDATA || join(HERE, 'build', 'appdata.json'), process.env.DEMO_PRACTICE || join(HERE, 'build', 'practice-papers.json')], {
      env: { PATH: process.env.PATH, DEMO_MODE: '1', NODE_NO_WARNINGS: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    p.stdout.on('data', (d) => (log += d));
    p.stderr.on('data', (d) => (log += d));
    p.on('close', (code) => (code === 0 ? done(log) : fail(new Error(`seed failed: ${log.slice(-600)}`))));
  });
}

function startApi() {
  api = spawn(process.execPath, [join(WORKER, 'server', 'main.js')], {
    // a clean environment: nothing from outside but the path
    env: {
      PATH: process.env.PATH,
      NODE_NO_WARNINGS: '1',
      DEMO_MODE: '1',
      DATA_DIR: DATA,
      // real AI replies for the films' requests (worker/tools/ai-fill.mjs), beside the app data
      DEMO_AI_REPLIES: join(dirname(process.env.DEMO_APPDATA || join(HERE, 'build', 'appdata.json')), 'ai-replies.json'),
      PORT: String(API_PORT),
      JWT_SECRET: randomBytes(32).toString('hex'),
      ALLOWED_ORIGINS: process.env.DEMO_ORIGINS || `http://localhost:${WEB_PORT}`,
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  const me = api;
  me.on('exit', (code, signal) => {
    if (api === me) {
      state.ready = false;
      console.error(`demo: the API stopped (${signal || code})`);
    }
  });
}

function stopApi() {
  // the process being stopped, not whatever `api` holds later (a reset starts a new one)
  const old = api;
  return new Promise((done) => {
    if (!old || old.exitCode != null) return done();
    const force = setTimeout(() => old.kill('SIGKILL'), 5000);
    old.once('exit', () => {
      clearTimeout(force);
      done();
    });
    old.kill('SIGTERM');
  });
}

async function waitHealthy() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${API_PORT}/v1/health`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('the demo API did not come up');
}

// Fresh data, under a lock (one reset at a time).
export function reset() {
  const run = busy.then(async () => {
    state.ready = false;
    await stopApi();
    await seed();
    startApi();
    await waitHealthy();
    state = { ready: true, seededAt: Date.now(), lastError: null };
  });
  busy = run.catch((e) => {
    state.lastError = e.message;
  });
  return run;
}

// ---------- the web build (single-page app) ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
function serveWeb(req, res) {
  const url = new URL(req.url, 'http://x');
  let rel = decodeURIComponent(url.pathname).replace(/^\/app(?=\/|$)/, '') || '/';
  let file = normalize(join(WEB_DIR, rel));
  if (!file.startsWith(normalize(WEB_DIR))) return res.writeHead(404).end();
  if (!existsSync(file) || statSync(file).isDirectory()) file = existsSync(join(file, 'index.html')) ? join(file, 'index.html') : join(WEB_DIR, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  createReadStream(file).pipe(res);
}

const sameToken = (a) => {
  if (!CONTROL_TOKEN || !a) return false;
  const x = Buffer.from(String(a));
  const y = Buffer.from(CONTROL_TOKEN);
  return x.length === y.length && timingSafeEqual(x, y);
};

if (MAIN) {
  if (WEB_DIR) http.createServer(serveWeb).listen(WEB_PORT, () => console.log(`demo web on ${WEB_PORT}`));
  http
    .createServer(async (req, res) => {
      const send = (code, body) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body));
      if (req.method === 'GET' && req.url === '/health') return send(state.ready ? 200 : 503, state);
      if (req.method === 'POST' && req.url === '/reset') {
        if (!sameToken(req.headers['x-demo-token'])) return send(403, { error: 'forbidden' });
        try {
          await reset();
          return send(200, state);
        } catch (e) {
          return send(500, { error: e.message });
        }
      }
      send(404, { error: 'not found' });
    })
    .listen(CONTROL_PORT, () => console.log(`demo control on ${CONTROL_PORT}`));
  reset().then(
    () => console.log('demo ready'),
    (e) => console.error(`demo: ${e.message}`)
  );
  const quit = async () => {
    await stopApi();
    process.exit(0);
  };
  process.on('SIGTERM', quit);
  process.on('SIGINT', quit);
}
