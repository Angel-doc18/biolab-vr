// Bulk import of GCE past papers prepared on the owner's PC (2026-12-10).
// Folder: <dir>/<key>/meta.json { subject, year, paper, title? } and page photos p001.jpg, p002.jpg...
// For each paper the app's own steps run, as on the admin console: create it
// (Klass8's, for everyone), add its page photos, find the questions (AI), solve
// every question (AI), then publish. A paper that cannot be fully solved stays a
// draft for checking in the console. Safe to run again: finished papers are skipped.
//   docker exec -d klass8-api node --disable-warning=ExperimentalWarning server/import-past.mjs /data/past-import
import fs from 'node:fs';
import path from 'node:path';
import { D1 } from './d1.js';
import { jobOf, startExtract, startSolve } from '../src/lib/past.js';
import { subjectTitle } from '../src/lib/subjects.js';

const DIR = process.argv[2] || '/data/past-import';
const DATA = process.env.DATA_DIR || '/data';
const DB = new D1(path.join(DATA, 'klass8.db'));
const env = { ...process.env, DATA_DIR: DATA, DB };
const LOG = path.join(DIR, 'import.log');
const log = (s) => fs.appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`);
const now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () => crypto.randomUUID();
const RIGHTS = JSON.stringify({ by: 'Klass8 import', id: 'import', at: now(), statement: 'Klass8 bought these GCE past papers and has the owner\'s permission to publish them in the app.' });

const paperRow = (id) => DB.prepare('SELECT * FROM past_papers WHERE id = ?').bind(id).first();

async function waitJob(id) {
  for (;;) {
    await sleep(4000);
    const p = await paperRow(id);
    const j = jobOf(p);
    if (!j || !j.running) return j;
  }
}

async function counts(id) {
  return DB.prepare(
    `SELECT COUNT(*) AS q, SUM(CASE WHEN solution IS NOT NULL THEN 1 ELSE 0 END) AS solved,
            SUM(CASE WHEN kind = 'mcq' AND (answer_key IS NULL OR answer_key = '') THEN 1 ELSE 0 END) AS nokey
       FROM past_questions WHERE paper_id = ?`
  ).bind(id).first();
}

async function one(key) {
  const dir = path.join(DIR, key);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const { subject, year, paper } = meta;
  let p = await DB.prepare("SELECT * FROM past_papers WHERE owner_kind = 'klass8' AND kind != 'test' AND subject = ? AND year = ? AND paper = ? AND COALESCE(session, '') = ''").bind(subject, year, paper).first();
  if (p?.status === 'published') return log(`skip ${key} (published)`);
  const t = now();
  if (!p) {
    const id = uuid();
    const title = meta.title || `${subjectTitle(subject)} Paper ${paper}, ${year}`;
    await DB.prepare(
      `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at)
       VALUES (?, ?, 'O', ?, ?, NULL, ?, NULL, 'klass8', 'import', NULL, NULL, 'draft', NULL, 1, ?, ?)`
    ).bind(id, subject, year, paper, title, t, t).run();
    const pages = fs.readdirSync(dir).filter((f) => /^p\d+\.jpg$/.test(f)).sort();
    for (const [i, f] of pages.entries()) {
      const data = fs.readFileSync(path.join(dir, f)).toString('base64');
      await DB.prepare('INSERT INTO past_pages (paper_id, n, mime, data, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, i + 1, 'image/jpeg', data, t).run();
    }
    p = await paperRow(id);
    log(`created ${key} ${pages.length} pages`);
  }
  let c = await counts(p.id);
  if (!c.q) {
    startExtract(env, p);
    const j = await waitJob(p.id);
    c = await counts(p.id);
    log(`read ${key}: ${c.q} questions${j?.error ? ` (${j.error})` : ''}`);
    if (!c.q) return;
  }
  for (let tries = 0; tries < 3 && (c.solved < c.q || c.nokey); tries++) {
    startSolve(env, await paperRow(p.id));
    await waitJob(p.id);
    c = await counts(p.id);
  }
  if (c.solved < c.q || c.nokey) return log(`draft ${key}: ${c.solved}/${c.q} solved, ${c.nokey} MCQ without a key (check in the console)`);
  await DB.prepare("UPDATE past_papers SET status = 'published', rights = ?, version = version + 1, updated_at = ? WHERE id = ?").bind(RIGHTS, now(), p.id).run();
  log(`PUBLISHED ${key}: ${c.q} questions`);
}

const keys = fs.readdirSync(DIR).filter((k) => fs.existsSync(path.join(DIR, k, 'meta.json'))).sort();
log(`start: ${keys.length} papers`);
// two papers at a time, so the AI keys are not flooded
let next = 0;
await Promise.all([0, 1].map(async () => {
  while (next < keys.length) {
    const k = keys[next++];
    try { await one(k); } catch (e) { log(`ERROR ${k}: ${e?.message}`); }
  }
}));
log('done');
