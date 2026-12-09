// The Studio's job runner (one job at a time). Jobs are JSON files in the
// queue folder; the admin console (and tools/enqueue.js) adds them, the
// runner claims the oldest waiting one when allowed (inside the night window,
// or at once when an owner asked "Run now"), resets the demo school, makes the
// video and writes the result next to it. Low priority (nice 19, idle I/O,
// container limits), refuses to start under 8 GB free disk, fails a job that
// runs over 3 hours. Files live outside any public folder.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statfsSync, statSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { demoAccounts } from './accounts.js';
import { makeVideo } from './commercial.js';
import { TOPICS } from '../topics/index.js';
import { compose, FEATURES, ORDER, pickFeatures } from '../topics/library.js';
import { validate } from './spec.js';

const QUEUE = process.env.STUDIO_QUEUE || '/queue';
const OUT = process.env.STUDIO_OUT || '/out';
const WORK = process.env.STUDIO_WORK || '/work';
const DEMO = process.env.STUDIO_DEMO || 'http://demo';
const TICK = Number(process.env.STUDIO_TICK || 60) * 1000;
const MAX_HOURS = 3;
const KEEP_DAYS = 7;

export const readJob = (f) => JSON.parse(readFileSync(f, 'utf8'));
function writeJob(job) {
  const f = join(QUEUE, `${job.id}.json`);
  writeFileSync(`${f}.tmp`, JSON.stringify(job, null, 2));
  renameSync(`${f}.tmp`, f);
}
export const jobs = () => readdirSync(QUEUE).filter((f) => f.endsWith('.json') && !['settings.json', 'catalogue.json', 'features.json'].includes(f)).map((f) => readJob(join(QUEUE, f))).sort((a, b) => a.createdAt - b.createdAt);
function settings() {
  try {
    return JSON.parse(readFileSync(join(QUEUE, 'settings.json'), 'utf8'));
  } catch {
    return { window: [22, 4], daily: true, lang: 'en' };
  }
}
export function inWindow(date, [from, to]) {
  const h = date.getUTCHours();
  return from <= to ? h >= from && h < to : h >= from || h < to;
}
const freeGB = (dir) => {
  const s = statfsSync(dir);
  return (s.bavail * s.bsize) / 1e9;
};

async function resetDemo() {
  const r = await fetch(`${DEMO}:8090/reset`, { method: 'POST', headers: { 'x-demo-token': process.env.DEMO_CONTROL_TOKEN || '' } });
  if (!r.ok) throw new Error(`demo reset failed (${r.status})`);
}

// What the console may ask for.
function catalogue() {
  const list = Object.values(TOPICS).map((t) => ({ id: t.id, kind: t.kind, title: t.title, summary: t.summary }));
  writeFileSync(join(QUEUE, 'catalogue.json'), JSON.stringify(list, null, 2));
  // the benefits a request in plain words can choose from
  writeFileSync(join(QUEUE, 'features.json'), JSON.stringify(ORDER.map((id) => ({ id, headline: FEATURES[id].headline.en, keywords: FEATURES[id].keywords })), null, 2));
}

// At most one automatic video a day, inside the night window: the topic never
// made first, then the one made longest ago. Never a commercial.
export function planDaily(all, topics, { now = Date.now(), lang = 'en' } = {}) {
  const today = new Date(now).toISOString().slice(0, 10);
  // the night window crosses midnight: "once a day" means none in the last 20 hours
  if (all.some((j) => j.requestedBy === 'planner' && now - j.createdAt < 20 * 3600_000)) return null;
  // a walkthrough is made with its AI passes first (server/walkthrough.sh), never by the planner
  const choices = Object.values(topics).filter((t) => t.kind !== 'commercial' && t.kind !== 'walkthrough');
  if (!choices.length) return null;
  const last = (id) => Math.max(0, ...all.filter((j) => j.topic === id && j.status === 'ready').map((j) => j.finishedAt || 0));
  const pick = choices.sort((a, b) => last(a.id) - last(b.id))[0];
  return { id: `${today}-${pick.id}-${lang}-auto`, kind: pick.kind, topic: pick.id, lang, formats: ['tiktok', 'youtube'], status: 'waiting', runNow: false, requestedBy: 'planner', createdAt: now };
}

// Keeps the newest finished commercial per language, and nothing older than 7 days.
function tidy() {
  for (const j of jobs().filter((x) => x.deleteFiles)) {
    rmSync(join(OUT, j.id), { recursive: true, force: true });
    rmSync(join(OUT, `${j.id}.log`), { force: true });
    writeJob({ ...j, deleteFiles: false, files: {} });
  }
  const all = jobs();
  const ready = all.filter((j) => j.status === 'ready');
  const newest = {};
  for (const j of ready.filter((x) => x.topic === 'commercial')) if (!newest[j.lang] || j.finishedAt > newest[j.lang].finishedAt) newest[j.lang] = j;
  for (const j of all) {
    const old = j.finishedAt && Date.now() - j.finishedAt > KEEP_DAYS * 86400_000;
    // kept videos (the website's full commercial, or any an owner kept) stay for good
    if (j.keep) continue;
    const superseded = j.status === 'ready' && j.kind === 'commercial' && j.topic === 'commercial' && newest[j.lang] && newest[j.lang].id !== j.id;
    if ((old || superseded) && existsSync(join(OUT, j.id))) {
      rmSync(join(OUT, j.id), { recursive: true, force: true });
      writeJob({ ...j, status: j.status === 'ready' ? 'deleted' : j.status, files: {}, deletedAt: Date.now(), note: superseded ? 'replaced by a newer commercial' : 'older than 7 days' });
    }
  }
}

