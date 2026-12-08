// The commercial's plan: scene timing from the measured voice-over, visual
// cues (hook lines, chips) placed on the words that say them, captions,
// sound effects, and the layout for each format. The same plan in always
// gives the same video out.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pages, wordTimes } from './captions.js';

const APP = resolve(process.env.STUDIO_APP || join(process.cwd(), '..'));
export const FORMATS = { tiktok: { w: 1080, h: 1920 }, youtube: { w: 1920, h: 1080 } };
export const FPS = 30;

// The logo (mark and name, without the tagline line) from the app's brand
// file; the navy parts drawn white for the dark background.
export function logoParts() {
  const src = readFileSync(join(APP, 'src', 'ui', 'brand.js'), 'utf8');
  const block = src.slice(src.indexOf('export const LOGO = {'));
  const parts = [...block.matchAll(/(\w+): \{ fill: '(#[0-9A-Fa-f]{6})', box: \[(\d+), (\d+), (\d+), (\d+)\], d: '([^']+)' \}/g)]
    .map((m) => ({ id: m[1], fill: m[2], box: [m[3], m[4], m[5], m[6]].map(Number), d: m[7] }))
    .filter((p) => !['learn', 'practise', 'excel'].includes(p.id));
  const box = [Math.min(...parts.map((p) => p.box[0])) - 6, Math.min(...parts.map((p) => p.box[1])) - 6, Math.max(...parts.map((p) => p.box[2])) + 6, Math.max(...parts.map((p) => p.box[3])) + 6];
  return { box, parts: parts.map((p) => ({ d: p.d, fill: /^#0/.test(p.fill) ? '#FFFFFF' : '#FBAC02' })) };
}

// Where everything sits. TikTok/Shorts: key text and UI inside x 6-86% and
// y 8-78%, captions about 22% above the bottom. YouTube: text left, phones right.
export const LAYOUTS = {
  tiktok: {
    hook: { x: 90, w: 900, y: 860, size: 92, maxH: 520 },
    reveal: { center: { x: 540, y: 800 }, logoW: 540, tagSize: 50, tagGap: 40, to: { x: 540, y: 300, s: 0.56 }, front: { sw: 340, x: 540, y: 1000, ry: -8 } },
    feature: {
      text: { x: 72, y: 160, w: 860 }, tagSize: 28, problemSize: 40, headSize: 76, headMaxH: 260,
      chips: { x: 72, y: 690, step: 24, maxW: 470 }, chipSize: 31,
      front: { sw: 340, x: 732, y: 1000, ry: -12 },
    },
    roles: { head: { x: 80, y: 190, w: 920, size: 72, align: 'center', maxH: 250 }, phone: { sw: 250, x: 540, y: 990 }, chipSize: 27, spots: [{ x: 388, y: 740, align: 'right' }, { x: 692, y: 850 }, { x: 388, y: 1060, align: 'right' }, { x: 692, y: 1170 }] },
    cta: { x: 540, logoW: 420, logoY: 640, ringD: 520, headY: 1000, w: 900, headSize: 76, headMaxH: 260, pillSize: 44, gap: 50, lineSize: 40 },
    cap: { x: 90, w: 900, size: 50, bottom: 1525, align: 'center' },
    capCenter: { x: 90, w: 900, size: 50, bottom: 1525, align: 'center' },
    thumb: { front: { sw: 390, x: 600, y: 1345, ry: -10 }, logo: { x: 80, y: 110 }, logoW: 240, head: { x: 80, y: 400, w: 920, size: 108, align: 'left', maxH: 360 } },
    perLine: 24,
  },
  youtube: {
    hook: { x: 260, w: 1400, y: 540, size: 100, maxH: 420 },
    reveal: { center: { x: 960, y: 430 }, logoW: 460, tagSize: 48, tagGap: 34, to: { x: 560, y: 430, s: 0.86 }, front: { sw: 312, x: 1300, y: 545, z: 140, ry: -10 }, back: { sw: 274, x: 1600, y: 560, z: 0, ry: -24 } },
    feature: {
      text: { x: 130, y: 150, w: 760 }, tagSize: 26, problemSize: 36, headSize: 64, headMaxH: 210,
      chips: { x: 130, y: 'after', gap: 34, step: 16, maxW: 760 }, chipSize: 28, centerIn: [110, 860],
      front: { sw: 330, x: 1290, y: 545, z: 140, ry: -14 }, back: { sw: 290, x: 1610, y: 560, z: 0, ry: -26 },
    },
    roles: { head: { x: 130, y: 300, w: 680, size: 72, align: 'left', maxH: 330 }, phone: { sw: 320, x: 1350, y: 545 }, chipSize: 32, spots: [{ x: 1135, y: 250, align: 'right' }, { x: 1565, y: 360 }, { x: 1135, y: 640, align: 'right' }, { x: 1565, y: 750 }] },
    cta: { x: 960, logoW: 300, logoY: 270, ringD: 380, headY: 500, w: 1300, headSize: 84, headMaxH: 200, pillSize: 42, gap: 40, lineSize: 38 },
    cap: { x: 130, w: 760, size: 44, bottom: 1010, align: 'left' },
    capCenter: { x: 260, w: 1400, size: 44, bottom: 1010, align: 'center' },
    thumb: { front: { sw: 330, x: 1330, y: 560, z: 140, ry: -14 }, back: { sw: 290, x: 1640, y: 580, z: 0, ry: -26 }, logo: { x: 130, y: 110 }, logoW: 200, head: { x: 130, y: 360, w: 860, size: 104, align: 'left', maxH: 520 } },
    perLine: 30,
  },
};

const norm = (w) => String(w).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

// The time (seconds from the voice's start) of the first word matching `cue`.
export function cueTime(text, duration, cue, after = 0) {
  const ws = wordTimes(text, duration);
  const c = norm(cue);
  const hit = ws.find((w) => w.t0 >= after - 1e-6 && (norm(w.w) === c || norm(w.w).startsWith(c)));
  return hit ? hit.t0 : null;
}

// voice: { hook: [{file,duration,text}], reveal, features: [...], roles, cta }
export function buildPlan({ topic, lang, fmt, voice, clips }) {
  const L = LAYOUTS[fmt];
  const tr = (v) => (v && typeof v === 'object' && !Array.isArray(v) && 'en' in v ? v[lang] : v);
  const scenes = [];
  const voiceAt = [];
  const sfx = [];
  const capSegs = [];
  let t = 0;
  const sideAt = (id) => Number(((clips[id]?.dur || 8) * 0.62).toFixed(2));

  // 1. hook: one line at a time, each said as it appears
  {
    const start = t;
    let c = 0.3;
    const lines = topic.hook.map((l, i) => {
      const v = voice.hook[i];
      const a = c;
      voiceAt.push({ ...v, at: start + a + 0.05 });
      c += Math.max(1.8, v.duration + 0.42);
      return { text: tr(l.text), key: tr(l.key), start: a, end: c };
    });
    const dur = c + 0.25;
    scenes.push({ type: 'hook', start, end: start + dur, lines });
    t += dur;
  }
  // 2. reveal
  {
    const v = voice.reveal;
    const dur = Math.max(5.4, 1.0 + v.duration + 1.2);
    voiceAt.push({ ...v, at: t + 1.0 });
    capSegs.push({ at: t + 1.0, text: v.text, duration: v.duration, end: t + dur });
    sfx.push({ kind: 'chime', at: t + 0.15 });
    scenes.push({ type: 'reveal', start: t, end: t + dur, tagline: tr(topic.reveal.tagline), clip: topic.reveal.clip, side: topic.reveal.side, sideAt: sideAt(topic.reveal.side) });
    t += dur;
  }
  // 3. features
  topic.features.forEach((f, i) => {
    const v = voice.features[i];
    const lead = 1.15;
    // the complete film shows each clip whole (it is the proof of what is said)
    const whole = topic.showWholeClips ? 0.45 + (clips[f.clip]?.dur || 0) + 0.7 : 0;
    const dur = Math.max(8.2, lead + v.duration + 1.1, whole);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: t + dur });
    // chips pop on the word that says them (in order, at least 0.45 s apart)
    let prev = 1.55;
    const chips = f.chips.map((c, k) => {
      const hit = cueTime(v.text, v.duration, tr(c.cue), Math.max(0, prev - lead));
      let at = hit != null ? lead + hit : null;
      if (at == null || at < prev + 0.45) at = Math.max(prev + 0.45, lead + ((k + 1) * v.duration) / (f.chips.length + 1));
      at = Math.min(at, dur - 1.2 - (f.chips.length - 1 - k) * 0.45);
      prev = at;
      sfx.push({ kind: 'pop', at: t + at });
      return { text: tr(c.text), at: Number(at.toFixed(3)) };
    });
    scenes.push({ type: 'feature', start: t, end: t + dur, tagText: lang === 'fr' ? 'Le problème' : 'The problem', problem: tr(f.problem), headline: tr(f.headline), chips, clip: f.clip, side: f.side, sideAt: sideAt(f.side) });
    t += dur;
  });
  // 4. who it is for
  {
    const v = voice.roles;
    const lead = 0.6;
    const dur = Math.max(5.6, lead + v.duration + 1.0);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: t + dur });
    let prev = 0.6;
    const chips = topic.roles.chips.map((c, k) => {
      const hit = cueTime(v.text, v.duration, tr(c), Math.max(0, prev - lead));
      let at = hit != null ? lead + hit : prev + 0.5;
      if (at < prev + 0.35) at = prev + 0.35;
      at = Math.min(at, dur - 0.8);
      prev = at;
      sfx.push({ kind: 'pop', at: t + at });
      return { text: tr(c), at: Number(at.toFixed(3)) };
    });
    scenes.push({ type: 'roles', start: t, end: t + dur, headline: tr(topic.roles.headline), chips, clip: topic.roles.clip });
    t += dur;
  }
  // 5. call to action
  {
    const v = voice.cta;
    const lead = 0.9;
    const dur = Math.max(5.8, lead + v.duration + 1.8);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: t + dur, center: true });
    sfx.push({ kind: 'chime', at: t + 0.1 });
    scenes.push({ type: 'cta', start: t, end: t + dur, headline: tr(topic.cta.headline), url: topic.cta.url, line: tr(topic.reveal.tagline).join(' ') });
    t += dur;
  }
  const total = Number(t.toFixed(3));
  const cuts = scenes.slice(1).map((s) => Number(s.start.toFixed(3)));
  for (const c of cuts) sfx.push({ kind: 'whoosh', at: c - 0.32 });

  // captions: pages of at most two lines, never across a cut
  const captions = [];
  for (const seg of capSegs) {
    const ws = wordTimes(seg.text, seg.duration).map((w) => ({ ...w, t0: w.t0 + seg.at, t1: w.t1 + seg.at }));
    for (const pg of pages(ws, { perLine: L.perLine, lines: 2 })) {
      captions.push({ start: pg[0].t0 - 0.05, end: Math.min(pg[pg.length - 1].t1 + 0.3, seg.end - 0.5), center: Boolean(seg.center), words: pg.map((w) => ({ w: w.w, t0: Number(w.t0.toFixed(3)), t1: Number(w.t1.toFixed(3)), br: Boolean(w.br) })) });
    }
  }
  for (let i = 0; i < captions.length - 1; i++) captions[i].end = Math.min(captions[i].end, captions[i + 1].start);

  const plan = { fmt, lang, w: FORMATS[fmt].w, h: FORMATS[fmt].h, fps: FPS, total, scenes, cuts, captions, layout: L, logo: logoParts(), clips: {} };
  return { plan, voiceAt, sfx, total, segments: capSegs.concat(voiceAt.slice(0, topic.hook.length).map((v) => ({ at: v.at, text: v.text, duration: v.duration }))) };
}

