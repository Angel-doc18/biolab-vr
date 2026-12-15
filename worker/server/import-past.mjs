// GCE past papers from the owner's compilations (2026-12-10).
// Folder: <dir>/<key>/meta.json { subject, year, paper } and page photos p001.jpg, p002.jpg...
//
// Default (pages): each paper is published at once exactly as printed, one page
// photo per item, no AI and nothing retyped. Fast; safe to run again.
//
// --night: two workers go through the published page papers. For each one the AI
// reads the questions (on a hidden copy), solves every one, the result is checked
// (every page read, every question solved, every multiple-choice key given) and only
// then replaces the page photos in the live paper. Stops at 06:00 (WAT), so the
// day's AI quota stays for students. Runs every night from cron until all are done.
//   docker exec -d klass8-api node --disable-warning=ExperimentalWarning server/import-past.mjs /data/past-import [--night]
import fs from 'node:fs';
import path from 'node:path';
import { D1 } from './d1.js';
import { jobOf, startExtract, startSolve } from '../src/lib/past.js';
import { subjectTitle } from '../src/lib/subjects.js';

const DIR = process.argv[2] || '/data/past-import';
const NIGHT = process.argv.includes('--night');
const DATA = process.env.DATA_DIR || '/data';
const DB = new D1(path.join(DATA, 'klass8.db'));
const env = { ...process.env, DATA_DIR: DATA, DB };
const LOG = path.join(DIR, NIGHT ? 'night.log' : 'import.log');
const log = (s) => fs.appendFileSync(LOG, `${new Date().toISOString()} ${s}\n`);
const now = () => Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () => crypto.randomUUID();
const RIGHTS = JSON.stringify({ by: 'Klass8 import', id: 'import', at: now(), statement: 'Klass8 bought these GCE past papers and has the owner\'s permission to publish them in the app.' });
const row = (id) => DB.prepare('SELECT * FROM past_papers WHERE id = ?').bind(id).first();

async function removePaper(id) {
  await DB.prepare('DELETE FROM past_questions WHERE paper_id = ?').bind(id).run();
  await DB.prepare('DELETE FROM past_pages WHERE paper_id = ?').bind(id).run();
  await DB.prepare('DELETE FROM past_papers WHERE id = ?').bind(id).run();
}

async function addPaper(dir, meta, owner, status, files = /^p\d+\.jpg$/) {
  const { subject, year, paper } = meta;
  const id = uuid();
  const t = now();
  const title = `${subjectTitle(subject)} Paper ${paper}, ${year}`;
  await DB.prepare(
    `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at)
     VALUES (?, ?, 'O', ?, ?, NULL, ?, NULL, 'klass8', ?, NULL, ?, ?, NULL, 1, ?, ?)`
  ).bind(id, subject, year, paper, title, owner, status === 'published' ? RIGHTS : null, status, t, t).run();
  const pages = fs.readdirSync(dir).filter((f) => files.test(f)).sort();
  for (const [i, f] of pages.entries()) {
    const data = fs.readFileSync(path.join(dir, f)).toString('base64');
    await DB.prepare('INSERT INTO past_pages (paper_id, n, mime, data, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, i + 1, 'image/jpeg', data, t).run();
  }
  return { id, pages: pages.length };
}

// ---- now: the papers exactly as printed ----
async function pagesOne(key) {
  const dir = path.join(DIR, key);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const { subject, year, paper } = meta;
  const old = await DB.prepare("SELECT * FROM past_papers WHERE owner_kind = 'klass8' AND kind != 'test' AND (owner_id = 'import' OR status = 'published') AND subject = ? AND year = ? AND paper = ? AND COALESCE(session, '') = ''").bind(subject, year, paper).first();
  if (old && old.owner_id !== 'import') return log(`skip ${key} (Klass8 already has this paper)`);
  if (old) {
    const pageItems = await DB.prepare("SELECT COUNT(*) AS n FROM past_questions WHERE paper_id = ? AND json_extract(body, '$.source') = 'page'").bind(old.id).first();
    if (old.status === 'published' && pageItems.n) return log(`skip ${key} (published)`);
    await removePaper(old.id); // an earlier AI read (drafts, the incomplete one): start again from the pages
  }
  const { id, pages } = await addPaper(dir, meta, 'import', 'published');
  const t = now();
  for (let n = 1; n <= pages; n++) {
    const body = { text: '', parts: [], options: [], marks: null, page: n, figure: true, source: 'page' };
    await DB.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)')
      .bind(uuid(), id, n, `Page ${n}`, 'structured', JSON.stringify(body), t).run();
  }
  log(`PUBLISHED ${key}: ${pages} pages`);
}

