// Development: still frames of every scene (both formats) from recorded clips,
// to look at the design in seconds before a full render.
//   node studio/dev/preview.mjs <clipsDir> <outDir> <en|fr> [topic]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { TOPICS } from '../topics/index.js';
import { loadClips, voiceFor } from '../src/commercial.js';
import { buildPlan, buildTutorialPlan } from '../src/plan.js';
import { renderStills, stageFile } from '../src/render.js';

const [clipsDir, out, lang = 'en', topicId = 'commercial'] = process.argv.slice(2);
const topic = TOPICS[topicId];
process.env.STUDIO_CHROME ||= 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync(out, { recursive: true });
const clips = loadClips(clipsDir, Object.keys(topic.clips));
const voice = await voiceFor(topic, lang, join(out, 'voice'));
for (const fmt of ['tiktok', 'youtube']) {
  const { plan } = (topic.kind === 'tutorial' ? buildTutorialPlan : buildPlan)({ topic, lang, fmt, voice, clips });
  console.log(fmt, 'total', plan.total, 'scenes', plan.scenes.map((s) => `${s.type}@${s.start.toFixed(1)}`).join(' '));
  const page = stageFile(plan, clips, join(out, `stage-${fmt}.html`));
  const times = [];
  for (const s of plan.scenes) {
    const d = s.end - s.start;
    const at = s.type === 'hook' ? [s.lines[0].start + 0.9, s.lines[s.lines.length - 1].start + 0.6] : s.type === 'reveal' ? [1.6, d - 0.4] : topic.kind === 'tutorial' ? [d * 0.6] : [d * 0.55, d - 0.6];
    for (const a of at) times.push(s.start + a);
  }
  times.push(plan.cuts[1] - 0.15, plan.cuts[1]);
  const t0 = Date.now();
  await renderStills(page, plan, times.map((t, i) => ({ t, out: join(out, `${fmt}-${String(i).padStart(2, '0')}.jpg`) })));
  console.log(fmt, times.length, 'stills in', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
