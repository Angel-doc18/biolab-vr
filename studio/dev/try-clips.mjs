// Development: records the commercial's clips from the local demo stack
// (klass8-studio-demo on 8788 + the Expo web dev server on 8082).
//   node studio/dev/try-clips.mjs <outdir> <en|fr> [clipId,...|-] [topic]
import { recordClips } from '../src/clips.js';
import { demoAccounts } from '../src/accounts.js';
import { TOPICS } from '../topics/index.js';

const [out, lang = 'en', only, topicId = 'commercial'] = process.argv.slice(2);
const topic = TOPICS[topicId];
process.env.STUDIO_CHROME ||= 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const t = Date.now();
const clips = await recordClips(topic, {
  lang,
  baseUrl: 'http://localhost:8082',
  hosts: ['localhost:8082', '127.0.0.1:8788'],
  accounts: demoAccounts(),
  outDir: out,
  shotDir: out,
  only: only && only !== '-' ? only.split(',') : null,
  onClip: (id, n, of) => console.log(`clip ${id} ${n}/${of} at ${((Date.now() - t) / 1000).toFixed(0)} s`),
});
for (const c of Object.values(clips)) console.log(c.id, c.dur, 's', c.frames.length, 'frames', c.focus.length, 'taps');