// A plan for one still: the thumbnail.
export function thumbPlan({ topic, lang, fmt, clips }) {
  const L = LAYOUTS[fmt];
  const T = L.thumb;
  const c = topic.thumb.clip || 'board';
  const sd = topic.thumb.side || 'paper';
  // the clip's last moment by default: the finger has lifted and the result shows
  const at = (id, k) => Number(Math.max(0, (clips[id]?.dur || 8) * k - (k === 1 ? 0.15 : 0)).toFixed(2));
  const scene = { type: 'thumb', start: 0, end: 10, title: topic.thumb.title[lang], clip: c, clipAt: at(c, topic.thumb.at ?? 1), side: sd, sideAt: at(sd, 0.62) };
  return { fmt, lang, w: FORMATS[fmt].w, h: FORMATS[fmt].h, fps: FPS, total: 1, scenes: [scene], cuts: [], captions: [], layout: { ...L, thumb: T }, logo: logoParts(), clips: {} };
}

// Tutorials: the phone is the subject, so it is bigger and alone.
const TUTORIAL_LAYOUTS = {
  tiktok: { ...LAYOUTS.tiktok, feature: { ...LAYOUTS.tiktok.feature, front: { sw: 350, x: 540, y: 1020, ry: -6 } } },
  youtube: { ...LAYOUTS.youtube, feature: { ...LAYOUTS.youtube.feature, back: null, front: { sw: 340, x: 1330, y: 545, z: 100, ry: -12 } } },
};

