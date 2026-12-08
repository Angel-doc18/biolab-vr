// The take: the app in a phone-sized Chromium (390 x 844, scale 2, touch),
// held to the demo hosts by the request guard. A drawn finger glides to each
// target (smootherstep), a ripple marks each tap, typing goes at a human
// pace, scrolls ease, and each step holds until its narration is said.
// Frames come from the DevTools screencast (JPEG with timestamps), later set
// to a constant 30 fps by ffmpeg.
//
// The same runner does the study (dry run): no frames, short pauses, every
// op checked; a missing element fails the job before anything is recorded.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { guardContext } from './guard.js';
import { inLang, stepsOf } from './spec.js';

export const VIEW = { width: 390, height: 844, scale: 2 };
// the welcome screen's sign-in link, in either language
export const ALREADY = /^(I already have an account|J’ai déjà un compte)$/;

// ---------- the finger and the ripple, drawn in the page ----------
const OVERLAY = () => {
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep
  const make = () => {
    if (document.getElementById('k8-finger')) return;
    const f = document.createElement('div');
    f.id = 'k8-finger';
    Object.assign(f.style, {
      position: 'fixed', left: '0px', top: '0px', width: '42px', height: '42px', marginLeft: '-21px', marginTop: '-21px',
      borderRadius: '50%', background: 'rgba(255,255,255,0.55)', border: '2px solid rgba(2,40,123,0.55)',
      boxShadow: '0 4px 14px rgba(2,40,123,0.35)', zIndex: 2147483647, pointerEvents: 'none', opacity: '0',
      transition: 'opacity 220ms ease, transform 120ms ease', transform: 'translate(195px, 600px) scale(1)',
    });
    document.documentElement.appendChild(f);
    window.__k8 = { x: 195, y: 600 };
  };
  window.__k8finger = (x, y, ms) =>
    new Promise((done) => {
      make();
      const f = document.getElementById('k8-finger');
      f.style.opacity = '1';
      const from = { ...window.__k8 };
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / Math.max(1, ms));
        const e = ease(k);
        // a slight arc, as a hand moves
        const ax = from.x + (x - from.x) * e;
        const ay = from.y + (y - from.y) * e - Math.sin(Math.PI * k) * 18;
        f.style.transform = `translate(${ax}px, ${ay}px) scale(1)`;
        if (k < 1) requestAnimationFrame(step);
        else {
          window.__k8 = { x, y };
          done();
        }
      };
      requestAnimationFrame(step);
    });
  window.__k8press = (x, y) => {
    make();
    const f = document.getElementById('k8-finger');
    f.style.transform = `translate(${x}px, ${y}px) scale(0.82)`;
    setTimeout(() => (f.style.transform = `translate(${x}px, ${y}px) scale(1)`), 140);
    const r = document.createElement('div');
    Object.assign(r.style, {
      position: 'fixed', left: `${x}px`, top: `${y}px`, width: '16px', height: '16px', marginLeft: '-8px', marginTop: '-8px',
      borderRadius: '50%', border: '3px solid rgba(251,172,2,0.95)', zIndex: 2147483646, pointerEvents: 'none',
      transition: 'transform 520ms cubic-bezier(.2,.7,.2,1), opacity 520ms ease', transform: 'scale(1)', opacity: '1',
    });
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => {
      r.style.transform = 'scale(5)';
      r.style.opacity = '0';
    });
    setTimeout(() => r.remove(), 600);
  };
  window.__k8hide = () => {
    const f = document.getElementById('k8-finger');
    if (f) f.style.opacity = '0';
  };
  // Loading log: when a spinner (or busy region) appears on screen and when it
  // goes, stamped with the wall clock as the DOM changes, so the moments can
  // be cut from the footage even when the page is too busy to be asked.
  window.__k8busy = [];
  window.__k8busyOn = false;
  window.__k8busyCheck = () => {
    const on = [...document.querySelectorAll('[role="progressbar"], [aria-busy="true"]')].some((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
    });
    if (on !== window.__k8busyOn) {
      window.__k8busyOn = on;
      window.__k8busy.push([Date.now(), on]);
    }
  };
  new MutationObserver(() => window.__k8busyCheck()).observe(document, { subtree: true, childList: true });
};

