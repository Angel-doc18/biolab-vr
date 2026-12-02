// Renders a plan on the motion stage: headless Chromium at the output size
// (device scale 1, every non-file request blocked), seek(i / fps) for every
// frame, a JPEG (q94) of each, piped straight into ffmpeg (libx264 crf 17).
// Same plan in, same video out; the sound is laid on the same clock.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const STAGE = join(HERE, '..', 'stage', 'stage.html');
const FONTS = resolve(process.env.STUDIO_FONTS || join(HERE, '..', 'assets', 'fonts'));
const FFMPEG = process.env.STUDIO_FFMPEG || 'ffmpeg';
const THREADS = process.env.STUDIO_THREADS || '2';
const fileUrl = (p) => pathToFileURL(p).href;

// Writes the stage page for a plan (fonts and frames as file URLs).
export function stageFile(plan, clipDirs, out) {
  const clips = {};
  for (const [id, c] of Object.entries(clipDirs)) clips[id] = { base: `${fileUrl(c.dir)}/`, dur: c.dur, frames: c.frames.map((f) => ({ t: f.t, f: f.f })) };
  const full = { ...plan, clips };
  const html = readFileSync(STAGE, 'utf8')
    .replaceAll('__FONTS__', fileUrl(FONTS))
    .replace('__PLAN__', JSON.stringify(full).replace(/</g, '\\u003c'));
  writeFileSync(out, html);
  return out;
}

async function openStage(file, plan) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.STUDIO_CHROME || undefined,
    args: ['--allow-file-access-from-files', '--force-device-scale-factor=1', '--disable-background-networking', '--no-first-run', '--disable-dev-shm-usage', '--hide-scrollbars', '--font-render-hinting=none'],
  });
  const context = await browser.newContext({ viewport: { width: plan.w, height: plan.h }, deviceScaleFactor: 1 });
  const blocked = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    blocked.push(url);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(fileUrl(file), { waitUntil: 'load' });
  await page.evaluate(() => window.stageReady);
  if (errors.length) throw Object.assign(new Error(`The stage failed: ${errors.slice(0, 3).join(' | ')}`), { studio: true });
  const cdp = await context.newCDPSession(page);
  return { browser, page, cdp, blocked, errors };
}

async function shot(s, t) {
  await s.page.evaluate((x) => window.seek(x), t);
  const { data } = await s.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true });
  return Buffer.from(data, 'base64');
}

// The whole video (no sound): returns seconds per frame.
export async function renderVideo(file, plan, out, { from = 0, to = plan.total, onProgress } = {}) {
  const s = await openStage(file, plan);
  const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-threads', THREADS, '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(plan.fps), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', String(plan.fps), '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => (err = (err + d).slice(-3000)));
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg (stage) failed: ${err.trim().split('\n').slice(-3).join(' | ')}`)))));
  const n0 = Math.round(from * plan.fps);
  const n1 = Math.round(to * plan.fps);
  const t0 = Date.now();
  try {
    for (let i = n0; i < n1; i++) {
      const buf = await shot(s, i / plan.fps);
      if (!ff.stdin.write(buf)) await once(ff.stdin, 'drain');
      if (onProgress && (i - n0) % 30 === 0) onProgress((i - n0) / (n1 - n0), (Date.now() - t0) / 1000 / Math.max(1, i - n0 + 1));
    }
    ff.stdin.end();
    await done;
  } finally {
    await s.browser.close().catch(() => {});
  }
  if (s.blocked.length) throw Object.assign(new Error(`The stage tried the network: ${s.blocked[0]}`), { studio: true });
  return (Date.now() - t0) / 1000 / Math.max(1, n1 - n0);
}

// Still frames (previews, thumbnails): [{ t, out }]
export async function renderStills(file, plan, list) {
  const s = await openStage(file, plan);
  try {
    for (const { t, out } of list) writeFileSync(out, await shot(s, t));
  } finally {
    await s.browser.close().catch(() => {});
  }
  if (s.blocked.length) throw Object.assign(new Error(`The stage tried the network: ${s.blocked[0]}`), { studio: true });
  return list.map((x) => x.out);
}
