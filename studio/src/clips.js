// Short purposeful clips of the real app (8 to 12 s each) for the motion
// stage. Each clip signs its demo account in, runs its setup (not filmed),
// waits for the screen to settle (no loading, no spinner), then films its ops
// with the drawn finger, human typing and eased scrolls. Every distinct frame
// is kept with its time (identical frames dropped), so the stage can show the
// right frame for any moment.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALREADY, closeApp, openApp, runOp, settle } from './record.js';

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
  await s.page.getByText(ALREADY).filter({ visible: true }).first().waitFor({ state: 'visible', timeout: 30000 });
}

// Is something loading on the screen (a spinner or a busy region)?
export const isBusy = (page) =>
  page
    .evaluate(() =>
      [...document.querySelectorAll('[role="progressbar"], [aria-busy="true"]')].some((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden';
      })
    )
    .catch(() => false);

// Waits until nothing is loading: the network is quiet and no spinner shows,
// twice in a row (a screen often starts its fetch a moment after it appears).
export async function untilSettled(page, { timeout = 12000 } = {}) {
  const end = Date.now() + timeout;
  await settle(page, 300);
  let calm = 0;
  while (Date.now() < end && calm < 2) {
    calm = (await isBusy(page)) ? 0 : calm + 1;
    await sleep(calm ? 450 : 200);
  }
  await sleep(500); // let any entrance animation finish
  // and make sure the screencast has sent what is on screen now: it only
  // sends a frame when something changes, and skips frames when busy, so a
  // 1 px change no one can see (alpha 0.01) asks for a fresh frame
  await page
    .evaluate(
      () =>
        new Promise((r) => {
          let d = document.getElementById('k8-nudge');
          if (!d) {
            d = document.createElement('div');
            d.id = 'k8-nudge';
            Object.assign(d.style, { position: 'fixed', left: '0px', top: '0px', width: '1px', height: '1px', zIndex: 2147483647, pointerEvents: 'none' });
            document.documentElement.appendChild(d);
          }
          d.style.background = d.style.background === 'rgba(0, 0, 0, 0.01)' ? 'rgba(255, 255, 255, 0.01)' : 'rgba(0, 0, 0, 0.01)';
          requestAnimationFrame(() => requestAnimationFrame(() => r()));
        })
    )
    .catch(() => {});
  await sleep(350);
}

// Loading moments inside a clip: spans where a spinner showed, from samples
// [{ t, b }] taken every ~120 ms.
export function busySpans(samples, pad = 0.08) {
  const out = [];
  let open = null;
  for (const s of samples) {
    if (s.b && open == null) open = Math.max(0, s.t - pad);
    if (!s.b && open != null) {
      out.push([open, s.t + pad]);
      open = null;
    }
  }
  if (open != null && samples.length) out.push([open, samples[samples.length - 1].t + pad]);
  return out;
}

