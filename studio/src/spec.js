// A topic is a video described as data. The same topic drives the dry run,
// the narration and the recording, so what is said, shown and checked never
// drift apart.
//
// {
//   id, kind: 'tutorial' | 'commercial', title: { en, fr }, summary: { en, fr },
//   account: null | 'student' | 'teacher' | 'parent'   (who is signed in at the start)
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
export const OPS = ['tap', 'type', 'scroll', 'wait', 'expect', 'login', 'goto'];
export const LANGS = ['en', 'fr'];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const localized = (v) => isText(v) || (v && typeof v === 'object' && LANGS.every((l) => isText(v[l])));
const targetOk = (t) => t && typeof t === 'object' && (localized(t.text) || localized(t.label) || (isText(t.role) && localized(t.name)) || localized(t.placeholder) || isText(t.testId) || isText(t.css) || (Array.isArray(t.anyText) && t.anyText.every(localized)));

// The steps of a topic, in order (chapters or beats).
export const stepsOf = (topic) => (topic.kind === 'commercial' ? topic.beats || [] : topic.chapters || []).flatMap((g) => g.steps || []);

// Returns a list of problems (empty when the topic is valid).
export function validate(topic) {
  const out = [];
  if (!topic || typeof topic !== 'object') return ['not a topic'];
  if (!/^[a-z0-9-]{3,40}$/.test(topic.id || '')) out.push('id: 3 to 40 of a-z, 0-9, -');
  if (!['tutorial', 'commercial'].includes(topic.kind)) out.push('kind: tutorial or commercial');
  if (!localized(topic.title)) out.push('title: en and fr');
  if (topic.account != null && !['student', 'teacher', 'parent'].includes(topic.account)) out.push('account: student, teacher, parent or null');
  const groups = topic.kind === 'commercial' ? topic.beats : topic.chapters;
  if (!Array.isArray(groups) || !groups.length) out.push(topic.kind === 'commercial' ? 'beats: at least one' : 'chapters: at least one');
  if (topic.kind === 'commercial') {
    if (!localized(topic.hook)) out.push('hook: en and fr');
    if (!localized(topic.cta)) out.push('cta: en and fr');
    if (Array.isArray(groups) && (groups.length < 3 || groups.length > 7)) out.push('beats: 3 to 7');
  }
  (groups || []).forEach((g, gi) => {
    const where = `${topic.kind === 'commercial' ? 'beat' : 'chapter'} ${gi + 1}`;
    if (topic.kind === 'commercial') {
      if (!localized(g.problem)) out.push(`${where}: problem en and fr`);
      if (!localized(g.answer)) out.push(`${where}: answer en and fr`);
    } else if (!localized(g.title)) out.push(`${where}: title en and fr`);
    if (!Array.isArray(g.steps) || !g.steps.length) out.push(`${where}: steps`);
    (g.steps || []).forEach((s, si) => {
      const at = `${where} step ${si + 1}`;
      if (!localized(s.say)) out.push(`${at}: say en and fr`);
      if (!Array.isArray(s.ops)) out.push(`${at}: ops`);
      (s.ops || []).forEach((o, oi) => {
        const it = `${at} op ${oi + 1}`;
        if (!OPS.includes(o?.op)) return out.push(`${it}: unknown op ${o?.op}`);
        if (['tap', 'type', 'expect'].includes(o.op) && !targetOk(o.target)) out.push(`${it}: target`);
        if (o.op === 'type' && !localized(o.value)) out.push(`${it}: value`);
        if (o.op === 'scroll' && !Number.isFinite(o.by)) out.push(`${it}: by`);
        if (o.op === 'wait' && !(o.ms >= 0 && o.ms <= 15000)) out.push(`${it}: ms 0 to 15000`);
        if (o.op === 'login' && !['student', 'teacher', 'parent'].includes(o.account)) out.push(`${it}: account`);
        if (o.op === 'goto' && !/^\//.test(o.path || '')) out.push(`${it}: path starts with /`);
      });
    });
  });
  return out;
}

// A text in the take's language.
export const inLang = (v, lang) => (typeof v === 'string' ? v : v?.[lang] ?? v?.en ?? '');