// ---------- finding things on the phone screen ----------
// Language-aware locators, never pixel positions. Only visible matches count:
// the app keeps earlier screens of a flow in the page (hidden), so the same
// text (Continue) can sit on several of them.
export function locate(page, target, lang) {
  const pick = (l) => (target.last ? l.filter({ visible: true }).last() : l.filter({ visible: true }).first());
  if (target.testId) return pick(page.getByTestId(target.testId));
  if (target.anyText) {
    const alts = target.anyText.map((x) => inLang(x, lang).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return pick(page.getByText(new RegExp(`^(${alts.join('|')})$`)));
  }
  if (target.css) return pick(page.locator(target.css));
  if (target.role) return pick(page.getByRole(target.role, { name: inLang(target.name, lang) }));
  if (target.label) return pick(page.locator(`[aria-label="${inLang(target.label, lang).replace(/"/g, '\\"')}"]`));
  if (target.placeholder) return pick(page.getByPlaceholder(inLang(target.placeholder, lang)));
  return pick(page.getByText(inLang(target.text, lang), { exact: Boolean(target.exact) }));
}
const describe = (t, lang) =>
  JSON.stringify(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => inLang(x, lang)) : v && typeof v === 'object' ? inLang(v, lang) : v])));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (a, b) => a + Math.random() * (b - a);

// A clear failure: what was on the screen and what the browser said first.
async function failure(page, consoleErrors, message, shotDir) {
  let screen = '';
  try {
    screen = (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 400);
  } catch {
    screen = '(screen not readable)';
  }
  let shot = null;
  if (shotDir) {
    try {
      shot = join(shotDir, `failure-${Date.now()}.png`);
      await page.screenshot({ path: shot });
    } catch {
      shot = null;
    }
  }
  const errs = consoleErrors.slice(-5).join(' | ');
  const e = new Error(`On screen: "${screen}". Console: ${errs || 'none'}. ${message}${shot ? ` Screenshot: ${shot}` : ''}`);
  e.studio = true;
  return e;
}

// ---------- the session ----------
// appVoice (a folder): the app's voice requests are answered with the tutor's
// real voice (voice.js appVoiceClip) and each clip's start is logged, so the
// walkthrough's soundtrack carries the tutor exactly when the app spoke.
export async function openApp({ baseUrl, hosts, lang = 'en', record = false, framesDir, chrome = process.env.STUDIO_CHROME, appVoice = null }) {
  const browser = await chromium.launch({ headless: true, executablePath: chrome || undefined, args: ['--disable-dev-shm-usage', '--no-first-run', '--disable-background-networking', `--force-device-scale-factor=${VIEW.scale}`, ...(appVoice ? ['--autoplay-policy=no-user-gesture-required'] : [])] });
  const context = await browser.newContext({
    viewport: { width: VIEW.width, height: VIEW.height },
    deviceScaleFactor: VIEW.scale,
    isMobile: true,
    hasTouch: true,
    locale: lang === 'fr' ? 'fr-FR' : 'en-GB',
    timezoneId: 'Africa/Douala',
    serviceWorkers: 'block',
  });
  const blocked = await guardContext(context, hosts);
  await context.addInitScript(OVERLAY);
  const served = []; // { text, lang, size, file }
  if (appVoice) {
    const { appVoiceClip } = await import('./voice.js');
    // registered after the guard, so it answers before the guard sees it
    await context.route(/\/v1\/voice$/, async (route) => {
      try {
        const body = JSON.parse(route.request().postData() || '{}');
        const c = await appVoiceClip(String(body.text || ''), body.lang === 'fr' ? 'fr' : 'en', appVoice);
        served.push({ text: body.text, lang: body.lang, size: c.bytes.length, file: c.file });
        await route.fulfill({ status: 200, contentType: c.type, headers: { 'x-voice-cache': 'hit', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-voice-cache' }, body: c.bytes });
      } catch {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'The natural voice is busy.', code: 'voice_busy' }) });
      }
    });
    // each clip the app plays: when, and which (by its size)
    await context.addInitScript(() => {
      window.__k8plays = [];
      const sizes = new Map();
      const make = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (b) => {
        const u = make(b);
        if (b && typeof b.size === 'number') sizes.set(u, b.size);
        return u;
      };
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...a) {
        const size = sizes.get(this.src);
        if (size) window.__k8plays.push([Date.now(), size]);
        return play.apply(this, a);
      };
    });
  }
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => consoleErrors.push(String(e.message || e).slice(0, 200)));

  // frames (the take only)
  const frames = [];
  let cdp = null;
  let t0Wall = null; // when the take started (seconds), the clock of frames and steps
  let clockBase = null;
  if (record) {
    mkdirSync(framesDir, { recursive: true });
    cdp = await context.newCDPSession(page);
    cdp.on('Page.screencastFrame', async (f) => {
      // The browser stamps each frame on its own clock (smoother than the
      // arrival time) and mapped onto the take's clock. A frame can arrive
      // late (a busy machine) but never before it was painted, so the offset
      // between the two clocks is the largest one seen (the least delay); a
      // frame without a stamp keeps its arrival time.
      const arrival = Date.now() / 1000 - (t0Wall ?? Date.now() / 1000);
      const meta = Number(f.metadata?.timestamp);
      let t = arrival;
      if (Number.isFinite(meta)) {
        if (clockBase == null || meta - clockBase > arrival) clockBase = meta - arrival;
        t = meta - clockBase;
      }
      const last = frames.length ? frames[frames.length - 1].t : 0;
      const file = join(framesDir, `f${String(frames.length).padStart(6, '0')}.jpg`);
      writeFileSync(file, Buffer.from(f.data, 'base64'));
      frames.push({ file, t: Math.max(0, last, t) });
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
    });
  }
  const startFrames = async () => {
    if (!cdp) return;
    t0Wall = Date.now() / 1000;
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: VIEW.width * VIEW.scale, maxHeight: VIEW.height * VIEW.scale, everyNthFrame: 1 });
  };
  const stopFrames = async () => {
    if (cdp) await cdp.send('Page.stopScreencast').catch(() => {});
  };
  // `at(ms)`: a wall-clock moment (Date.now) on the take's clock
  return { browser, context, page, blocked, consoleErrors, frames, served, startFrames, stopFrames, now: () => (t0Wall ? Date.now() / 1000 - t0Wall : 0), at: (ms) => (t0Wall ? ms / 1000 - t0Wall : 0) };
}

