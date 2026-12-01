// Brand pieces drawn once with Chromium as transparent PNGs (then cached):
// the Klass8 logo (vectors from src/ui/brand.js; white on dark), the rounded
// window mask and its soft shadow for the phone footage (9:16), and the
// device frame for the 16:9 layout.
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const APP = resolve(process.env.STUDIO_APP || join(process.cwd(), '..'));

// The logo's vector parts, read from the app's own brand file.
function logoParts() {
  const src = readFileSync(join(APP, 'src', 'ui', 'brand.js'), 'utf8');
  const block = src.slice(src.indexOf('export const LOGO = {'));
  const parts = [...block.matchAll(/(\w+): \{ fill: '(#[0-9A-Fa-f]{6})', box: \[[^\]]+\], d: '([^']+)' \}/g)].map((m) => ({ id: m[1], fill: m[2], d: m[3] }));
  const box = block.match(/box: \[(\d+), (\d+), (\d+), (\d+)\]/).slice(1).map(Number);
  return { parts, box };
}

async function render(html, { width, height, file }) {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.STUDIO_CHROME || undefined });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${html}</body></html>`);
    await page.screenshot({ path: file, omitBackground: true });
  } finally {
    await browser.close();
  }
  return file;
}

// The logo: { dark: true } draws the navy parts white (for dark backgrounds).
export async function logo(dir, { width = 600, dark = false } = {}) {
  const file = join(dir, `logo-${width}-${dark ? 'light' : 'brand'}.png`);
  if (existsSync(file)) return file;
  const { parts, box } = logoParts();
  const [l, t, r, b] = box;
  const w = r - l;
  const h = b - t;
  const height = Math.round((width * h) / w);
  const paths = parts.map((p) => `<path d="${p.d}" fill="${dark && /^#0/.test(p.fill) ? '#ffffff' : p.fill}"/>`).join('');
  return render(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${l} ${t} ${w} ${h}" width="${width}" height="${height}">${paths}</svg>`, { width, height, file });
}

// A rounded rectangle: the mask (white on transparent) or its soft shadow.
export async function rounded(dir, { width, height, radius, shadow = false }) {
  const pad = shadow ? 60 : 0;
  const file = join(dir, `${shadow ? 'shadow' : 'mask'}-${width}x${height}-${radius}.png`);
  if (existsSync(file)) return file;
  const style = shadow
    ? `position:absolute;left:${pad}px;top:${pad + 18}px;width:${width}px;height:${height}px;border-radius:${radius}px;background:rgba(0,8,40,0.55);filter:blur(28px)`
    : `position:absolute;left:0;top:0;width:${width}px;height:${height}px;border-radius:${radius}px;background:#fff`;
  return render(`<div style="${style}"></div>`, { width: width + pad * 2, height: height + pad * 2, file });
}

// The device frame for 16:9: a dark rounded phone body with a thin rim and a
// transparent screen; the footage goes under it. Returns the frame and where
// the screen sits inside it.
export async function deviceFrame(dir, { screenW, screenH }) {
  const bezel = Math.round(screenW * 0.045);
  const radius = Math.round(screenW * 0.13);
  const W = screenW + bezel * 2;
  const H = screenH + bezel * 2;
  const pad = 70;
  const file = join(dir, `device-${screenW}x${screenH}.png`);
  const screen = { x: pad + bezel, y: pad + bezel, w: screenW, h: screenH, frameW: W + pad * 2, frameH: H + pad * 2 };
  if (existsSync(file)) return { file, screen };
  const html = `
<div style="position:absolute;left:${pad}px;top:${pad + 26}px;width:${W}px;height:${H}px;border-radius:${radius + bezel}px;background:rgba(0,6,30,.55);filter:blur(34px)"></div>
<div style="position:absolute;left:${pad}px;top:${pad}px;width:${W}px;height:${H}px;border-radius:${radius + bezel}px;background:linear-gradient(145deg,#1c2433,#0b0f18 55%,#1a2130);box-shadow:inset 0 0 0 2px rgba(255,255,255,.10)"></div>
<div style="position:absolute;left:${pad + bezel}px;top:${pad + bezel}px;width:${screenW}px;height:${screenH}px;border-radius:${radius}px;background:#000;box-shadow:0 0 0 1px rgba(255,255,255,.06)"></div>`;
  await render(html, { width: W + pad * 2, height: H + pad * 2, file });
  return { file, screen };
}

export function assetDir(root) {
  const dir = join(root, 'assets');
  mkdirSync(dir, { recursive: true });
  return dir;
}
