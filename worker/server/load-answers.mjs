// Loads a GCE paper's questions with their answers and worked solutions,
// prepared and checked by the Klass8 team (not by the night AI engine), into a
// paper kept as printed pages (owner 'gce-documents').
//
// One JSON file per paper:
//   { "id": "gce-o-biology-2026-p1",
//     "questions": [ { "n": 1, "q": "question as printed", "o": ["option A", ...],
//                      "k": "C", "p": 2, "fig": false, "s": ["working", "..."] } ] }
//   q: the stem; o: the options as printed, without their letters; k: the correct
//   letter; p: the printed page; fig: the question needs a figure of that page;
//   s: the worked solution, one line per board step.
//   x: why each other option is wrong, { "A": "...", "B": "...", ... } (every
//   letter but k); kept as solution.others and said on the board after the answer.
//   held: "why" instead of k and s when the answer cannot be given safely (a
//   typed copy whose figure is only described): the app says it is being checked.
//
// Papers 2 and 3 (written answers), one entry per question:
//   { "n": 4, "label": "B1", "q": "the stem", "parts": [{ "label": "a(i)", "text": "...", "marks": 3 }],
//     "m": 20, "p": 2, "s": [{ "part": "a(i)", "b": "the answer as written in the exam", "w": "the reason",
//     "graph": {...} }], "a": "the final answers in short", "check": "...", "mistakes": ["..."],
//     "g": [{ "point": "...", "marks": 2 }] }
//   n: its place in the paper (1, 2, 3...); label: the printed number, with the
//   section when numbers start again; g: the marking guide.
//
// The paper's earlier questions are saved first (gce-answers/backup/), then
// replaced in one transaction; the paper's version goes up so phones fetch it again.
//   docker exec klass8-api node --disable-warning=ExperimentalWarning /data/gce-answers/load-answers.mjs /data/gce-answers/<id>.json [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA = process.env.DATA_DIR || '/data';
const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DRY = process.argv.includes('--dry');
const db = new DatabaseSync(path.join(DATA, 'klass8.db'));
db.exec('PRAGMA busy_timeout = 15000');
const BACKUP = path.join(DATA, 'gce-answers', 'backup');
fs.mkdirSync(BACKUP, { recursive: true });
const LETTERS = 'ABCDE';

const flat = (v) => (typeof v === 'string' ? v : Array.isArray(v) ? v.map(flat).join(' ') : v && typeof v === 'object' ? Object.values(v).map(flat).join(' ') : '');
const stepOf = (b) =>
  typeof b === 'string'
    ? { board: b.trim(), why: '', say: '' } // the board text is also what is said
    : { board: `${b.part ? `(${b.part}) ` : ''}${String(b.b).trim()}`, why: String(b.w || '').trim(), say: '', ...(b.graph ? { graph: b.graph } : {}) };

function check(f, paper) {
  const problems = [];
  if (!Array.isArray(f.questions) || !f.questions.length) problems.push('no questions');
  const pages = JSON.parse(paper.doc_pages || '[]').length;
  const seen = new Set();
  for (const q of f.questions || []) {
    const at = `question ${q.n}`;
    if (!(q.n > 0) || seen.has(q.n)) problems.push(`${at}: number missing or repeated`);
    seen.add(q.n);
    if (!String(q.q || '').trim() && !(q.parts || []).length) problems.push(`${at}: no text`);
    if (/\\|\$/.test(`${q.q}${(q.o || []).join('')}${(q.s || []).join('')}`)) problems.push(`${at}: LaTeX or a backslash`);
    if (q.o && (q.o.length < 2 || q.o.length > 5 || q.o.some((o) => !String(o).trim()))) problems.push(`${at}: options`);
    if (!q.o && /\\|\$/.test(flat([q.parts, q.s, q.a, q.g, q.check, q.mistakes]))) problems.push(`${at}: LaTeX or a backslash`);
    if (q.held) continue;
    if ((q.s || []).some((b) => typeof b !== 'string' && !String(b?.b || '').trim())) problems.push(`${at}: an empty step`);
    if (q.o && !LETTERS.slice(0, q.o.length).includes(q.k || '-')) problems.push(`${at}: the key ${q.k} is not an option`);
    if (!(q.s || []).length) problems.push(`${at}: no solution`);
    if (q.x != null) {
      const wrong = LETTERS.slice(0, (q.o || []).length).split('').filter((l) => l !== q.k);
      if (!q.o || typeof q.x !== 'object') problems.push(`${at}: x needs options`);
      else if (Object.keys(q.x).some((l) => !wrong.includes(l)) || wrong.some((l) => !String(q.x[l] || '').trim())) problems.push(`${at}: x must explain every wrong option (${wrong.join(', ')})`);
      else if (/\\|\$/.test(Object.values(q.x).join(''))) problems.push(`${at}: LaTeX or a backslash in x`);
    }
  }
  for (const q of f.questions || []) if (!(q.p >= 1 && q.p <= pages)) problems.push(`question ${q.n}: page ${q.p} not in 1..${pages}`);
  return problems;
}