export async function settle(page, ms = 600) {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await sleep(ms);
}

// Runs one op. Returns where the eye should be (the element's box), if any.
export async function runOp(s, op, { lang, fast, accounts, baseUrl, shotDir }) {
  const { page, consoleErrors } = s;
  const pace = (a, b) => (fast ? sleep(80) : sleep(jitter(a, b)));
  if (op.op === 'goto') {
    await page.goto(new URL(op.path, baseUrl).toString(), { waitUntil: 'domcontentloaded' });
    await settle(page, fast ? 600 : 1200);
    return null;
  }
  // waits until the target shows (up to op.timeout ms), and carries on either way
  if (op.op === 'until') {
    await locate(page, op.target, lang)
      .waitFor({ state: 'visible', timeout: op.timeout || 60000 })
      .catch(() => {});
    return null;
  }
  if (op.op === 'wait') {
    await sleep(fast ? Math.min(op.ms, 300) : op.ms);
    return null;
  }
  if (op.op === 'scroll') {
    // an eased swipe: the finger moves, the screen follows
    const n = fast ? 3 : 14;
    if (!fast) await page.evaluate(([y]) => window.__k8finger(195, y, 380), [op.by > 0 ? 620 : 300]);
    let done = 0;
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      const e = k * k * k * (k * (k * 6 - 15) + 10);
      const target = op.by * e;
      await page.mouse.wheel(0, target - done);
      done = target;
      if (!fast) {
        await page.evaluate(([y]) => window.__k8finger(195, y, 30), [Math.round((op.by > 0 ? 620 : 300) - (op.by > 0 ? 260 : -260) * e)]);
        await sleep(30);
      }
    }
    if (!fast) await page.evaluate(() => window.__k8hide());
    await pace(350, 550);
    return null;
  }
  if (op.op === 'login') {
    const acc = accounts?.[op.account];
    if (!acc) throw await failure(page, consoleErrors, `No demo account for ${op.account}.`, shotDir);
    await page.goto(new URL('/', baseUrl).toString(), { waitUntil: 'domcontentloaded' });
    await settle(page, 1500);
    // the opening animation plays first (longer on a slow machine): wait for
    // the welcome screen or the sign-in form, whichever comes. Before anyone
    // signs in the app is in English (it takes the account's language after),
    // so both languages are accepted here.
    const already = page.getByText(ALREADY).filter({ visible: true }).first();
    const input = page.locator('input').filter({ visible: true }).first();
    await Promise.race([already.waitFor({ state: 'visible', timeout: 30000 }), input.waitFor({ state: 'visible', timeout: 30000 })]).catch(() => {});
    if (await already.isVisible().catch(() => false)) await already.click();
    try {
      await input.waitFor({ state: 'visible', timeout: 20000 });
    } catch {
      throw await failure(page, consoleErrors, 'The sign-in form did not appear.', shotDir);
    }
    await page.locator('input[type="email"], input').filter({ visible: true }).first().fill(acc.identifier);
    await page.locator('input[type="password"]').filter({ visible: true }).first().fill(acc.password);
    await page.getByText(/^(Log in|Se connecter)$/).filter({ visible: true }).last().click();
    await settle(page, 2500);
    return null;
  }
  const loc = locate(page, op.target, lang);
  try {
    await loc.waitFor({ state: 'visible', timeout: fast ? 15000 : 20000 });
  } catch {
    throw await failure(page, consoleErrors, `Not found on the screen: ${describe(op.target, lang)} (op ${op.op}).`, shotDir);
  }
  if (op.op === 'expect') return await loc.boundingBox();
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  const box = await loc.boundingBox();
  if (!box) throw await failure(page, consoleErrors, `No position for ${describe(op.target, lang)}.`, shotDir);
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  if (!fast) {
    await page.evaluate(([px, py]) => window.__k8finger(px, py, 520), [x, y]);
    await sleep(120);
    await page.evaluate(([px, py]) => window.__k8press(px, py), [x, y]);
  }
  if (op.op === 'tap') {
    // a real click on the element; if it does not take, a click at its centre, then Enter
    try {
      await loc.click({ timeout: 4000 });
    } catch {
      try {
        await page.mouse.click(x, y);
      } catch {
        await page.keyboard.press('Enter');
      }
    }
    // Not while filming: waiting for the network to go quiet can take seconds
    // (the app keeps talking to the API), and those seconds end up on screen.
    // Loading moments are cut from the clip afterwards instead.
    if (fast) await settle(page, 300);
    else await sleep(650);
  } else if (op.op === 'type') {
    await loc.click({ timeout: 4000 }).catch(() => {});
    const value = inLang(op.value, lang);
    if (fast) await loc.fill(value);
    else {
      await loc.fill('');
      for (const ch of value) {
        await page.keyboard.type(ch);
        await sleep(op.quick ? jitter(22, 45) : ch === ' ' ? jitter(90, 160) : jitter(55, 115));
      }
    }
    await pace(250, 450);
  }
  if (!fast) await page.evaluate(() => window.__k8hide());
  return box;
}

