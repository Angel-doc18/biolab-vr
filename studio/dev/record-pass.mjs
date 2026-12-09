// Server: records some clips of a topic in the demo school, with no voice-over
// and no rendering. Used for a first pass of a walkthrough, so every AI request
// the demo cannot answer yet is written down (ai-misses.jsonl in the demo) and
// can be answered once by the live API (worker/tools/ai-fill.mjs).
//   docker exec klass8-studio node /repo/studio/dev/record-pass.mjs <topic> <en|fr> <clipIds|-> <outdir>
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { recordClips } from '../src/clips.js';
import { demoAccounts } from '../src/accounts.js';
import { TOPICS } from '../topics/index.js';

const [topicId, lang = 'en', only, out] = process.argv.slice(2);
const DEMO = process.env.STUDIO_DEMO || 'http://demo';
const topic = TOPICS[topicId];
if (!topic || !out) {
  console.error('usage: record-pass.mjs <topic> <en|fr> <clipIds|-> <outdir>');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// a fresh demo school (its seed loads the stored AI answers)
const r = await fetch(`${DEMO}:8090/reset`, { method: 'POST', headers: { 'x-demo-token': process.env.DEMO_CONTROL_TOKEN || '' } });
if (!r.ok) throw new Error(`demo reset failed (${r.status})`);
for (let i = 0; i < 90; i++) {
  const h = await fetch(`${DEMO}:8787/v1/health`).catch(() => null);
  if (h?.ok) break;
  await sleep(2000);
}
const t = Date.now();
const clips = await recordClips(topic, {
  lang,
  baseUrl: `${DEMO}:8081`,
  hosts: ['demo:8081', 'demo:8787'],
  accounts: demoAccounts(),
  outDir: out,
  shotDir: out,
  only: only && only !== '-' ? only.split(',') : null,
  onClip: (id, n, of) => console.log(`clip ${id} ${n}/${of} at ${((Date.now() - t) / 1000).toFixed(0)} s`),
});
for (const c of Object.values(clips)) console.log(`${c.id}: ${c.dur} s, ${c.frames.length} frames, ${c.voices?.length || 0} tutor clips`);
const skipped = join(out, 'skipped.json');
if (existsSync(skipped)) console.log(`skipped: ${readFileSync(skipped, 'utf8')}`);
