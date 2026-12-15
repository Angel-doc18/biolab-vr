// Klass8's GCE past papers as their printed pages (owner's decision, 2026-12-15).
// Every earlier Klass8 GCE paper (owner 'klass8', kind 'past': the question crops
// and any draft) is removed, and the papers in <dir>/manifest.json are published:
// each page is the image <dir>/<id>/<n>.png (or .jpg, m.ext) with the klass8.com watermark already
// drawn in. Klass8 practice papers and teachers' papers are not touched. A copy
// of the database is made first; the swap is one transaction.
//   docker exec klass8-api node --disable-warning=ExperimentalWarning server/import-docs.mjs /data/past-docs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { D1 } from './d1.js';
import { isSubjectId, subjectTitle } from '../src/lib/subjects.js';

const DIR = process.argv[2] || '/data/past-docs';
const DRY = process.argv.includes('--dry');
const DATA = process.env.DATA_DIR || '/data';
const DB = new D1(path.join(DATA, 'klass8.db'));
const db = DB.sqlite;
const now = Date.now();
const RIGHTS = JSON.stringify({ by: 'Klass8', id: 'gce-documents', at: now, statement: 'Klass8 bought these past paper compilations; the owner decided to publish them in the app, to read only.' });

const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const problems = [];
for (const m of manifest) {
  if (!/^[a-z0-9-]{8,64}$/.test(m.id)) problems.push(`${m.id}: bad id`);
  if (!isSubjectId(m.subject)) problems.push(`${m.id}: bad subject ${m.subject}`);
  if (!(m.paper >= 1 && m.paper <= 3) || !(m.year >= 1990 && m.year <= 2030)) problems.push(`${m.id}: bad paper or year`);
  if (!Array.isArray(m.sizes) || m.sizes.length !== m.pages || !m.pages) problems.push(`${m.id}: page sizes`);
  if (m.ext && !['png', 'jpg'].includes(m.ext)) problems.push(`${m.id}: bad ext`);
  if (m.note != null && (typeof m.note !== 'string' || m.note.length > 60)) problems.push(`${m.id}: bad note`);
  for (let n = 1; n <= m.pages; n++) if (!fs.existsSync(path.join(DIR, m.id, `${n}.${m.ext || 'png'}`))) problems.push(`${m.id}: page ${n} missing`);
}
if (new Set(manifest.map((m) => m.id)).size !== manifest.length) problems.push('repeated ids');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const old = db.prepare("SELECT id FROM past_papers WHERE owner_kind = 'klass8' AND kind = 'past'").all().map((r) => r.id);
const pages = manifest.reduce((a, m) => a + m.pages, 0);
console.log(`remove ${old.length} Klass8 GCE papers; publish ${manifest.length} papers (${pages} pages)`);
if (DRY) process.exit(0);

const backup = path.join(DATA, 'backups', `klass8-before-gce-documents-${new Date(now).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.db`);
db.exec(`VACUUM INTO '${backup}'`);
console.log('database copy', backup);

const title = (m) => {
  const name = subjectTitle(m.subject).replace(/^GCE /, '');
  const span = String(m.note || '').match(/from (\d{4}) to (\d{4})/);
  if (span) return `GCE ${name} Paper ${m.paper}, questions from ${span[1]} to ${span[2]}`;
  return m.session ? `${name} Paper ${m.paper}, ${m.session} ${m.year}` : `GCE ${name} Paper ${m.paper}, ${m.year}`;
};
const insert = db.prepare(
  `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at, kind, doc_pages, doc_note)
   VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'klass8', 'gce-documents', NULL, ?, 'published', NULL, 1, ?, ?, 'past', ?, ?)`
);
db.exec('BEGIN');
try {
  for (const id of old) {
    for (const t of ['past_questions', 'past_pages', 'past_sources']) db.prepare(`DELETE FROM ${t} WHERE paper_id = ?`).run(id);
    db.prepare('DELETE FROM past_papers WHERE id = ?').run(id);
  }
  for (const m of manifest) insert.run(m.id, m.subject, m.level, m.year, m.paper, m.session || null, title(m), RIGHTS, now, now, JSON.stringify(m.sizes), m.note ?? null);
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
const left = db.prepare("SELECT kind, status, COUNT(*) AS n FROM past_papers WHERE owner_kind = 'klass8' GROUP BY kind, status").all();
console.log('done', JSON.stringify(left));
