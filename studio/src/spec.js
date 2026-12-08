// A topic is a video described as data. The same topic drives the dry run,
// the narration and the recording, so what is said, shown and checked never
// drift apart.
//
// {
//   id, kind: 'tutorial' | 'commercial', title: { en, fr }, summary: { en, fr },
//   account: null | 'student' | 'teacher' | 'parent' | 'partner' | 'partner_special'   (who is signed in at the start)
//   start: '/'                                          (the app path the take opens)
//   chapters: [{ title: { en, fr }, steps: [step] }]    (tutorial)
//   beats: [{ problem: {en,fr}, answer: {en,fr}, steps: [step] }]   (commercial)
//   hook: { en, fr }, cta: { en, fr }                    (commercial)
// }
// step: { ops: [op], say: { en, fr }, why?: string, hold?: seconds }
// op:   { op: 'tap', target }         target: { text | label | role+name | placeholder | testId } (text/label may be { en, fr })
//       { op: 'type', target, value: { en, fr } | string }
//       { op: 'scroll', by: pixels }  (positive: down)
//       { op: 'wait', ms }
//       { op: 'expect', target }      (must be visible, or the study fails)
//       { op: 'login', account }      (signs a demo account in)
//       { op: 'goto', path }
const ACCOUNTS = ['student', 'teacher', 'parent', 'partner', 'partner_special'];
export const OPS = ['tap', 'type', 'scroll', 'wait', 'expect', 'until', 'login', 'goto'];
export const LANGS = ['en', 'fr'];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const localized = (v) => isText(v) || (v && typeof v === 'object' && LANGS.every((l) => isText(v[l])));
const targetOk = (t) => t && typeof t === 'object' && (localized(t.text) || localized(t.label) || (isText(t.role) && localized(t.name)) || localized(t.placeholder) || isText(t.testId) || isText(t.css) || (Array.isArray(t.anyText) && t.anyText.every(localized)));

// The steps of a topic, in order (chapters or beats).
export const stepsOf = (topic) => (topic.kind === 'commercial' ? topic.beats || [] : topic.chapters || []).flatMap((g) => g.steps || []);

// Returns a list of problems (empty when the topic is valid).
// Checks one op (returns problems).
function opProblems(o, it, long = false) {
  const out = [];
  if (!OPS.includes(o?.op)) return [`${it}: unknown op ${o?.op}`];
  if (['tap', 'type', 'expect', 'until'].includes(o.op) && !targetOk(o.target)) out.push(`${it}: target`);
  if (o.op === 'type' && !localized(o.value)) out.push(`${it}: value`);
  if (o.op === 'scroll' && !Number.isFinite(o.by)) out.push(`${it}: by`);
  // a walkthrough waits as long as the tutor takes (up to 2 minutes)
  if (o.op === 'wait' && !(o.ms >= 0 && o.ms <= (long ? 120000 : 15000))) out.push(`${it}: ms 0 to ${long ? 120000 : 15000}`);
  if (o.op === 'until' && !(o.timeout == null || (o.timeout > 0 && o.timeout <= 180000))) out.push(`${it}: timeout up to 180000`);
  if (o.op === 'login' && !ACCOUNTS.includes(o.account)) out.push(`${it}: account`);
  if (o.op === 'goto' && !/^\//.test(o.path || '')) out.push(`${it}: path starts with /`);
  return out;
}

// Returns a list of problems (empty when the topic is valid). A topic is
// clips (short films of the app) plus the scenes that use them:
//   commercial: hook (lines), reveal, features (3 to 7), roles, cta, thumb
//   tutorial:   intro, steps (one clip each), cta, thumb
export function validate(topic) {
  const out = [];
  if (!topic || typeof topic !== 'object') return ['not a topic'];
  if (!/^[a-z0-9-]{3,40}$/.test(topic.id || '')) out.push('id: 3 to 40 of a-z, 0-9, -');
  if (!['tutorial', 'commercial', 'walkthrough'].includes(topic.kind)) out.push('kind: tutorial, commercial or walkthrough');
  if (!localized(topic.title)) out.push('title: en and fr');
  if (!localized(topic.summary)) out.push('summary: en and fr');
  const clips = topic.clips && typeof topic.clips === 'object' ? topic.clips : {};
  if (!Object.keys(clips).length) out.push('clips: at least one');
  Object.entries(clips).forEach(([id, c], ci) => {
    if (c.account != null && !ACCOUNTS.includes(c.account)) out.push(`clip ${id}: account`);
    if (ci === 0 && c.continue) out.push(`clip ${id}: the first clip cannot continue another`);
    if (!Array.isArray(c.ops) || !c.ops.length) out.push(`clip ${id}: ops`);
    [...(c.setup || []), ...(c.ops || [])].forEach((o, oi) => out.push(...opProblems(o, `clip ${id} op ${oi + 1}`, topic.kind === 'walkthrough')));
  });
  const clipOk = (id, where) => (clips[id] ? null : out.push(`${where}: no clip ${id}`));
  if (!topic.cta || !localized(topic.cta.headline) || !localized(topic.cta.say) || !/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/.test(topic.cta.url || '')) out.push('cta: headline, say (en and fr) and url');
  if (!topic.thumb || !localized(topic.thumb.title)) out.push('thumb: title en and fr');
  if (topic.kind === 'commercial') {
    if (!Array.isArray(topic.hook) || topic.hook.length < 1 || topic.hook.length > 4) out.push('hook: 1 to 4 lines');
    (topic.hook || []).forEach((l, i) => !localized(l.text) && out.push(`hook ${i + 1}: text en and fr`));
    if (!topic.reveal || !localized(topic.reveal.say)) out.push('reveal: say en and fr');
    else clipOk(topic.reveal.clip, 'reveal');
    if (!Array.isArray(topic.features) || topic.features.length < 2 || topic.features.length > 30) out.push('features: 2 to 30');
    (topic.features || []).forEach((f, i) => {
      const w = `feature ${i + 1}`;
      for (const k of ['problem', 'headline', 'say']) if (!localized(f[k])) out.push(`${w}: ${k} en and fr`);
      clipOk(f.clip, w);
      if (!Array.isArray(f.chips) || f.chips.length < 1 || f.chips.length > 3) out.push(`${w}: 1 to 3 chips`);
      (f.chips || []).forEach((c, k) => !localized(c.text) && out.push(`${w} chip ${k + 1}: text en and fr`));
    });
    if (!topic.roles || !localized(topic.roles.headline) || !localized(topic.roles.say) || !Array.isArray(topic.roles.chips)) out.push('roles: headline, say, chips');
  } else {
    if (!topic.intro || !localized(topic.intro.say)) out.push('intro: say en and fr');
    if (!Array.isArray(topic.steps) || !topic.steps.length) out.push('steps: at least one');
    (topic.steps || []).forEach((st, i) => {
      if (!localized(st.title) || !localized(st.say)) out.push(`step ${i + 1}: title and say en and fr`);
      clipOk(st.clip, `step ${i + 1}`);
    });
  }
  return out;
}

// A text in the take's language.
export const inLang = (v, lang) => (typeof v === 'string' ? v : v?.[lang] ?? v?.en ?? '');
