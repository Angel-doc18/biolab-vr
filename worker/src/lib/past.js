// GCE past papers: finding the questions in the pages a person sends, solving
// each question once (stored, so nobody's phone ever asks the AI to solve it
// again), who may see a paper, and the pack a phone downloads to use the paper
// offline. Routes in routes/past.js.
import { z } from 'zod';
import { now } from './http.js';
import { uuid } from './crypto.js';
import { solveOne, task } from './study.js';
import { subjectTitle } from './subjects.js';

export const levelOf = (subject) => (String(subject).startsWith('a-') ? 'A' : 'O');

// A paper kept as its printed pages: one image per page in PAST_DOCS/<id>/<n>.png.
export const PAST_DOCS = () => process.env.PAST_DOCS || `${process.env.DATA_DIR || '/data'}/past-docs`;
export const docPages = (p) => {
  try {
    const list = p?.doc_pages ? JSON.parse(p.doc_pages) : null;
    return Array.isArray(list) && list.length ? list : null;
  } catch {
    return null;
  }
};
// The examination class a paper is written for (the AI explains at that level).
const examClass = (subject) => (levelOf(subject) === 'A' ? 'Upper Sixth' : 'Form 5');

// The letter of a multiple-choice answer ("B. 25 cm", "(C)", "Answer: D ...").
export function keyOf(answer) {
  const t = String(answer || '').trim();
  // the letter needs its punctuation ("B." "(B)" "B)"), so "A cell" is not option A
  const m = /^(?:[Aa]nswer\s*[:=]?\s*|[Oo]ption\s+)?\(?\s*([A-E])\s*(?:[).:\-–]|$)/.exec(t) || /\b(?:answer\s+is|option|letter)\s*\(?([A-E])\b\)?/i.exec(t) || /\(([A-E])\)/.exec(t);
  return m ? m[1].toUpperCase() : null;
}

