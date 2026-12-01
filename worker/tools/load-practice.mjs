// Loads the practice papers built by tools/build-practice.cjs into the
// database, inside the API container:
//   node /tmp/load-practice.mjs /tmp/practice-papers.json [/data/klass8.db]
// Replaces the Klass8 practice papers only (kind 'practice'); GCE past papers
// are not touched. Published at once, for students with full access.
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const file = process.argv[2];
const dbPath = process.argv[3] || '/data/klass8.db';
const { year, papers } = JSON.parse(readFileSync(file, 'utf8'));
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA busy_timeout = 10000');
const t = Date.now();
db.exec('BEGIN');
try {
  const old = db.prepare("SELECT id FROM past_papers WHERE kind = 'practice'").all();
  const delQ = db.prepare('DELETE FROM past_questions WHERE paper_id = ?');
  const delP = db.prepare('DELETE FROM past_papers WHERE id = ?');
  for (const p of old) {
    delQ.run(p.id);
    delP.run(p.id);
  }
  const addP = db.prepare(
    `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at, kind)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 'klass8', 'klass8', NULL, ?, 'published', NULL, ?, ?, ?, 'practice')`
  );
  const addQ = db.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const rights = JSON.stringify({ by: 'Klass8', at: t, statement: 'Written by Klass8 (its own questions).' });
  let questions = 0;
  for (const p of papers) {
    addP.run(p.id, p.subject, p.level, year, p.paper, p.title, p.minutes, rights, t % 100000, t, t);
    for (const q of p.questions) {
      addQ.run(`${p.id}-q${q.n}`, p.id, q.n, q.label, q.kind, JSON.stringify(q.body), q.key, JSON.stringify(q.solution), t, t);
      questions += 1;
    }
  }
  db.exec('COMMIT');
  console.log(`replaced ${old.length} practice papers with ${papers.length} (${questions} questions)`);
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