// voice: { intro, steps: [...], cta }
export function buildTutorialPlan({ topic, lang, fmt, voice, clips }) {
  const L = TUTORIAL_LAYOUTS[fmt];
  const tr = (v) => (v && typeof v === 'object' && !Array.isArray(v) && 'en' in v ? v[lang] : v);
  const scenes = [];
  const voiceAt = [];
  const sfx = [];
  const capSegs = [];
  let t = 0;
  const first = topic.steps[0].clip;
  const last = topic.steps[topic.steps.length - 1].clip;
  {
    const v = voice.intro;
    const dur = Math.max(5.2, 1.0 + v.duration + 1.0);
    voiceAt.push({ ...v, at: t + 1.0 });
    capSegs.push({ at: t + 1.0, text: v.text, duration: v.duration, end: t + dur });
    sfx.push({ kind: 'chime', at: t + 0.15 });
    scenes.push({ type: 'reveal', start: t, end: t + dur, tagline: tr(topic.title).split(/\s+/), clip: first, side: last, sideAt: Number(((clips[last]?.dur || 6) * 0.9).toFixed(2)) });
    t += dur;
  }
  topic.steps.forEach((st, i) => {
    const v = voice.steps[i];
    const lead = 0.6;
    const clipDur = clips[st.clip]?.dur || 6;
    const dur = Math.max(lead + v.duration + 0.9, 0.45 + clipDur + 0.6, 4.5);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: t + dur });
    const of = topic.steps.length;
    scenes.push({ type: 'feature', start: t, end: t + dur, tagText: lang === 'fr' ? `Étape ${i + 1} sur ${of}` : `Step ${i + 1} of ${of}`, problem: null, headline: tr(st.title), chips: [], clip: st.clip, side: null, sideAt: 0 });
    t += dur;
  });
  {
    const v = voice.cta;
    const lead = 0.9;
    const dur = Math.max(5.8, lead + v.duration + 1.8);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: t + dur, center: true });
    sfx.push({ kind: 'chime', at: t + 0.1 });
    scenes.push({ type: 'cta', start: t, end: t + dur, headline: tr(topic.cta.headline), url: topic.cta.url, line: lang === 'fr' ? 'Apprendre. S’exercer. Exceller.' : 'Learn. Practise. Excel.' });
    t += dur;
  }
  const total = Number(t.toFixed(3));
  const cuts = scenes.slice(1).map((s) => Number(s.start.toFixed(3)));
  for (const c of cuts) sfx.push({ kind: 'whoosh', at: c - 0.32 });
  const captions = [];
  for (const seg of capSegs) {
    const ws = wordTimes(seg.text, seg.duration).map((w) => ({ ...w, t0: w.t0 + seg.at, t1: w.t1 + seg.at }));
    for (const pg of pages(ws, { perLine: L.perLine, lines: 2 })) {
      captions.push({ start: pg[0].t0 - 0.05, end: Math.min(pg[pg.length - 1].t1 + 0.3, seg.end - 0.5), center: Boolean(seg.center), words: pg.map((w) => ({ w: w.w, t0: Number(w.t0.toFixed(3)), t1: Number(w.t1.toFixed(3)), br: Boolean(w.br) })) });
    }
  }
  for (let i = 0; i < captions.length - 1; i++) captions[i].end = Math.min(captions[i].end, captions[i + 1].start);
  const plan = { fmt, lang, w: FORMATS[fmt].w, h: FORMATS[fmt].h, fps: FPS, total, scenes, cuts, captions, layout: L, logo: logoParts(), clips: {} };
  return { plan, voiceAt, sfx, total, segments: capSegs };
}

