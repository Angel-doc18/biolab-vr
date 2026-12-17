// GCE solutions engine (2026-12-17). Every GCE paper kept as printed pages
// (owner 'gce-documents') gets its questions read and solved once, checked by
// more than one AI family, and saved, so the app can mark a sat paper, play
// each solution on the board and give the answers as a PDF without asking the
// AI again (no wait on a slow network, no AI used by students' requests).
//
// For each paper, most used first (real GCE before mocks, newest years first):
//   1. read: each page is read by a vision model into its questions, copied
//      exactly and never answered; a question going over a page is joined.
//   2. solve: each question is solved on the board by the app's solver (it
//      checks its own answer and solves again when the check fails).
//   3. cross-check by another AI family, on its own:
//      - multiple choice: it works out the letter; the same letter = agreed.
//        Otherwise a third family decides: two out of three wins (the
//        solution is written again for that letter); three different = held.
//      - written answers: an examiner checks every step; wrong = solved again
//        with what was wrong and checked by the third family; still wrong = held.
//   A held question is never shown as correct (the app says it is being
//   checked); they are listed in held.jsonl for a person to settle.
// Everything is in the database, so it goes on after a restart.
//
// Night only (21:00 to 05:00 UTC, 22:00 to 06:00 in Cameroon) and two
// requests at a time, so the students' AI in the day is never touched. A cron
// starts it at 21:00; it stops by itself at 05:00.
//   docker exec -d klass8-api node --disable-warning=ExperimentalWarning server/gce-solve.mjs [--only <paper id>] [--anytime] [--papers N]
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { D1 } from './d1.js';
import { loadSettings } from '../src/lib/settings.js';
import { joinQuestions, keyFrom, questionText, readPaper } from '../src/lib/past.js';
import { solveOne, task } from '../src/lib/study.js';

const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const ONLY = arg('--only');
const ANYTIME = args.includes('--anytime');
const MAX_PAPERS = Number(arg('--papers')) || Infinity;
const WORKERS = 2;

const DATA = process.env.DATA_DIR || '/data';
const DB = new D1(path.join(DATA, 'klass8.db'));
const env = { ...process.env, DATA_DIR: DATA, DB };
const HOME = path.join(DATA, 'gce-solve');
fs.mkdirSync(HOME, { recursive: true });
const log = (s) => fs.appendFileSync(path.join(HOME, 'engine.log'), `${new Date().toISOString()} ${s}\n`);
const now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () => crypto.randomUUID();
const night = () => {
  const h = new Date().getUTCHours();
  return h >= 21 || h < 5;
};
const go = () => ANYTIME || night();
const FAMILIES = ['gemini', 'mistral', 'groq'];
const others = (who, n = 2) => FAMILIES.filter((f) => f !== who).slice(0, n);
const SEES = /\b(figure|fig\.|diagram|graph|table|shown|below|above|drawing|photograph|map|apparatus|circuit|structure)\b/i;
const levelOf = (subject) => (String(subject).startsWith('a-') ? 'A' : 'O');
const classOf = (subject) => (levelOf(subject) === 'A' ? 'Upper Sixth' : 'Form 5');

// ---------- the AI, retried (a free key can be busy for a while) ----------
async function retry(what, fn, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    if (!go()) throw new Error('night is over');
    try {
      return await fn();
    } catch (e) {
      last = e;
      log(`retry ${what}: ${String(e?.message || e).slice(0, 160)}`);
      await sleep(15_000 * (i + 1));
    }
  }
  throw last;
}

const Letter = z.object({ letter: z.coerce.string().transform((v) => v.trim().toUpperCase().replace(/[^A-E]/g, '').slice(0, 1)), reason: z.coerce.string().default('') });
const MCQ_SYSTEM = (subject) => `You are a senior Cameroon GCE examiner in ${subject}. Work out the correct option of this multiple-choice question yourself, carefully and independently, from the theory (use the page photo when the question refers to a figure, table or graph). Reply with JSON only: {"letter": "A" | "B" | "C" | "D" | "E", "reason": string (one or two sentences)}`;
async function mcqLetter(q, images, subject, providers) {
  let who = null;
  const r = await task(env, {
    system: MCQ_SYSTEM(subject),
    prompt: `Question ${q.label}:\n"""\n${questionText(q)}\n"""`,
    images,
    schema: Letter,
    maxTokens: 3000,
    reasoning: 'high',
    providers,
    onAnswer: (m) => (who = m.provider),
  });
  return { ...r, who };
}