// Runs every step of a topic. study: fast, no holds. take: each step lasts
// at least its narration (durations[i] seconds), and its times are returned.
export async function runTopic(s, topic, { lang, baseUrl, accounts, durations = [], study = false, shotDir, onStep }) {
  const steps = stepsOf(topic);
  const timeline = [];
  if (topic.account) await runOp(s, { op: 'login', account: topic.account }, { lang, fast: true, accounts, baseUrl, shotDir });
  if (topic.start) await runOp(s, { op: 'goto', path: topic.start }, { lang, fast: true, accounts, baseUrl, shotDir });
  if (!study) await s.startFrames();
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const start = s.now();
    const focus = [];
    if (!study) await sleep(350); // the narration starts; the hand follows
    for (const op of step.ops) {
      const box = await runOp(s, op, { lang, fast: study, accounts, baseUrl, shotDir });
      if (box) focus.push({ t: s.now(), x: box.x, y: box.y, w: box.width, h: box.height });
    }
    if (!study) {
      const need = (durations[i] || 0) + (step.hold || 0.6);
      const left = need - (s.now() - start);
      if (left > 0) await sleep(left * 1000);
    }
    timeline.push({ step: i, start, end: s.now(), focus });
    onStep?.(i, steps.length);
  }
  if (!study) {
    await sleep(800);
    await s.stopFrames();
  }
  if (s.blocked.length) {
    const e = new Error(`The request guard blocked ${s.blocked.length} request(s), for example ${s.blocked[0]}. Fix the demo build so it only uses demo hosts.`);
    e.studio = true;
    throw e;
  }
  return timeline;
}

export async function closeApp(s) {
  await s.browser?.close().catch(() => {});
}