// The walkthrough: the student account used for real, one step after
// another. Each step is introduced by the narrator over the clip's first
// frame, then the clip plays (in real time, or sped up when the step says
// so) with the tutor's own voice where the app spoke. Long steps are fine:
// a step lasts as long as its clip.
export function buildWalkthroughPlan({ topic, lang, fmt, voice, clips }) {
  const L = TUTORIAL_LAYOUTS[fmt];
  const tr = (v) => (v && typeof v === 'object' && !Array.isArray(v) && 'en' in v ? v[lang] : v);
  const scenes = [];
  const voiceAt = [];
  const sfx = [];
  const capSegs = [];
  const tutor = []; // { at, clip, events: [{ t, file }] }: the app's voice, per step
  let t = 0;
  const first = topic.steps[0].clip;
  {
    const v = voice.intro;
    const dur = Math.max(5.2, 1.0 + v.duration + 1.0);
    voiceAt.push({ ...v, at: t + 1.0 });
    capSegs.push({ at: t + 1.0, text: v.text, duration: v.duration, end: t + dur });
    sfx.push({ kind: 'chime', at: t + 0.15 });
    scenes.push({ type: 'reveal', start: t, end: t + dur, tagline: tr(topic.title).split(/\s+/), clip: first, side: first, sideAt: 0 });
    t += dur;
  }
  topic.steps.forEach((st, i) => {
    const v = voice.steps[i];
    const c = clips[st.clip];
    const lead = 0.6;
    const rate = st.speed || 1;
    const clipFrom = st.narrateFirst === false ? 0.45 : lead + v.duration + 0.4;
    const play = (c?.dur || 6) / rate;
    const dur = Math.max(clipFrom + play + 1.0, lead + v.duration + 0.9, 4.5);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: Math.min(t + dur, t + clipFrom + 0.2) });
    if (rate === 1 && c?.voices?.length) tutor.push({ at: t + clipFrom, clip: st.clip, events: c.voices.map((e) => ({ t: e.t, file: join(c.dir, e.f) })) });
    scenes.push({ type: 'feature', start: t, end: t + dur, tagText: tr(st.chapter) || (lang === 'fr' ? `Étape ${i + 1}` : `Step ${i + 1}`), problem: null, headline: tr(st.title), chips: [], clip: st.clip, side: null, sideAt: 0, clipFrom: Number(clipFrom.toFixed(3)), rate });
    t += dur;
  });
  {
    const v = voice.cta;
    const lead = 0.9;
    const dur = Math.max(5.8, lead + v.duration + 1.8);
    voiceAt.push({ ...v, at: t + lead });
    capSegs.push({ at: t + lead, text: v.text, duration: v.duration, end: t + dur, center: true });
    sfx.push({ kind: 'chime', at: t + 0.1 });
    scenes.push({ type: 'cta', start: t, end: t + dur, headline: tr(topic.cta.headline), url: topic.cta.url, line: lang === 'fr' ? 'Apprendre. S’exercer. Exceller.' : 'Learn. Practise. Excel.' });
    t += dur;
  }
  const total = Number(t.toFixed(3));
  const cuts = scenes.slice(1).map((s) => Number(s.start.toFixed(3)));
  for (const c of cuts) sfx.push({ kind: 'whoosh', at: c - 0.32 });
  const captions = [];
  for (const seg of capSegs) {
    const ws = wordTimes(seg.text, seg.duration).map((w) => ({ ...w, t0: w.t0 + seg.at, t1: w.t1 + seg.at }));
    for (const pg of pages(ws, { perLine: L.perLine, lines: 2 })) {
      captions.push({ start: pg[0].t0 - 0.05, end: Math.min(pg[pg.length - 1].t1 + 0.3, seg.end), center: Boolean(seg.center), words: pg.map((w) => ({ w: w.w, t0: Number(w.t0.toFixed(3)), t1: Number(w.t1.toFixed(3)), br: Boolean(w.br) })) });
    }
  }
  for (let i = 0; i < captions.length - 1; i++) captions[i].end = Math.min(captions[i].end, captions[i + 1].start);
  const plan = { fmt, lang, w: FORMATS[fmt].w, h: FORMATS[fmt].h, fps: FPS, total, scenes, cuts, captions, layout: L, logo: logoParts(), clips: {} };
  return { plan, voiceAt, sfx, total, segments: capSegs, tutor };
}