const Verdict = z.object({ correct: z.coerce.boolean(), problems: z.coerce.string().default('') });
const CHECK_SYSTEM = `You are a senior Cameroon GCE examiner checking a worked solution before students see it. First work the question out yourself, independently. Then check every step of the solution against your own working: each number and calculation, each unit, sign and rounding, each formula, each balanced equation, each definition and fact. Be strict: an answer that is wrong, incomplete or not what the question asks is not correct. Small differences of wording are fine.
Reply with JSON only: {"correct": true} if the whole solution is right, or {"correct": false, "problems": string} saying exactly what is wrong and what the right working or answer is.`;
async function checkWritten(q, sol, images, providers) {
  let who = null;
  const written = sol.steps.map((s, i) => `Step ${i + 1}: ${s.board}`).join('\n') + `\nFinal answer: ${sol.answer}`;
  const r = await task(env, {
    system: CHECK_SYSTEM,
    prompt: `Question ${q.label}:\n"""\n${questionText(q)}\n"""\n\nWorked solution to check:\n"""\n${written}\n"""`,
    images,
    schema: Verdict,
    maxTokens: 4000,
    reasoning: 'high',
    providers,
    onAnswer: (m) => (who = m.provider),
  });
  return { ...r, who };
}

// ---------- pages ----------
function pageImage(id, n) {
  for (const [ext, mediaType] of [['jpg', 'image/jpeg'], ['png', 'image/png']]) {
    const f = path.join(DATA, 'past-docs', id, `${n}.${ext}`);
    if (fs.existsSync(f)) return { mediaType, data: fs.readFileSync(f).toString('base64') };
  }
  return null;
}

async function summary(paper, extra = {}) {
  const { results } = await DB.prepare('SELECT kind, label, solution FROM past_questions WHERE paper_id = ?').bind(paper.id).all();
  const verified = results.filter((r) => /"state":"(agreed|majority|corrected)"/.test(r.solution || '')).length;
  const held = results.filter((r) => /"state":"held"/.test(r.solution || '')).length;
  const solved = results.filter((r) => r.solution).length;
  const s = { questions: results.length, solved, verified, held, at: now(), ...extra };
  await DB.prepare('UPDATE past_papers SET solutions = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(s), now(), paper.id).run();
  return s;
}

// numbering gaps in a paper of numbered questions (a page read badly)
function gapsOf(rows) {
  const nums = rows.map((r) => Number(String(r.label).match(/^\d+/)?.[0])).filter((n) => n > 0);
  if (!nums.length) return [];
  const have = new Set(nums);
  const out = [];
  for (let n = 1; n <= Math.max(...nums); n++) if (!have.has(n)) out.push(n);
  return out;
}

async function readAll(paper) {
  const pages = JSON.parse(paper.doc_pages || '[]').length;
  const found = [];
  for (let n = 1; n <= pages; n++) {
    const image = pageImage(paper.id, n);
    if (!image) continue;
    const qs = await retry(`read ${paper.id} p${n}`, () => readPaper(env, paper.subject, { image }));
    for (const q of qs) found.push({ ...q, page: n });
    await summary(paper, { stage: 'reading', pages: n, of: pages });
  }
  const joined = joinQuestions(found);
  const t = now();
  await DB.prepare('DELETE FROM past_questions WHERE paper_id = ?').bind(paper.id).run();
  for (const [i, q] of joined.entries()) {
    const kind = q.type === 'mcq' || (q.options || []).length >= 3 ? 'mcq' : 'structured';
    // stored like the questions of other papers (questionText reads `text`)
    const body = { text: q.stem, options: q.options || [], parts: q.parts || [], marks: q.marks ?? null, page: q.page, figure: !!q.figure };
    await DB.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)')
      .bind(uuid(), paper.id, i + 1, String(q.number).slice(0, 20), kind, JSON.stringify(body), t)
      .run();
  }
  const { results } = await DB.prepare('SELECT label FROM past_questions WHERE paper_id = ?').bind(paper.id).all();
  const gaps = gapsOf(results);
  log(`read ${paper.id}: ${joined.length} questions${gaps.length ? `, missing numbers ${gaps.join(',')}` : ''}`);
  return summary(paper, { stage: 'solving', pages, gaps });
}

