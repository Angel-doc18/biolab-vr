// The night engine. From 23:00 to 05:00 (Cameroon time), when few people use
// the app, it takes the next questions of the catalogue (every lesson example,
// lesson check and topic quiz in the app, built at deploy time by
// tools/build-catalog.cjs), solves each one on the board, has a second pass
// check it, and keeps the solution: the board then opens at once (no AI
// request, no daily allowance used) and the phone can keep it for offline use.
// A multiple choice answer that does not match the bank's is kept aside for a
// person to look at, and is never shown to students. It uses the free AI keys
// only, a few questions at a time, and stops for the night when they are used
// up, leaving the day's allowance to the students.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { now } from './http.js';
import { sha256 } from './crypto.js';
import { setting } from './settings.js';
import { checkSolution, solveQuestion } from './ai.js';

const FILE = fileURLToPath(new URL('../../assets/question-catalog.json', import.meta.url));
const TZ_MS = 3600_000; // Cameroon, UTC+1
const BATCH = 3; // questions per tick (a tick every 5 minutes: about 36 an hour)
const ORDER = { example: 0, check: 1, quiz: 2 };
const EXAM = new Set(['Form 5', 'Upper Sixth']);

let catalog = null;
export function loadCatalog() {
  if (catalog) return catalog;
  if (!existsSync(FILE)) return (catalog = { items: [], byId: new Map() });
  const raw = JSON.parse(readFileSync(FILE, 'utf8'));
  // the order of work: worked examples first (they need the board most), then
  // lesson checks, then topic quizzes; exam classes before the others
  const items = raw.items.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || Number(EXAM.has(b.form)) - Number(EXAM.has(a.form)));
  return (catalog = { built: raw.built, items, byId: new Map(items.map((x) => [x.id, x])) });
}