// ---- night: read, solve, check, then publish the full paper ----
const counts = (id) =>
  DB.prepare(
    `SELECT COUNT(*) AS q, SUM(CASE WHEN solution IS NOT NULL THEN 1 ELSE 0 END) AS solved,
            SUM(CASE WHEN kind = 'mcq' AND (answer_key IS NULL OR answer_key = '') THEN 1 ELSE 0 END) AS nokey
       FROM past_questions WHERE paper_id = ?`
  ).bind(id).first();
async function waitJob(id) {
  for (;;) {
    await sleep(4000);
    const j = jobOf(await row(id));
    if (!j || !j.running) return j;
  }
}
const nightOver = () => {
  const h = new Date().getUTCHours(); // 21:00 to 05:00 UTC = 22:00 to 06:00 in Cameroon
  return h >= 5 && h < 21;
};

async function nightOne(live) {
  const key = `${live.subject}-${live.year}-p${live.paper}`;
  const dir = path.join(DIR, key);
  if (!fs.existsSync(path.join(dir, 'meta.json'))) return log(`no pages for ${key}`);
  for (const t of (await DB.prepare("SELECT id FROM past_papers WHERE owner_id = 'import-night' AND subject = ? AND year = ? AND paper = ?").bind(live.subject, live.year, live.paper).all()).results) await removePaper(t.id);
  const { id } = await addPaper(dir, { subject: live.subject, year: live.year, paper: live.paper }, 'import-night', 'draft');
  try {
    startExtract(env, await row(id));
    const j = await waitJob(id);
    let c = await counts(id);
    if (!c.q || j?.error) return log(`not yet ${key}: ${j?.error || 'no question read'}`);
    for (let tries = 0; tries < 3 && (c.solved < c.q || c.nokey) && !nightOver(); tries++) {
      startSolve(env, await row(id));
      await waitJob(id);
      c = await counts(id);
    }
    if (c.solved < c.q || c.nokey) return log(`not yet ${key}: ${c.solved}/${c.q} solved, ${c.nokey} without a key`);
    // checked: every page read, every question solved: it replaces the page photos
    await DB.prepare('DELETE FROM past_questions WHERE paper_id = ?').bind(live.id).run();
    await DB.prepare('UPDATE past_questions SET paper_id = ? WHERE paper_id = ?').bind(live.id, id).run();
    await DB.prepare('UPDATE past_papers SET version = version + 1, updated_at = ? WHERE id = ?').bind(now(), live.id).run();
    log(`FULL ${key}: ${c.q} questions solved and published`);
  } finally {
    await removePaper(id);
  }
}

// ---- read (default since 2026-12-10 evening): every question, checked complete, then published ----
// Paper 1: exactly the questions 1 to 50. Paper 2 and 3: every question 1, 2, 3 ... with none missing.
// Anything short stays a hidden draft and is read again on the next run.
async function readOne(key) {
  const dir = path.join(DIR, key);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const { subject, year, paper } = meta;
  const old = await DB.prepare("SELECT * FROM past_papers WHERE owner_id = 'import' AND subject = ? AND year = ? AND paper = ?").bind(subject, year, paper).first();
  if (old?.status === 'published') {
    const pageItems = await DB.prepare("SELECT COUNT(*) AS n FROM past_questions WHERE paper_id = ? AND json_extract(body, '$.source') = 'page'").bind(old.id).first();
    if (!pageItems.n) return log(`skip ${key} (complete, published)`);
  }
  if (old) await removePaper(old.id);
  const { id } = await addPaper(dir, meta, 'import', 'draft');
  startExtract(env, await row(id));
  const j = await waitJob(id);
  const { results } = await DB.prepare('SELECT label, kind FROM past_questions WHERE paper_id = ?').bind(id).all();
  const nums = [...new Set(results.map((r) => parseInt(r.label, 10)).filter((n) => n > 0))];
  const max = Math.max(0, ...nums);
  const missing = [];
  for (let n = 1; n <= max; n++) if (!nums.includes(n)) missing.push(n);
  const mcq = results.filter((r) => r.kind === 'mcq').length;
  const short = paper === 1 && mcq > results.length / 2 && max !== 50 ? `Paper 1 has ${max} of 50` : '';
  if (!nums.length || j?.error || missing.length || short) {
    return log(`hidden ${key}: ${nums.length} questions${j?.error ? `; ${j.error}` : ''}${missing.length ? `; missing ${missing.slice(0, 12).join(' ')}` : ''}${short ? `; ${short}` : ''}`);
  }
  await DB.prepare("UPDATE past_papers SET status = 'published', rights = ?, version = version + 1, updated_at = ? WHERE id = ?").bind(RIGHTS, now(), id).run();
  log(`PUBLISHED ${key}: questions 1 to ${max}`);
}