// ---------- one question ----------
const asQuestion = (q) => ({ label: q.label, kind: q.kind, ...JSON.parse(q.body) });
async function solveQuestion(paper, row) {
  const q = asQuestion(row);
  const subject = paper.subject;
  const page = q.page && (q.figure || SEES.test(questionText(q))) ? pageImage(paper.id, q.page) : null;
  const images = page ? [page] : [];
  const text = `Question ${q.label}${q.marks ? ` (${q.marks} mark${q.marks > 1 ? 's' : ''})` : ''}\n${questionText(q)}${q.kind === 'mcq' ? '\n\n(Multiple choice: the answer must start with the letter of the correct option, for example "B. ...")' : ''}`;
  const solve = (hint, providers) => {
    let who = null;
    return retry(`solve ${row.id}`, () =>
      solveOne(env, { question: text, subject, className: classOf(subject), lang: 'en', mode: 'student', images, guide: q.kind === 'structured', hint, providers, onAnswer: (m) => (who = m.provider) })
    ).then((sol) => ({ sol, who }));
  };

  let { sol, who } = await solve(null);
  let verify;
  if (q.kind === 'mcq') {
    const key = keyFrom(sol.answer, q.options);
    const [second, third] = others(who);
    const b = await retry(`mcq ${row.id}`, () => mcqLetter(q, images, subject, [second]));
    if (key && b.letter === key) verify = { state: 'agreed', key, by: [who, b.who] };
    else {
      const c = await retry(`mcq3 ${row.id}`, () => mcqLetter(q, images, subject, [third]));
      const votes = [key, b.letter, c.letter].filter(Boolean);
      const top = [...new Set(votes)].map((l) => [l, votes.filter((v) => v === l).length]).sort((x, y) => y[1] - x[1])[0];
      if (top && top[1] >= 2) {
        if (top[0] !== key) {
          ({ sol, who } = await solve(`Two independent examiners worked this question out and found that the correct option is ${top[0]} (${top[0] === b.letter ? b.reason : c.reason}). Check this against the theory and solve it fully.`));
        }
        const now2 = keyFrom(sol.answer, q.options);
        verify = now2 === top[0] ? { state: top[0] === key ? 'majority' : 'corrected', key: top[0], by: [who, b.who, c.who], votes } : { state: 'held', votes, reason: 'the solution does not give the agreed letter' };
      } else verify = { state: 'held', votes, reason: 'three different letters' };
    }
    const final = verify.state === 'held' ? null : verify.key;
    await DB.prepare('UPDATE past_questions SET solution = ?, answer_key = ?, solved_at = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify({ ...sol, verify }), final, now(), now(), row.id).run();
  } else {
    const [second, third] = others(who);
    const v1 = await retry(`check ${row.id}`, () => checkWritten(q, sol, images, [second]));
    if (v1.correct) verify = { state: 'agreed', by: [who, v1.who] };
    else {
      ({ sol, who } = await solve(`An examiner found these problems in a first solution: ${v1.problems}`));
      const v2 = await retry(`check2 ${row.id}`, () => checkWritten(q, sol, images, [third]));
      verify = v2.correct ? { state: 'corrected', by: [who, v1.who, v2.who] } : { state: 'held', reason: v2.problems.slice(0, 600) };
    }
    await DB.prepare('UPDATE past_questions SET solution = ?, solved_at = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify({ ...sol, verify }), now(), now(), row.id).run();
  }
  if (verify.state === 'held') fs.appendFileSync(path.join(HOME, 'held.jsonl'), `${JSON.stringify({ paper: paper.id, question: row.id, label: q.label, ...verify })}\n`);
  return verify.state;
}

async function solveAll(paper) {
  const { results } = await DB.prepare("SELECT * FROM past_questions WHERE paper_id = ? AND (solution IS NULL OR solution NOT LIKE '%\"verify\"%') ORDER BY n").bind(paper.id).all();
  const queue = [...results];
  const worker = async () => {
    while (queue.length && go()) {
      const row = queue.shift();
      try {
        const state = await solveQuestion(paper, row);
        log(`${paper.id} q${row.label}: ${state}`);
      } catch (e) {
        log(`${paper.id} q${row.label}: failed (${String(e?.message || e).slice(0, 160)})`);
        if (!go()) return;
      }
      await summary(paper, { stage: 'solving' });
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, worker));
  const s = await summary(paper, { stage: queue.length || !go() ? 'solving' : 'done' });
  return s;
}

// ---------- the papers, most used first ----------
async function main() {
  await loadSettings(env, true);
  setInterval(() => loadSettings(env, true).catch(() => {}), 60_000).unref();
  const where = "owner_id = 'gce-documents' AND status = 'published' AND kind = 'past' AND doc_pages IS NOT NULL";
  const { results } = await DB.prepare(`SELECT * FROM past_papers WHERE ${where}${ONLY ? ' AND id = ?' : ''}`).bind(...(ONLY ? [ONLY] : [])).all();
  const todo = results
    .filter((p) => (JSON.parse(p.solutions || '{}').stage || '') !== 'done')
    .sort((a, b) => (a.session ? 1 : 0) - (b.session ? 1 : 0) || b.year - a.year || levelOf(a.subject).localeCompare(levelOf(b.subject)) || a.subject.localeCompare(b.subject) || a.paper - b.paper);
  log(`start: ${todo.length} papers to go${ANYTIME ? ' (anytime)' : ''}`);
  let done = 0;
  for (const paper of todo) {
    if (!go() || done >= MAX_PAPERS) break;
    try {
      const st = JSON.parse(paper.solutions || '{}');
      if (!st.stage || st.stage === 'reading') await readAll(paper);
      const s = await solveAll(paper);
      log(`paper ${paper.id}: ${s.stage}, ${s.verified}/${s.questions} checked, ${s.held} held`);
    } catch (e) {
      log(`paper ${paper.id}: stopped (${String(e?.message || e).slice(0, 200)})`);
    }
    done += 1;
  }
  log(go() ? 'finished the list' : 'night over: stopping until tomorrow');
  process.exit(0);
}

main().catch((e) => {
  log(`crashed: ${e?.stack || e}`);
  process.exit(1);
});
