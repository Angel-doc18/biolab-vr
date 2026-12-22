// Adds NEW GCE document papers without touching the ones already published (their
// answers stay). Each entry of <manifest> is a paper whose pages are already in
// <dir>/<id>/<n>.<ext> with the klass8.com watermark drawn in. Papers whose id
// already exists are skipped. The entries are also added to <dir>/manifest.json,
// so the full list stays complete. A copy of the database is made first.
//   docker exec klass8-api node --disable-warning=ExperimentalWarning server/add-docs.mjs /data/past-docs /data/past-docs/manifest-new.json [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { D1 } from './d1.js';
import { isSubjectId, subjectTitle } from '../src/lib/subjects.js';

const DIR = process.argv[2] || '/data/past-docs';
const NEW = process.argv[3];
const DRY = process.argv.includes('--dry');
const DATA = process.env.DATA_DIR || '/data';
if (!NEW) {
  console.error('usage: add-docs.mjs <dir> <new manifest> [--dry]');
  process.exit(1);
}
const db = new D1(path.join(DATA, 'klass8.db')).sqlite;
const now = Date.now();
const RIGHTS = JSON.stringify({ by: 'Klass8', id: 'gce-documents', at: now, statement: 'Klass8 bought these past papers; the owner decided to publish them in the app, to read only.' });

const entries = JSON.parse(fs.readFileSync(NEW, 'utf8'));
const problems = [];
for (const m of entries) {
  if (!/^[a-z0-9-]{8,64}$/.test(m.id)) problems.push(`${m.id}: bad id`);
  if (!isSubjectId(m.subject)) problems.push(`${m.id}: bad subject ${m.subject}`);
  if (!['O', 'A'].includes(m.level)) problems.push(`${m.id}: bad level`);
  if (!(m.paper >= 1 && m.paper <= 3) || !(m.year >= 1990 && m.year <= 2030)) problems.push(`${m.id}: bad paper or year`);
  if (!Array.isArray(m.sizes) || m.sizes.length !== m.pages || !m.pages) problems.push(`${m.id}: page sizes`);
  if (m.ext && !['png', 'jpg'].includes(m.ext)) problems.push(`${m.id}: bad ext`);
  if (m.note != null && (typeof m.note !== 'string' || m.note.length > 60)) problems.push(`${m.id}: bad note`);
  for (let n = 1; n <= m.pages; n++) if (!fs.existsSync(path.join(DIR, m.id, `${n}.${m.ext || 'png'}`))) problems.push(`${m.id}: page ${n} missing`);
}
if (new Set(entries.map((m) => m.id)).size !== entries.length) problems.push('repeated ids');
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const has = db.prepare('SELECT 1 FROM past_papers WHERE id = ?');
const fresh = entries.filter((m) => !has.get(m.id));
for (const m of entries) if (!fresh.includes(m)) console.log(`skip ${m.id} (already in the app)`);
console.log(`add ${fresh.length} papers (${fresh.reduce((a, m) => a + m.pages, 0)} pages)${DRY ? ' (dry)' : ''}`);
if (DRY || !fresh.length) process.exit(0);

const backup = path.join(DATA, 'backups', `klass8-before-add-docs-${new Date(now).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.db`);
db.exec(`VACUUM INTO '${backup}'`);
console.log('database copy', backup);

const title = (m) => {
  const name = subjectTitle(m.subject).replace(/^GCE /, '');
  return m.session ? `${name} Paper ${m.paper}, ${m.session} ${m.year}` : `GCE ${name} Paper ${m.paper}, ${m.year}`;
};
const insert = db.prepare(
  `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at, kind, doc_pages, doc_note)
   VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'klass8', 'gce-documents', NULL, ?, 'published', NULL, 1, ?, ?, 'past', ?, ?)`
);
db.exec('BEGIN');
try {
  for (const m of fresh) insert.run(m.id, m.subject, m.level, m.year, m.paper, m.session || null, title(m), RIGHTS, now, now, JSON.stringify(m.sizes), m.note ?? null);
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  throw e;
}
const listFile = path.join(DIR, 'manifest.json');
const list = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const known = new Set(list.map((m) => m.id));
fs.writeFileSync(listFile, JSON.stringify([...list, ...fresh.filter((m) => !known.has(m.id))], null, 1));
for (const m of fresh) console.log('added', m.id, title(m));