const norm = (q) => String(q || '').replace(/\s+/g, ' ').trim().toLowerCase();
// The key a kept solution is found by, whoever asks (any class, any lesson).
export const catalogKey = (subject, lang, question) => sha256(JSON.stringify(['catalog', subject, lang, norm(question)]));
// The option a solution chose: its letter, or else the words of an option.
function letterOf(answer, question) {
  const a = String(answer || '');
  const found = /^\s*\(?([A-D])\s*[.):-]/i.exec(a) || /\(([A-D])\)/.exec(a) || /\b(?:answer|option)\s*(?:is\s*)?\(?([A-D])\b/i.exec(a);
  if (found) return found[1].toUpperCase();
  const low = a.toLowerCase();
  const options = [...String(question || '').matchAll(/^([A-D])\. (.+)$/gm)].map((m) => [m[1], m[2].trim().toLowerCase()]);
  const hits = options.filter(([, t]) => t.length > 1 && low.includes(t)).sort((x, y) => y[1].length - x[1].length);
  return hits.length && (hits.length === 1 || hits[0][1].length > hits[1][1].length) ? hits[0][0] : null;
}
const MCQ_NOTE = '\n\n(Multiple choice: the answer must start with the letter of the correct option, for example "B. ...")';
const examClass = (subject) => (String(subject).startsWith('a-') ? 'Upper Sixth' : 'Form 5');

export const nightOf = (t = now()) => {
  const d = new Date(t + TZ_MS);
  if (d.getUTCHours() < 5) d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
export const inNight = (t = now()) => {
  const h = new Date(t + TZ_MS).getUTCHours();
  return h >= 23 || h < 5;
};

// One question: solved, checked, kept (or set aside).
export async function workOn(env, item) {
  const className = item.form || examClass(item.subject);
  const asked = item.key ? `${item.text}${MCQ_NOTE}` : item.text;
  // one key at a time; multiple choice (checked against the bank's answer
  // anyway) at medium depth, worked examples at full depth
  const thrift = { reasoning: item.key ? 'medium' : 'high' };
  let solution = await solveQuestion(env, { subject: item.subject, lang: 'en', className, question: asked, lesson: null, thrift });
  const verdict = await checkSolution(env, { subject: item.subject, className, question: item.text, solution, thrift });
  if (!verdict.correct && verdict.problems) {
    solution = await solveQuestion(env, { subject: item.subject, lang: 'en', className, question: asked, lesson: null, note: verdict.problems, thrift: { reasoning: 'high' } }).catch(() => solution);
  }
  let status = verdict.correct ? 'verified' : 'checked';
  let aiKey = null;
  if (item.key) {
    aiKey = letterOf(solution.answer, item.text);
    status = aiKey === item.key ? 'verified' : 'disagree';
  }
  if (status !== 'disagree') {
    await env.DB.prepare('INSERT OR REPLACE INTO ai_explanations (key, kind, body, created_at) VALUES (?, ?, ?, ?)')
      .bind(await catalogKey(item.subject, 'en', item.text), 'solve', JSON.stringify(solution), now())
      .run();
  }
  return { status, aiKey, note: verdict.problems || null };
}

let busy = false;
// Every 5 minutes (server/main.js): a few questions, at night only.
export async function nightTick(env, t = now(), { force = false } = {}) {
  if (busy || setting('night_engine') === 'off' || (!force && !inNight(t))) return null;
  const { items } = loadCatalog();
  if (!items.length) return null;
  busy = true;
  try {
    const day = nightOf(t);
    await env.DB.prepare('INSERT INTO night_runs (day, started_at, last_at) VALUES (?, ?, ?) ON CONFLICT(day) DO NOTHING').bind(day, t, t).run();
    const run = await env.DB.prepare('SELECT * FROM night_runs WHERE day = ?').bind(day).first();
    const cap = Math.max(0, Number(setting('night_cap') || 300));
    if (run.stopped || run.done >= cap) return run;
    const { results } = await env.DB.prepare('SELECT id, status, tries FROM night_items').all();
    const seen = new Map(results.map((r) => [r.id, r]));
    const next = items.filter((x) => !seen.has(x.id) || (seen.get(x.id).status === 'failed' && seen.get(x.id).tries < 3)).slice(0, BATCH);
    let failures = 0;
    for (const item of next) {
      const prev = seen.get(item.id);
      let out;
      try {
        out = await workOn(env, item);
      } catch (e) {
        failures += 1;
        out = { status: 'failed', aiKey: null, note: String(e?.message || e).slice(0, 300) };
      }
      await env.DB.prepare(
        `INSERT INTO night_items (id, subject, kind, status, key, ai_key, note, tries, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET status = excluded.status, ai_key = excluded.ai_key, note = excluded.note, tries = excluded.tries, updated_at = excluded.updated_at`
      )
        .bind(item.id, item.subject, item.kind, out.status, item.key || null, out.aiKey, out.note, (prev?.tries || 0) + 1, now())
        .run();
      await env.DB.prepare(
        `UPDATE night_runs SET last_at = ?, done = done + 1, verified = verified + ?, disagree = disagree + ?, failed = failed + ? WHERE day = ?`
      )
        .bind(now(), out.status === 'verified' || out.status === 'checked' ? 1 : 0, out.status === 'disagree' ? 1 : 0, out.status === 'failed' ? 1 : 0, day)
        .run();
      // the free keys are used up (or the AI is down): stop for tonight
      if (failures >= 2) {
        await env.DB.prepare('UPDATE night_runs SET stopped = ? WHERE day = ?').bind('The free AI keys are used up for tonight; it carries on tomorrow night.', day).run();
        break;
      }
    }
    return await env.DB.prepare('SELECT * FROM night_runs WHERE day = ?').bind(day).first();
  } finally {
    busy = false;
  }
}

// What the console shows: how far it is, tonight and the last nights, and
// the answers that need a person.
export async function nightReport(env) {
  const { items, built } = loadCatalog();
  const total = items.reduce((a, x) => ((a[x.kind] = (a[x.kind] || 0) + 1), a), {});
  const { results: counts } = await env.DB.prepare('SELECT status, COUNT(*) AS n FROM night_items GROUP BY status').all();
  const { results: runs } = await env.DB.prepare('SELECT * FROM night_runs ORDER BY day DESC LIMIT 7').all();
  const { results: dis } = await env.DB.prepare("SELECT id, subject, key, ai_key, note, updated_at FROM night_items WHERE status = 'disagree' ORDER BY updated_at DESC LIMIT 40").all();
  const { byId } = loadCatalog();
  return {
    on: setting('night_engine') !== 'off',
    cap: Number(setting('night_cap') || 300),
    built: built || null,
    catalog: { total: items.length, byKind: total },
    done: Object.fromEntries(counts.map((r) => [r.status, r.n])),
    runs,
    disagree: dis.map((d) => ({ ...d, question: byId.get(d.id)?.text || '', why: byId.get(d.id)?.why || '' })),
  };
}