// Cuts the loading spans out of a clip: their frames go, everything after
// moves earlier, so the footage never shows a spinner or a blank page.
export function squeeze(frames, spans, times = []) {
  const cut = (t) => spans.reduce((a, [x, y]) => a + (t >= y ? y - x : t > x ? t - x : 0), 0);
  const inside = (t) => spans.some(([x, y]) => t >= x && t < y);
  const kept = frames.filter((f) => !inside(f.t)).map((f) => ({ ...f, t: f.t - cut(f.t) }));
  if (kept.length) kept[0] = { ...kept[0], t: 0 };
  return { frames: kept, removed: cut(Infinity), times: times.map((t) => t - cut(t)) };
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
  const voiceDir = topic.appVoice ? join(outDir, '_voice') : null;
  const ids = Object.keys(topic.clips).filter((id) => !only || only.includes(id));
  const framesDir = join(outDir, '_raw');
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  const s = await openApp({ baseUrl, hosts, lang, record: true, framesDir, appVoice: voiceDir ? join(outDir, '..', `voice-cache-${lang}`) : null });
  const result = {};
  try {
    await s.startFrames();
    const skipped = {};
    let lastFailed = false;
    for (const [n, id] of ids.entries()) {
      const clip = topic.clips[id];
      if (topic.kind === 'walkthrough' && clip.continue && lastFailed) {
        skipped[id] = 'the step before it failed';
        continue;
      }
      try {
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
      // the page logs when spinners come and go; those moments are cut out after
      await s.page.evaluate(() => {
        window.__k8busy = [];
        window.__k8busyOn = false;
        window.__k8busyCheck?.();
        window.__k8plays = [];
      });
      const samples = async () => {
        const ev = await s.page.evaluate(() => window.__k8busy || []).catch(() => []);
        return ev.map(([ms, b]) => ({ t: s.at(ms) - t0, b })).concat([{ t: s.now() - t0, b: false }]);
      };
      const want = clip.min ?? (topic.kind === 'tutorial' || topic.kind === 'walkthrough' ? 3 : MIN_CLIP);
      const loading = async () => busySpans(await samples(), 0.05).reduce((a, [x, y]) => a + (y - x), 0);
      for (const op of clip.ops) {
        const box = await runOp(s, op, { lang, fast: false, accounts, baseUrl, shotDir });
        if (box) focus.push({ t: s.now() - t0, x: box.x, y: box.y, w: box.width, h: box.height, tap: op.op === 'tap' });
      }
      const left = want + (await loading()) - (s.now() - t0);
      if (left > 0) await sleep(left * 1000);
      await sleep(300);
      const spans = busySpans(await samples(), 0.05);
      const cutTotal = spans.reduce((a, [x, y]) => a + (y - x), 0);
      const t1 = Math.min(s.now(), t0 + (clip.max ?? (topic.kind === 'walkthrough' ? 300 : topic.kind === 'tutorial' ? 30 : MAX_CLIP)) + cutTotal);
      // the tutor's clips played in this take (matched by size to what was served)
      const plays = voiceDir
        ? (await s.page.evaluate(() => window.__k8plays || []).catch(() => []))
            .map(([ms, size]) => ({ t: s.at(ms) - t0, c: [...s.served].reverse().find((x) => x.size === size) }))
            .filter((p) => p.c && p.t >= 0 && p.t <= t1 - t0)
        : [];
      const sq = squeeze(cutFrames(s.frames, t0, t1), spans, [...focus.map((f) => f.t), ...plays.map((p) => p.t)]);
      sq.times.slice(0, focus.length).forEach((t, i) => (focus[i].t = t));
      const voices = plays.map((p, i) => ({ t: Number(sq.times[focus.length + i].toFixed(3)), file: p.c.file, text: p.c.text }));
      const frames = sq.frames;
      if (frames.length < 3) throw Object.assign(new Error(`Clip ${id} (${lang}) has only ${frames.length} frames: the screen did not change.`), { studio: true });
      const dir = join(outDir, id);
      mkdirSync(dir, { recursive: true });
      const index = frames.map((f, i) => {
        const name = `${String(i).padStart(4, '0')}.jpg`;
        copyFileSync(f.file, join(dir, name));
        return { t: Number(f.t.toFixed(3)), f: name };
      });
      const voiceList = voices.map((v, i) => {
        const name = `voice-${String(i).padStart(3, '0')}${v.file.endsWith('.wav') ? '.wav' : '.mp3'}`;
        copyFileSync(v.file, join(dir, name));
        return { t: v.t, f: name, text: v.text };
      });
      result[id] = { id, lang, dur: Number((t1 - t0 - sq.removed).toFixed(3)), frames: index, focus, cutLoading: Number(sq.removed.toFixed(2)), voices: voiceList };
      writeFileSync(join(dir, 'clip.json'), JSON.stringify(result[id]));
      lastFailed = false;
      } catch (e) {
        // a walkthrough goes on without this step; anything else stops here
        if (topic.kind !== 'walkthrough') throw e;
        skipped[id] = String(e?.message || e).slice(0, 600);
        lastFailed = true;
      }
      onClip?.(id, n + 1, ids.length);
    }
    if (Object.keys(skipped).length) writeFileSync(join(outDir, 'skipped.json'), JSON.stringify(skipped, null, 1));
    await s.stopFrames();
    if (s.blocked.length) throw Object.assign(new Error(`The request guard blocked ${s.blocked.length} request(s), for example ${s.blocked[0]}.`), { studio: true });
  } finally {
    await closeApp(s);
    rmSync(framesDir, { recursive: true, force: true });
  }
  return result;
}