for (const file of files) {
  const f = JSON.parse(fs.readFileSync(file, 'utf8'));
  const paper = db.prepare("SELECT * FROM past_papers WHERE id = ? AND owner_id = 'gce-documents'").get(f.id);
  if (!paper) {
    console.log(`${f.id}: paper not found`);
    process.exitCode = 1;
    continue;
  }
  const problems = check(f, paper);
  if (problems.length) {
    console.log(`${f.id}: not loaded\n  ${problems.join('\n  ')}`);
    process.exitCode = 1;
    continue;
  }
  const t = Date.now();
  const rows = f.questions
    .slice()
    .sort((a, b) => a.n - b.n)
    .map((q, i) => {
      const mcq = Array.isArray(q.o);
      const options = mcq ? q.o.map((o, j) => `${LETTERS[j]}. ${String(o).trim()}`) : [];
      const body = { text: String(q.q || '').trim(), options, parts: q.parts || [], marks: q.m ?? (mcq ? 1 : null), page: q.p, figure: !!q.fig };
      const base = { id: crypto.randomUUID(), n: i + 1, label: String(q.label || q.n), kind: mcq ? 'mcq' : 'structured', body: JSON.stringify(body) };
      if (q.held) return { ...base, key: null, solution: JSON.stringify({ verify: { state: 'held', reason: String(q.held), by: ['klass8'] } }) };
      const steps = q.s.map(stepOf);
      const answer = mcq ? options[LETTERS.indexOf(q.k)] : String(q.a || steps[steps.length - 1].board).trim();
      const guide = (q.g || []).map((g) => ({ point: String(g.point).trim(), marks: Number(g.marks) || 1 }));
      // why each other option is wrong, in the order of the paper
      const others = mcq && q.x ? q.o.map((o, j) => ({ letter: LETTERS[j], option: String(o).trim(), why: String(q.x[LETTERS[j]] || '').trim() })).filter((w) => w.letter !== q.k && w.why) : [];
      const solution = { interpretation: '', concepts: [], steps, answer, ...(others.length ? { others } : {}), mistakes: q.mistakes || [], realLife: '', check: q.check || '', similar: '', ...(guide.length ? { markingGuide: guide } : {}), checked: true, verify: { state: 'agreed', ...(mcq ? { key: q.k } : {}), by: ['klass8'] } };
      return { ...base, key: mcq ? q.k : null, solution: JSON.stringify(solution) };
    });
  const before = db.prepare('SELECT * FROM past_questions WHERE paper_id = ? ORDER BY n').all(paper.id);
  const pages = JSON.parse(paper.doc_pages || '[]').length;
  const held = f.questions.filter((q) => q.held).length;
  const summary = { stage: 'done', questions: rows.length, solved: rows.length - held, verified: rows.length - held, held, pages, by: 'klass8', at: t };
  if (DRY) {
    console.log(`${f.id}: ok (dry), ${rows.length} questions, ${held} held, ${before.length} now in the paper`);
    continue;
  }
  if (before.length) fs.writeFileSync(path.join(BACKUP, `${f.id}-${t}.json`), JSON.stringify({ paper: { id: paper.id, solutions: paper.solutions, version: paper.version }, questions: before }));
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM past_questions WHERE paper_id = ?').run(paper.id);
    const ins = db.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of rows) ins.run(r.id, paper.id, r.n, r.label, r.kind, r.body, r.key, r.solution, t, t);
    db.prepare('UPDATE past_papers SET solutions = ?, version = version + 1, updated_at = ? WHERE id = ?').run(JSON.stringify(summary), t, paper.id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  console.log(`${f.id}: loaded ${rows.length} questions, ${held} held (was ${before.length}), version ${paper.version + 1}`);
}