// ---- crops (2026-12-10 night): each question cut from the printed page, exactly as printed ----
// <key>/c001.jpg... and <key>/items.tsv (n, label). Published at once; the owner checks them later.
async function cropsOne(key) {
  const dir = path.join(DIR, key);
  if (!fs.existsSync(path.join(dir, 'items.tsv'))) return log(`no crops for ${key}`);
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const labels = new Map(fs.readFileSync(path.join(dir, 'items.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => l.split(/\t/)).map(([n, lab]) => [Number(n), lab]));
  const old = await DB.prepare("SELECT id FROM past_papers WHERE owner_id = 'import' AND subject = ? AND year = ? AND paper = ?").bind(meta.subject, meta.year, meta.paper).all();
  for (const o of old.results) await removePaper(o.id);
  const { id, pages } = await addPaper(dir, meta, 'import', 'published', /^c\d+\.jpg$/);
  const t = now();
  for (let n = 1; n <= pages; n++) {
    const body = { text: '', parts: [], options: [], marks: null, page: n, figure: true, source: 'crop' };
    await DB.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)')
      .bind(uuid(), id, n, labels.get(n) || `Item ${n}`, 'structured', JSON.stringify(body), t).run();
  }
  log(`PUBLISHED ${key}: ${pages} items`);
}

if (process.argv.includes('--crops')) {
  const keys = fs.readdirSync(DIR).filter((k) => fs.existsSync(path.join(DIR, k, 'items.tsv'))).sort();
  log(`start: ${keys.length} papers as question crops`);
  for (const k of keys) {
    try { await cropsOne(k); } catch (e) { log(`ERROR ${k}: ${e?.message}`); }
  }
  log('done');
  process.exit(0);
}

if (NIGHT) {
  // two workers solve the published papers' questions; solutions are added, the questions stay as read
  const { results } = await DB.prepare(
    `SELECT p.* FROM past_papers p WHERE p.owner_id = 'import' AND p.status = 'published'
       AND EXISTS (SELECT 1 FROM past_questions q WHERE q.paper_id = p.id AND q.solution IS NULL)
     ORDER BY p.subject, p.year DESC, p.paper`
  ).all();
  log(`night: ${results.length} papers to solve`);
  let next = 0;
  await Promise.all([0, 1].map(async () => {
    while (next < results.length && !nightOver()) {
      const p = results[next++];
      try {
        for (let tries = 0; tries < 3 && !nightOver(); tries++) {
          startSolve(env, p);
          await waitJob(p.id);
          const c = await counts(p.id);
          if (c.solved >= c.q && !c.nokey) break;
        }
        const c = await counts(p.id);
        await DB.prepare('UPDATE past_papers SET version = version + 1, updated_at = ? WHERE id = ?').bind(now(), p.id).run();
        log(`solved ${p.title}: ${c.solved}/${c.q}`);
      } catch (e) {
        log(`ERROR ${p.title}: ${e?.message}`);
      }
    }
  }));
  log('night done');
} else if (process.argv.includes('--read')) {
  const keys = fs.readdirSync(DIR).filter((k) => fs.existsSync(path.join(DIR, k, 'meta.json'))).sort();
  log(`start: reading ${keys.length} papers`);
  for (const k of keys) {
    try { await readOne(k); } catch (e) { log(`ERROR ${k}: ${e?.message}`); }
  }
  log('done');
} else {
  const keys = fs.readdirSync(DIR).filter((k) => fs.existsSync(path.join(DIR, k, 'meta.json'))).sort();
  log(`start: ${keys.length} papers as printed`);
  for (const k of keys) {
    try { await pagesOne(k); } catch (e) { log(`ERROR ${k}: ${e?.message}`); }
  }
  log('done');
}
process.exit(0);