let busy = false;
async function tick() {
  if (busy) return;
  const all = jobs();
  // a job left running by a restart, or over 3 hours, has failed
  for (const j of all.filter((x) => x.status === 'running')) writeJob({ ...j, status: 'failed', error: 'The Studio restarted while this video was being made.', finishedAt: Date.now() });
  const now = new Date();
  const s = settings();
  if (s.daily !== false && inWindow(now, s.window || [22, 4])) {
    const auto = planDaily(jobs(), TOPICS, { lang: s.lang || 'en' });
    if (auto) writeJob(auto);
  }
  const job = jobs().find((j) => j.status === 'waiting' && (j.runNow || inWindow(now, s.window || [22, 4])));
  if (!job) return tidy();
  if (freeGB(OUT) < 8) {
    writeJob({ ...job, note: `Waiting: only ${freeGB(OUT).toFixed(1)} GB free on the disk (8 GB needed).` });
    return;
  }
  busy = true;
  const log = join(OUT, `${job.id}.log`);
  const say = (m) => appendFileSync(log, `${new Date().toISOString()} ${m}\n`);
  let state = { ...job, status: 'running', startedAt: Date.now(), stage: 'starting', progress: 0, note: null };
  writeJob(state);
  // the complete film (about 5 minutes, two formats) may take longer than a commercial
  const hours = job.topic === 'film' ? 6 : /-tour$/.test(job.topic) ? 16 : MAX_HOURS;
  const timer = setTimeout(() => {
    say(`over ${hours} hours: stopped`);
    writeJob({ ...state, status: 'failed', error: `The video took more than ${hours} hours.`, finishedAt: Date.now() });
    process.exit(1); // the container restarts clean
  }, hours * 3600_000);
  try {
    // a video asked for in plain words carries its own selection of benefits
    const spec = job.spec && { ...job.spec, features: job.spec.features?.length ? job.spec.features : pickFeatures(job.spec.prompt, job.spec.duration) };
    const topic = spec ? compose({ ...spec, id: spec.id || 'commercial-custom' }) : TOPICS[job.topic];
    if (!topic) throw new Error(`No topic ${job.topic}.`);
    const problems = validate(topic);
    if (problems.length) throw new Error(`This video cannot be made: ${problems.slice(0, 3).join('; ')}`);
    say(`start ${job.kind} ${job.topic} ${job.lang}`);
    await resetDemo();
    const work = join(WORK, job.id);
    const out = join(OUT, job.id);
    let last = 0;
    const onStage = (stage, p = 0, spf) => {
      if (Date.now() - last < 4000 && p < 1) return;
      last = Date.now();
      state = { ...state, stage, progress: Math.round(p * 100), secondsPerFrame: spf ? Number(spf.toFixed(3)) : state.secondsPerFrame };
      writeJob(state);
      say(`${stage} ${Math.round(p * 100)}%${spf ? ` ${spf.toFixed(2)} s/frame` : ''}`);
    };
    const result = await makeVideo({
      topic,
      lang: job.lang,
      work,
      out,
      formats: job.formats || ['tiktok', 'youtube'],
      record: { baseUrl: `${DEMO}:8081`, hosts: ['demo:8081', 'demo:8787'], accounts: demoAccounts() },
      onStage,
    });
    const files = Object.fromEntries(Object.entries(result.files).map(([k, v]) => [k, v.split(/[\\/]/).pop()]));
    rmSync(work, { recursive: true, force: true });
    state = { ...state, status: 'ready', stage: 'done', progress: 100, files, report: result.report, finishedAt: Date.now(), sizes: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, statSync(join(out, f)).size])) };
    writeJob(state);
    say(`ready in ${((Date.now() - state.startedAt) / 60000).toFixed(1)} min`);
  } catch (e) {
    say(`failed: ${e.stack || e.message}`);
    writeJob({ ...state, status: 'failed', error: String(e.message || e).slice(0, 1500), finishedAt: Date.now() });
  } finally {
    clearTimeout(timer);
    busy = false;
    tidy();
  }
}

if (process.argv[1]?.endsWith('runner.js')) {
  mkdirSync(QUEUE, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  console.log(`studio runner: queue ${QUEUE}, out ${OUT}, tick ${TICK / 1000} s`);
  catalogue();
  tick();
  setInterval(tick, TICK);
}
