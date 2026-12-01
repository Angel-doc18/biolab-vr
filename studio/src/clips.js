// Short purposeful clips of the real app (8 to 12 s each) for the motion
// stage. Each clip signs its demo account in, runs its setup (not filmed),
// waits for the screen to settle (no loading, no spinner), then films its ops
// with the drawn finger, human typing and eased scrolls. Every distinct frame
// is kept with its time (identical frames dropped), so the stage can show the
// right frame for any moment.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeApp, openApp, runOp, settle } from './record.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const MIN_CLIP = 8; // seconds
export const MAX_CLIP = 12;

// The demo account for a clip in a language: French takes use the *_fr accounts.
export const accountFor = (key, lang) => (lang === 'fr' ? `${key}_fr` : key);

// Signs out (memory, storage) and signs the account in.
async function signIn(s, key, { lang, accounts, baseUrl, shotDir }) {
  await s.context.clearCookies().catch(() => {});
  await s.page.goto(new URL('/', baseUrl).toString(), { waitUntil: 'domcontentloaded' });
  await s.page.evaluate(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
  });
  await runOp(s, { op: 'login', account: key }, { lang, fast: true, accounts, baseUrl, shotDir });
}

// Nobody signed in: the welcome screen after the opening animation.
async function signedOut(s, { lang, baseUrl }) {
  await s.context.clearCookies().catch(() => {});
  await s.page.goto(new URL('/', baseUrl).toString(), { waitUntil: 'domcontentloaded' });
  await s.page.evaluate(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
  });
  await s.page.goto(new URL('/', baseUrl).toString(), { waitUntil: 'domcontentloaded' });
  await s.page.getByText(lang === 'fr' ? 'J’ai déjà un compte' : 'I already have an account').first().waitFor({ state: 'visible', timeout: 30000 });
}

// Waits until nothing is loading: the network is quiet and no spinner shows.
export async function untilSettled(page, { timeout = 12000 } = {}) {
  const end = Date.now() + timeout;
  await settle(page, 300);
  while (Date.now() < end) {
    const busy = await page
      .evaluate(() => [...document.querySelectorAll('[role="progressbar"]')].some((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden'))
      .catch(() => false);
    if (!busy) break;
    await sleep(200);
  }
  await sleep(700); // let any entrance animation finish
}

// Keeps the frames of [t0, t1] (times from the session's clock), dropping
// identical ones; the last frame before t0 becomes the clip's first frame.
export function cutFrames(all, t0, t1) {
  const before = [...all].reverse().find((f) => f.t <= t0);
  const inside = all.filter((f) => f.t > t0 && f.t <= t1);
  const list = before ? [{ ...before, t: t0 }, ...inside] : inside;
  const out = [];
  let last = null;
  for (const f of list) {
    const hash = f.hash || createHash('md5').update(readFileSync(f.file)).digest('hex');
    if (hash === last) continue;
    last = hash;
    out.push({ file: f.file, t: Math.max(0, f.t - t0), hash });
  }
  return out;
}

// Records every clip of a topic in one language into outDir/<clip>/.
// Returns { [clipId]: { dur, frames: [{ t, f }], focus: [...] } }.
export async function recordClips(topic, { lang, baseUrl, hosts, accounts, outDir, shotDir, onClip, only }) {
  const ids = Object.keys(topic.clips).filter((id) => !only || only.includes(id));
  const framesDir = join(outDir, '_raw');
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  const s = await openApp({ baseUrl, hosts, lang, record: true, framesDir });
  const result = {};
  try {
    await s.startFrames();
    for (const [n, id] of ids.entries()) {
      const clip = topic.clips[id];
      if (!clip.continue) {
        if (clip.account) await signIn(s, accountFor(clip.account, lang), { lang, accounts, baseUrl, shotDir });
        else await signedOut(s, { lang, baseUrl });
        await untilSettled(s.page);
        for (const op of clip.setup || []) {
          await runOp(s, op, { lang, fast: true, accounts, baseUrl, shotDir });
          await untilSettled(s.page, { timeout: 6000 });
        }
      }
      await untilSettled(s.page);
      const t0 = s.now();
      const focus = [];
      for (const op of clip.ops) {
        const box = await runOp(s, op, { lang, fast: false, accounts, baseUrl, shotDir });
        if (box) focus.push({ t: s.now() - t0, x: box.x, y: box.y, w: box.width, h: box.height, tap: op.op === 'tap' });
      }
      const left = (clip.min ?? (topic.kind === 'tutorial' ? 3 : MIN_CLIP)) - (s.now() - t0);
      if (left > 0) await sleep(left * 1000);
      await sleep(300);
      const t1 = Math.min(s.now(), t0 + (topic.kind === 'tutorial' ? 30 : MAX_CLIP));
      const frames = cutFrames(s.frames, t0, t1);
      if (frames.length < 3) throw Object.assign(new Error(`Clip ${id} (${lang}) has only ${frames.length} frames: the screen did not change.`), { studio: true });
      const dir = join(outDir, id);
      mkdirSync(dir, { recursive: true });
      const index = frames.map((f, i) => {
        const name = `${String(i).padStart(4, '0')}.jpg`;
        copyFileSync(f.file, join(dir, name));
        return { t: Number(f.t.toFixed(3)), f: name };
      });
      result[id] = { id, lang, dur: Number((t1 - t0).toFixed(3)), frames: index, focus };
      writeFileSync(join(dir, 'clip.json'), JSON.stringify(result[id]));
      onClip?.(id, n + 1, ids.length);
    }
    await s.stopFrames();
    if (s.blocked.length) throw Object.assign(new Error(`The request guard blocked ${s.blocked.length} request(s), for example ${s.blocked[0]}.`), { studio: true });
  } finally {
    await closeApp(s);
    rmSync(framesDir, { recursive: true, force: true });
  }
  return result;
}