// The letter from the answer, or else the printed option the answer gives
// (the same numbers, or the option's words in the answer).
const numbers = (t) => (String(t).match(/-?\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));
const words = (t) => String(t).toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim();
export function keyFrom(answer, options) {
  const k = keyOf(answer);
  if (k) return k;
  const opts = (options || []).map((o, i) => ({ letter: /^\s*\(?([A-E])\b/i.exec(o)?.[1]?.toUpperCase() || 'ABCDE'[i], text: String(o).replace(/^\s*\(?[A-E]\s*[).:\-–]?\s*/i, '') }));
  const a = numbers(answer);
  if (a.length) {
    const hit = opts.filter((o) => {
      const n = numbers(o.text);
      return n.length && n.every((x) => a.some((y) => Math.abs(x - y) < 1e-9));
    });
    if (hit.length === 1) return hit[0].letter;
  }
  const aw = words(answer);
  const hit = opts.filter((o) => words(o.text).length > 2 && aw.includes(words(o.text)));
  return hit.length === 1 ? hit[0].letter : null;
}

const parse = (s, fallback = null) => {
  try {
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
};
export const questionOut = (q, { solution = false } = {}) => {
  const b = parse(q.body, {});
  const sol = parse(q.solution);
  return {
    id: q.id,
    n: q.n,
    label: q.label,
    kind: q.kind,
    text: b.text || '',
    parts: b.parts || [],
    options: b.options || [],
    marks: b.marks ?? null,
    page: b.page ?? null,
    figure: Boolean(b.figure),
    diagram: b.diagram || null, // one of the app's own diagrams (practice papers)
    doubts: b.doubts || [], // a teacher's test: what the reading was not sure of
    source: b.source || null, // a teacher's test: 'typed' | 'read'
    key: q.answer_key || null,
    solved: Boolean(sol),
    ...(solution ? { solution: sol } : sol ? { answer: sol.answer } : {}),
  };
};
// The question as the AI and the PDFs read it: the stem, its parts with
// their marks, and the options, as printed.
export const questionText = (q) =>
  [
    q.text,
    ...(q.parts || []).map((pt) => `(${pt.label}) ${pt.text}${pt.marks ? ` [${pt.marks} mark${pt.marks > 1 ? 's' : ''}]` : ''}`),
    ...(q.kind === 'mcq' ? q.options : []),
  ]
    .filter(Boolean)
    .join('\n');

// ---------- reading a paper, word for word ----------
const PAPER_SYSTEM = (subject) => `You copy pages of a ${subjectTitle(subject)} examination paper (Cameroon GCE Board) into data, exactly as they are printed, so students see the real questions of that paper.
- Copy every word, number, unit, symbol, chemical formula and punctuation mark exactly as printed. Do not correct, reword, shorten, summarise, explain, translate or add anything. Keep the spelling and the capital letters. Write powers and indices as printed (cm³, m s⁻², H₂O, 10⁻³).
- Write all mathematics in plain text with Unicode symbols: x², √(x + 1), (3x + 2)/(x − 1), ∫, Σ, ≤, ≥, ≠, π, θ, °. Never use LaTeX and never write a backslash.
- One item per numbered question (1, 2, 3 ...). The text before its parts goes in "stem"; its parts (a), (b), (i), (ii) ... go in "parts" in order, each with its label as printed (for example "a", "b(i)") and its text and marks exactly as printed.
- Multiple choice: the question in "stem" and every option in "options" exactly as printed, each starting with its letter ("A. ..."). Never say which option is correct.
- Leave out the cover page, instructions to candidates, page numbers, headers, footers, "Turn over" and the blank lines for answers.
- "figure": true when the question uses a figure, diagram, graph, table, map, apparatus or photograph printed on the page (do not describe it).
- When the page starts in the middle of a question whose number is not on this page, give it the number "cont" and copy what is there.
- "title", "year" and "paper": as printed on the page, when shown.
Reply with JSON only: {"title": string, "year": number | null, "paper": number | null, "questions": [{"number": string, "type": "mcq" | "structured", "stem": string, "options": [string], "parts": [{"label": string, "text": string, "marks": number | null}], "marks": number | null, "figure": boolean}]}`;

// A teacher's own test: typed or handwritten pages, copied exactly, with
// every word the reading is not sure of listed with its likely readings, so
// the teacher is asked instead of a wrong word being printed.
const TEST_SYSTEM = (subject) => `You copy the pages of a ${subjectTitle(subject)} test written by a teacher in Cameroon (typed, printed or handwritten) into data, exactly as written, so it can be printed cleanly.
- Copy every word, number, unit, symbol and formula exactly as written. Do not correct, reword, add or answer anything. Write powers and indices properly (cm³, m s⁻², H₂O).
- One item per numbered question. The text before its parts goes in "stem"; its parts (a), (b), (i) ... in "parts", each with its label and its marks when written.
- Multiple choice: the question in "stem" and every option in "options", each starting with its letter ("A. ..."). If the teacher marked the right option (ticked, circled, underlined or written as the answer), give its letter in "answer"; otherwise leave it empty.
- Marks: the marks written for the question or each part, else null.
- "unsure": every word, number or symbol you cannot read with certainty (smudged, unclear handwriting, cut off). For each one: "where" (for example "question 3", "option B", "part (b)"), "read" (exactly what you wrote in the data for it) and "choices" (two or three likely readings, the most likely first). Leave it empty when everything is clear.
- "figure": true when the question uses a drawing, diagram, table or graph on the page.
- Leave out headers with the school name, instructions, page numbers and answer lines.
Reply with JSON only: {"title": string, "year": null, "paper": null, "questions": [{"number": string, "type": "mcq" | "structured", "stem": string, "options": [string], "answer": string, "parts": [{"label": string, "text": string, "marks": number | null}], "marks": number | null, "figure": boolean, "unsure": [{"where": string, "read": string, "choices": [string]}]}]}`;

const s = (n) => z.coerce.string().transform((v) => v.slice(0, n));
const Read = z.object({
  title: s(200).default(''),
  year: z.coerce.number().nullable().catch(null).default(null),
  paper: z.coerce.number().nullable().catch(null).default(null),
  questions: z
    .array(
      z.object({
        number: s(20).default(''),
        type: z.enum(['mcq', 'structured']).catch('structured'),
        stem: s(6000).default(''),
        options: z.array(s(500)).default([]),
        parts: z.array(z.object({ label: s(20).default(''), text: s(4000), marks: z.coerce.number().nullable().catch(null).default(null) })).default([]),
        marks: z.coerce.number().nullable().catch(null).default(null),
        figure: z.coerce.boolean().catch(false).default(false),
        answer: s(4).catch('').default(''),
        unsure: z.array(z.object({ where: s(80).default(''), read: s(300).default(''), choices: z.array(s(300)).default([]) })).catch([]).default([]),
      })
    )
    .default([]),
});

// Text into pieces at page breaks (about 20,000 characters each).
function pieces(text, size = 20_000) {
  const pages = String(text || '').split(/(?=--- Page \d+ ---)/);
  const out = [];
  let cur = '';
  for (const pg of pages) {
    if (cur && cur.length + pg.length > size) {
      out.push(cur);
      cur = '';
    }
    cur += pg;
    while (cur.length > size) {
      out.push(cur.slice(0, size));
      cur = cur.slice(size);
    }
  }
  if (cur.trim()) out.push(cur);
  return out;
}

export async function readPaper(env, subject, { text, image }, test = false) {
  const r = await task(env, {
    system: test ? TEST_SYSTEM(subject) : PAPER_SYSTEM(subject),
    prompt: text ? `The paper's text:\n\"\"\"\n${text}\n\"\"\"` : 'The page is in the photo.',
    images: image ? [image] : [],
    schema: Read,
    maxTokens: 8000,
    reasoning: 'low',
  });
  return r.questions.filter((q) => q.stem.trim() || q.parts.length || q.options.length);
}

// Joins what was read page by page: a question that goes on over a page
// ("cont", or the same number again) is one question.
export function joinQuestions(list) {
  const out = [];
  for (const q of list) {
    const prev = out[out.length - 1];
    const num = q.number.replace(/[.)\s]+$/, '').trim();
    if (prev && (num === 'cont' || num === '' || num === prev.number)) {
      if (q.stem.trim()) {
        if (prev.parts.length) prev.parts[prev.parts.length - 1].text += `\n${q.stem}`;
        else prev.stem = `${prev.stem}\n${q.stem}`.trim();
      }
      prev.parts.push(...q.parts);
      prev.options.push(...q.options);
      prev.figure = prev.figure || q.figure;
      prev.unsure = [...(prev.unsure || []), ...(q.unsure || [])];
      if (q.answer && !prev.answer) prev.answer = q.answer;
      if (q.marks && !prev.marks) prev.marks = q.marks;
      continue;
    }
    out.push({ ...q, number: num || String(out.length + 1), parts: [...q.parts], options: [...q.options], unsure: [...(q.unsure || [])] });
  }
  return out;
}

// ---------- jobs (finding questions, solving them) ----------
// One job per paper at a time on this server; its progress is kept on the
// paper (job) so the app can show it, and a job cut short by a restart shows
// as stopped (it can be run again: solving goes on from where it stopped).
const running = new Set();
export const isRunning = (id) => running.has(id);
async function setJob(env, id, job) {
  await env.DB.prepare('UPDATE past_papers SET job = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify({ ...job, at: now() }), now(), id).run();
}
export function jobOf(p) {
  const j = parse(p.job);
  if (!j) return null;
  return { ...j, running: running.has(p.id) };
}

function start(env, paper, kind, work) {
  if (running.has(paper.id)) return false;
  running.add(paper.id);
  (async () => {
    try {
      await work();
    } catch (e) {
      console.error('past_job', kind, e?.message);
      await setJob(env, paper.id, { kind, done: 0, total: 0, error: e?.message || 'The job stopped.' }).catch(() => {});
    } finally {
      running.delete(paper.id);
    }
  })();
  return true;
}

// Finds the questions in every page and file of the paper. Replaces the
// questions found before (a fresh read of the pages).
export function startExtract(env, paper) {
  return start(env, paper, 'extract', async () => {
    const { results: pages } = await env.DB.prepare('SELECT n, mime, data FROM past_pages WHERE paper_id = ? ORDER BY n').bind(paper.id).all();
    const { results: sources } = await env.DB.prepare('SELECT text FROM past_sources WHERE paper_id = ? ORDER BY created_at').bind(paper.id).all();
    const total = pages.length + sources.reduce((a, src) => a + pieces(src.text).length, 0);
    let done = 0;
    const found = [];
    const failed = [];
    await setJob(env, paper.id, { kind: 'extract', done, total });
    const read = async (args, page) => {
      // The free vision keys allow only a few pages a minute: wait and try again.
      for (let tries = 0; ; tries++) {
        try {
          for (const q of await readPaper(env, paper.subject, args, paper.kind === 'test')) found.push({ ...q, page });
          break;
        } catch (e) {
          if (tries < 12) {
            await new Promise((r) => setTimeout(r, 16_000));
            continue;
          }
          failed.push(page ? `page ${page}` : 'a file');
          console.error('past_extract', e?.message);
          break;
        }
      }
      done += 1;
      await setJob(env, paper.id, { kind: 'extract', done, total });
    };
    for (const src of sources) for (const piece of pieces(src.text)) await read({ text: piece }, null);
    for (const pg of pages) await read({ image: { mediaType: pg.mime, data: pg.data } }, pg.n);
    if (!found.length) {
      await setJob(env, paper.id, { kind: 'extract', done, total, error: failed.length ? `No question could be read (${failed.join(', ')}). Try clearer photos.` : 'No question was found in these pages.' });
      return;
    }
    const t = now();
    const joined = joinQuestions(found).slice(0, 120);
    const test = paper.kind === 'test';
    // a test keeps the questions the teacher typed; what was read before is read again
    const stmts = [env.DB.prepare(test ? "DELETE FROM past_questions WHERE paper_id = ? AND json_extract(body, '$.source') = 'read'" : 'DELETE FROM past_questions WHERE paper_id = ?').bind(paper.id)];
    const after = test ? (await env.DB.prepare("SELECT COALESCE(MAX(n), 0) AS n FROM past_questions WHERE paper_id = ? AND COALESCE(json_extract(body, '$.source'), '') != 'read'").bind(paper.id).first()).n : 0;
    joined.forEach((q, i) => {
      const kind = q.type === 'mcq' && q.options.length >= 2 ? 'mcq' : 'structured';
      const partMarks = q.parts.reduce((a, pt) => a + (Number(pt.marks) || 0), 0);
      const body = {
        text: q.stem.trim(),
        parts: kind === 'mcq' ? [] : q.parts.map((pt) => ({ label: pt.label.replace(/^\(|\)$/g, ''), text: pt.text.trim(), marks: pt.marks ?? null })),
        options: kind === 'mcq' ? q.options.slice(0, 6) : [],
        marks: q.marks ?? (kind === 'mcq' ? 1 : partMarks || null),
        page: q.page ?? null,
        figure: Boolean(q.figure),
        ...(test ? { source: 'read', doubts: (q.unsure || []).filter((d) => d.read && d.choices.length).slice(0, 12) } : {}),
      };
      const key = test && kind === 'mcq' && /^[A-E]$/i.test(q.answer || '') ? q.answer.toUpperCase() : null;
      stmts.push(env.DB.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)').bind(uuid(), paper.id, after + i + 1, test ? String(after + i + 1) : q.number || String(i + 1), kind, JSON.stringify(body), key, t));
    });
    await env.DB.batch(stmts);
    await setJob(env, paper.id, { kind: 'extract', done, total, found: joined.length, ...(failed.length ? { error: `Some pages could not be read (${failed.join(', ')}). Check the questions and add any that are missing.` } : {}) });
  });
}

// A figure, diagram, table or graph the question refers to: the page photo is
// sent with it (only then, to keep each request small).
const SEES = /\b(figure|fig\.|diagram|graph|table|shown|below|above|drawing|photograph|map|apparatus|circuit|structure)\b/i;

// Solves every question that has no solution yet, two at a time.
export function startSolve(env, paper) {
  return start(env, paper, 'solve', async () => {
    const { results: qs } = await env.DB.prepare('SELECT * FROM past_questions WHERE paper_id = ? AND solution IS NULL ORDER BY n').bind(paper.id).all();
    const total = qs.length;
    let done = 0;
    let failed = 0;
    await setJob(env, paper.id, { kind: 'solve', done, total });
    const pageCache = new Map();
    const pageOf = async (n) => {
      if (!pageCache.has(n)) pageCache.set(n, await env.DB.prepare('SELECT mime, data FROM past_pages WHERE paper_id = ? AND n = ?').bind(paper.id, n).first());
      return pageCache.get(n);
    };
    const one = async (row) => {
      const q = questionOut(row);
      try {
        const page = q.page && (q.figure || SEES.test(questionText(q))) ? await pageOf(q.page) : null;
        const sol = await solveOne(env, {
          question: `${q.label ? `Question ${q.label}${q.marks ? ` (${q.marks} mark${q.marks > 1 ? 's' : ''})` : ''}\n` : ''}${questionText(q)}${q.kind === 'mcq' ? '\n\n(Multiple choice: the answer must start with the letter of the correct option, for example "B. ...")' : ''}`,
          subject: paper.subject,
          className: (paper.kind === 'test' && parse(paper.header, {})?.className) || examClass(paper.subject),
          lang: 'en',
          mode: paper.kind === 'test' ? 'teacher' : 'student',
          images: page ? [{ mediaType: page.mime, data: page.data }] : [],
          guide: q.kind === 'structured',
        });
        const key = q.kind === 'mcq' ? keyFrom(sol.answer, q.options) : null;
        await env.DB.prepare('UPDATE past_questions SET solution = ?, answer_key = COALESCE(answer_key, ?), solved_at = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(sol), key, now(), now(), row.id).run();
      } catch (e) {
        failed += 1;
        console.error('past_solve', e?.message);
      }
      done += 1;
      await setJob(env, paper.id, { kind: 'solve', done, total, failed });
    };
    const queue = [...qs];
    const worker = async () => {
      while (queue.length) await one(queue.shift());
    };
    await Promise.all([worker(), worker()]);
    await setJob(env, paper.id, { kind: 'solve', done, total, failed, ...(failed ? { error: `${failed} question${failed > 1 ? 's' : ''} could not be solved. Run Solve again.` } : {}) });
  });
}

// ---------- who sees a paper ----------
// Klass8's published papers: everyone. A teacher's: the teacher, and (once
// published) the students of the classes the teacher chose.
export async function visiblePapers(env, user, { subject } = {}) {
  const bySubject = subject ? ' AND subject = ?' : '';
  const sub = subject ? [subject] : [];
  const { results: mine } = await env.DB.prepare(`SELECT * FROM past_papers WHERE status = 'published' AND owner_kind = 'klass8' AND kind != 'test'${bySubject}`).bind(...sub).all();
  let theirs = [];
  if (user.role === 'teacher') {
    theirs = (await env.DB.prepare(`SELECT * FROM past_papers WHERE owner_kind = 'teacher' AND owner_id = ? AND status = 'published' AND kind != 'test'${bySubject}`).bind(user.id, ...sub).all()).results;
  } else if (user.role === 'student') {
    const { results: classes } = await env.DB.prepare('SELECT class_id FROM class_members WHERE student_id = ?').bind(user.id).all();
    const ids = new Set(classes.map((c) => c.class_id));
    if (ids.size) {
      const { results } = await env.DB.prepare(
        `SELECT p.* FROM past_papers p WHERE p.owner_kind = 'teacher' AND p.status = 'published' AND p.kind != 'test'${bySubject.replace('subject', 'p.subject')}
           AND p.owner_id IN (SELECT c.teacher_id FROM class_members m JOIN classes c ON c.id = m.class_id WHERE m.student_id = ?)`
      )
        .bind(...sub, user.id)
        .all();
      theirs = results.filter((p) => parse(p.class_ids, []).some((c) => ids.has(c)));
    }
  }
  return [...mine, ...theirs];
}

// A printed-page GCE paper's solutions (server/gce-solve.mjs): how many of its
// questions are checked and ready. Its version rises as more are ready, so a
// phone's saved copy is refreshed.
const solutionsOf = (p) => {
  const s = parse(p.solutions);
  return s && s.questions ? { ready: s.verified || 0, questions: s.questions, held: s.held || 0, done: s.stage === 'done' } : null;
};
export const verifiedState = (sol) => ['agreed', 'majority', 'corrected'].includes(sol?.verify?.state);

export const paperOut = (p, extra = {}) => ({
  id: p.id,
  subject: p.subject,
  level: p.level,
  year: p.year,
  paper: p.paper,
  session: p.session || null,
  title: p.title,
  minutes: p.minutes || null,
  owner: p.owner_kind,
  kind: p.kind || 'past', // 'past' (free) | 'practice' (with full access) | 'test' (a teacher's own)
  ...(p.kind === 'test' ? { header: parse(p.header, {}), approvedAt: p.approved_at || null } : {}),
  status: p.status,
  version: docPages(p) && solutionsOf(p) ? p.version * 100000 + solutionsOf(p).ready : p.version,
  updatedAt: p.updated_at,
  ...(docPages(p) ? { format: 'document', docPages: docPages(p).length, ...(p.doc_note != null ? { note: p.doc_note } : {}), ...(solutionsOf(p) ? { solutions: solutionsOf(p) } : {}) } : {}),
  ...extra,
});

// The whole paper for the phone: questions with their solutions and answer
// keys, and the page photos its questions are on.
export async function buildPack(env, p) {
  const { results: rows } = await env.DB.prepare('SELECT * FROM past_questions WHERE paper_id = ? ORDER BY n').bind(p.id).all();
  let questions = rows.map((r) => questionOut(r, { solution: true }));
  // a printed-page GCE paper: only checked keys and solutions reach phones; a
  // question still being checked comes without them (held)
  if (docPages(p)) {
    questions = questions.map((q) => (verifiedState(q.solution) ? q : { ...q, key: null, solution: null, solved: false, held: true }));
    return { ...paperOut(p), document: true, questions, pages: [] };
  }
  const want = [...new Set(questions.map((q) => q.page).filter(Boolean))];
  const pages = [];
  for (const n of want) {
    const pg = await env.DB.prepare('SELECT n, mime, data FROM past_pages WHERE paper_id = ? AND n = ?').bind(p.id, n).first();
    if (pg) pages.push(pg);
  }
  const teacher = p.owner_kind === 'teacher' ? await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(p.owner_id).first() : null;
  return { ...paperOut(p), teacher: teacher?.name || null, questions, pages };
}
