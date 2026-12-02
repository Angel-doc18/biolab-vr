// Runs every service of the teachers' Assistant once with the real AI and
// reports whether each one answered well (shape checked, timed, a short
// excerpt). Runs inside the live API container; changes nothing.
//   node /tmp/check-teacher-ai.mjs
import { D1 } from '/app/server/d1.js';
import { chatReply, explainNotes, lessonNotes, lessonPlan, makeQuestions, solveOne, summarise } from '/app/src/lib/study.js';
import { loadSettings } from '/app/src/lib/settings.js';

const env = { ...process.env, DB: new D1(`${process.env.DATA_DIR || '/data'}/klass8.db`) };
await loadSettings(env, true);
const notes = 'Photosynthesis: green plants make glucose from carbon dioxide and water using light energy absorbed by chlorophyll in the chloroplasts. Oxygen is released. Light intensity, carbon dioxide concentration and temperature limit the rate. The glucose is used for respiration, stored as starch or turned into cellulose and proteins.';
const base = { subject: 'biology', className: 'Form 4', lang: 'en', mode: 'teacher' };
const text = (x) => JSON.stringify(x).replace(/\s+/g, ' ');
const checks = [
  ['solve with a marking guide', () => solveOne(env, { ...base, question: 'Describe how the kidney controls the water content of the blood. (6 marks)' }), (r) => r && (r.steps?.length || r.answer) && (r.markingGuide?.length || r.guide)],
  ['explain notes', () => explainNotes(env, { ...base, text: notes }), (r) => r && text(r).length > 300],
  ['write a test from notes', () => makeQuestions(env, { ...base, text: notes, mcq: 3, structured: 2 }), (r) => r && text(r).includes('question')],
  ['lesson notes', () => lessonNotes(env, { ...base, topic: 'Photosynthesis', text: notes }), (r) => r && text(r).length > 500],
  ['lesson plan', () => lessonPlan(env, { ...base, topic: 'Photosynthesis', text: notes, minutes: 40 }), (r) => r && text(r).length > 400],
  ['summary', () => summarise(env, { ...base, text: notes }), (r) => r && text(r).length > 100],
  ['chat reply', () => chatReply(env, { ...base, message: 'How should I introduce enzymes to a Form 2 class in a 40 minute lesson?' }), (r) => r && text(r).length > 100],
  ['lesson plan (francophone 3e, in French)', () => lessonPlan(env, { subject: 'biology', className: '3e', lang: 'fr', topic: 'La photosynthèse', minutes: 50 }), (r) => r && text(r).length > 400 && /[éèà]/.test(text(r))],
];
let ok = 0;
for (const [name, run, good] of checks) {
  const t0 = Date.now();
  try {
    const r = await run();
    const pass = Boolean(good(r));
    if (pass) ok++;
    console.log(`${pass ? 'PASS' : 'WEAK'} ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s): ${text(r).slice(0, 150)}`);
  } catch (e) {
    console.log(`FAIL ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s): ${String(e.message).slice(0, 200)}`);
  }
}
console.log(`${ok} of ${checks.length} services answered well`);
