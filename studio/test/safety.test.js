// Safety: topics are valid, the stage is self-contained (no network), the
// request guard only lets demo hosts through, the demo refuses real secrets,
// the planner never picks a commercial, and signed file links stay inside
// their job's folder.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate } from '../src/spec.js';
import { TOPICS } from '../topics/index.js';
import { allowed, allowedHosts } from '../src/guard.js';
import { demoProblems } from '../demo/server.mjs';
import { inWindow, planDaily } from '../src/runner.js';
import { stageFile } from '../src/render.js';

test('every topic is valid', () => {
  for (const t of Object.values(TOPICS)) assert.deepEqual(validate(t), [], t.id);
});

test('a broken topic is refused', () => {
  const bad = { ...TOPICS.commercial, features: TOPICS.commercial.features.slice(0, 1), cta: { headline: { en: 'x' } } };
  const p = validate(bad);
  assert.ok(p.some((x) => x.startsWith('features')));
  assert.ok(p.some((x) => x.startsWith('cta')));
  assert.ok(validate({ ...TOPICS['tutorial-signup'], steps: [{ clip: 'nope', title: { en: 'a', fr: 'b' }, say: { en: 'a', fr: 'b' } }] }).some((x) => x.includes('no clip nope')));
});

test('the stage page never reaches the network', () => {
  const html = readFileSync(new URL('../stage/stage.html', import.meta.url), 'utf8');
  // the only http text allowed is the SVG namespace name (never fetched)
  const urls = html.match(/https?:\/\/[^\s"'`)]+/g) || [];
  assert.deepEqual([...new Set(urls)], ['http://www.w3.org/2000/svg']);
  assert.ok(!/<link|<script\s+src|@import/i.test(html), 'no external stylesheet or script');
  // a written stage page refers to files only
  const dir = mkdtempSync(join(tmpdir(), 'k8stage-'));
  mkdirSync(join(dir, 'c'));
  const out = stageFile({ w: 100, h: 100, scenes: [], cuts: [], captions: [], layout: {}, logo: { box: [0, 0, 1, 1], parts: [] } }, { c: { dir: join(dir, 'c'), dur: 1, frames: [{ t: 0, f: '0000.jpg' }] } }, join(dir, 's.html'));
  const written = readFileSync(out, 'utf8');
  const found = (written.match(/(src|url)\(?=?['"]?(https?|file):/g) || []).filter((u) => /https?/.test(u));
  assert.deepEqual(found, []);
  assert.ok(written.includes('file:///') || written.includes('file://'), 'fonts and frames are file URLs');
});

test('the request guard lets only the demo hosts through', () => {
  const hosts = allowedHosts({ STUDIO_DEMO_HOSTS: 'demo:8081,demo:8787' });
  assert.ok(allowed('http://demo:8081/app', hosts));
  assert.ok(allowed('http://demo:8787/v1/me', hosts));
  assert.ok(allowed('data:image/png;base64,AAAA', hosts));
  for (const u of ['https://klass8.com/app', 'https://klass8.ebenesaid.com/v1/health', 'http://klass8-api:8787/v1/me', 'https://fonts.googleapis.com/css', 'http://demo:9999/', 'http://127.0.0.1:8787/']) assert.ok(!allowed(u, hosts), u);
});

test('the demo refuses to start without demo mode or with a real secret', () => {
  assert.ok(demoProblems({}).some((p) => p.includes('DEMO_MODE')));
  assert.deepEqual(demoProblems({ DEMO_MODE: '1', DEMO_CONTROL_TOKEN: 'x', PATH: '/bin' }), []);
  for (const k of ['GROQ_API_KEY', 'FAPSHI_API_KEY', 'GMAIL_APP_PASSWORD', 'BREVO_KEY', 'JWT_SECRET', 'ADMIN_TOKEN']) assert.ok(demoProblems({ DEMO_MODE: '1', [k]: 'value' }).length, k);
});

test('the nightly planner never picks a commercial, once a day', () => {
  const now = Date.UTC(2026, 11, 2, 23, 0);
  const job = planDaily([], TOPICS, { now });
  assert.ok(job && TOPICS[job.topic].kind !== 'commercial');
  assert.equal(planDaily([job], TOPICS, { now: now + 3600_000 }), null);
  assert.equal(planDaily([], { commercial: TOPICS.commercial }, { now }), null);
  assert.ok(inWindow(new Date(Date.UTC(2026, 0, 1, 23)), [22, 4]));
  assert.ok(inWindow(new Date(Date.UTC(2026, 0, 1, 3)), [22, 4]));
  assert.ok(!inWindow(new Date(Date.UTC(2026, 0, 1, 12)), [22, 4]));
});

test('signed file links stay inside their job folder', async () => {
  const root = mkdtempSync(join(tmpdir(), 'k8out-'));
  process.env.STUDIO_OUT = root;
  process.env.STUDIO_QUEUE = join(root, 'queue');
  mkdirSync(join(root, 'job-abcdef12'));
  writeFileSync(join(root, 'job-abcdef12', 'v.mp4'), Buffer.alloc(1000, 7));
  writeFileSync(join(root, 'secret.txt'), 'no');
  const { file } = await import('../../worker/src/routes/studio.js');
  const { signJwt } = await import('../../worker/src/lib/crypto.js');
  const env = { JWT_SECRET: 'test-only-secret-for-signing-links-123456' };
  const tok = (sub, f) => signJwt({ sub, f, kind: 'studio' }, env.JWT_SECRET, 60);
  const ok = await file(new Request('http://x/', { headers: { range: 'bytes=10-19' } }), env, await tok('job-abcdef12', 'v.mp4'));
  assert.equal(ok.status, 206);
  assert.equal(ok.headers.get('content-range'), 'bytes 10-19/1000');
  assert.equal((await ok.arrayBuffer()).byteLength, 10);
  for (const [sub, f] of [['job-abcdef12', '../secret.txt'], ['..', 'secret.txt'], ['job-abcdef12', 'missing.mp4']]) {
    await assert.rejects(file(new Request('http://x/'), env, await tok(sub, f)), /Not found/);
  }
  const other = await signJwt({ sub: 'job-abcdef12', f: 'v.mp4', kind: 'admin' }, env.JWT_SECRET, 60);
  await assert.rejects(file(new Request('http://x/'), env, other), /Not found/);
});
