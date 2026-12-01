// Development: a short take of the local web app (klass8-web-local + the
// local test API), to check the recorder. Not used in production.
//   node studio/dev/try-record.mjs <outdir>
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, openApp, runTopic } from '../src/record.js';
import { framesToClip } from '../src/frames.js';

const out = process.argv[2];
mkdirSync(out, { recursive: true });
const topic = {
  id: 'try',
  kind: 'tutorial',
  title: { en: 'Try', fr: 'Essai' },
  start: '/',
  chapters: [
    {
      title: { en: 'Log in', fr: 'Connexion' },
      steps: [
        { ops: [{ op: 'expect', target: { text: 'I already have an account' } }], say: { en: 'Welcome.', fr: 'Bienvenue.' } },
        { ops: [{ op: 'tap', target: { text: 'I already have an account' } }], say: { en: 'Open the log in screen.', fr: 'x' } },
        { ops: [{ op: 'type', target: { placeholder: '6XX XX XX XX or email' }, value: 'amina.test@example.com' }], say: { en: 'Type your email.', fr: 'x' } },
        { ops: [{ op: 'scroll', by: 300 }, { op: 'scroll', by: -300 }], say: { en: 'Scroll.', fr: 'x' } },
      ],
    },
  ],
};
const hosts = ['localhost:8082', '127.0.0.1:8788'];
const baseUrl = 'http://localhost:8082';
const t = Date.now();
const study = await openApp({ baseUrl, hosts, lang: 'en', chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  await runTopic(study, topic, { lang: 'en', baseUrl, study: true, shotDir: out });
  console.log('study ok in', Date.now() - t, 'ms');
} finally {
  await closeApp(study);
}
const take = await openApp({ baseUrl, hosts, lang: 'en', record: true, framesDir: join(out, 'frames'), chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
let timeline;
try {
  timeline = await runTopic(take, topic, { lang: 'en', baseUrl, durations: [2, 2.5, 3, 2], shotDir: out });
} finally {
  await closeApp(take);
}
const end = timeline[timeline.length - 1].end + 0.8;
console.log('take:', take.frames.length, 'frames,', end.toFixed(1), 's; steps:', timeline.map((s) => `${s.start.toFixed(1)}-${s.end.toFixed(1)}`).join(' '));
await framesToClip(take.frames, end, join(out, 'take.mp4'), out);
console.log('clip written in', Date.now() - t, 'ms');
