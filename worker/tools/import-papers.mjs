// Bulk import of GCE past papers that Klass8 HAS THE RIGHT TO PUBLISH (the
// CTO supplies the files). Runs inside the API container, against the live
// server, with the operator token from the environment (never printed):
//
//   node /tmp/import-papers.mjs /tmp/papers
//
// The folder holds one folder per subject (the app's subject id: biology,
// chemistry, physics, a-chemistry, ...). In it, one entry per paper, named
// with its year and paper number, and optionally its session:
//   biology/2015 paper 1.pdf          a PDF or Word file
//   biology/2015 paper 2 June/        a folder of page photos (01.jpg, 02.jpg, ... in order)
// Each paper is created, its file or pages sent, its questions read word for
// word and every question solved. Papers are left as DRAFTS: the CTO checks
// them on the admin console (GCE past papers) and publishes each one,
// confirming Klass8 may publish it. Papers already there (same subject, year,
// paper) are skipped. Safe to run again: it carries on where it stopped.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const ROOT = process.argv[2];
const BASE = `http://127.0.0.1:${process.env.PORT || 8787}`;
const OP = process.env.ADMIN_TOKEN;
if (!ROOT || !OP) throw new Error('usage: node import-papers.mjs <folder>  (inside the API container)');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.txt': 'text/plain', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// The operator token is limited to a few requests a minute: calls are spaced.
let last = 0;
async function call(method, path, body) {
  const wait = 7000 - (Date.now() - last);
  if (wait > 0) await sleep(wait);
  last = Date.now();
  const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-admin-token': OP }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${j.error || ''}`);
  return j;
}
async function waitJob(id) {
  for (;;) {
    await sleep(20000);
    const { paper } = await call('GET', `/v1/admin/past/${id}`);
    if (!paper.job?.running) return paper;
    process.stdout.write(`    ${paper.job.kind} ${paper.job.done}/${paper.job.total}\n`);
  }
}

function entries() {
  const out = [];
  for (const subject of readdirSync(ROOT)) {
    const dir = join(ROOT, subject);
    if (!statSync(dir).isDirectory()) continue;
    for (const name of readdirSync(dir)) {
      const m = /(\d{4}).*?paper\s*([123])/i.exec(name) || /(\d{4}).*?\bp\s*([123])\b/i.exec(name);
      if (!m) {
        console.log(`skip ${subject}/${name}: no "<year> paper <n>" in the name`);
        continue;
      }
      const session = /\b(june|november|nov|special)\b/i.exec(name)?.[1];
      out.push({ subject, year: Number(m[1]), paper: Number(m[2]), session: session ? session[0].toUpperCase() + session.slice(1).toLowerCase() : 'June', path: join(dir, name) });
    }
  }
  return out.sort((a, b) => a.subject.localeCompare(b.subject) || a.year - b.year || a.paper - b.paper);
}

const files = (path) =>
  statSync(path).isDirectory()
    ? readdirSync(path)
        .filter((f) => MIME[extname(f).toLowerCase()])
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .map((f) => join(path, f))
    : [path];

const existing = (await call('GET', '/v1/admin/past')).papers;
const list = entries();
console.log(`${list.length} papers found in ${ROOT}`);
for (const e of list) {
  const label = `${e.subject} ${e.year} paper ${e.paper}`;
  let p = existing.find((x) => x.subject === e.subject && x.year === e.year && x.paper === e.paper);
  try {
    if (p?.status === 'published') {
      console.log(`= ${label}: already published`);
      continue;
    }
    if (!p) {
      p = (await call('POST', '/v1/admin/past', { subject: e.subject, year: e.year, paper: e.paper, session: e.session })).paper;
      console.log(`+ ${label}: created`);
    }
    let full = (await call('GET', `/v1/admin/past/${p.id}`)).paper;
    if (!full.pages.length && !full.sources.length) {
      for (const f of files(e.path)) {
        const mime = MIME[extname(f).toLowerCase()];
        await call('POST', `/v1/admin/past/${p.id}/files`, { name: f.split(/[\\/]/).pop(), mime, base64: readFileSync(f).toString('base64') });
      }
      console.log(`  ${label}: files sent`);
    }
    full = (await call('GET', `/v1/admin/past/${p.id}`)).paper;
    if (!full.counts.questions) {
      await call('POST', `/v1/admin/past/${p.id}/extract`, {});
      full = await waitJob(p.id);
      console.log(`  ${label}: ${full.counts.questions} questions read${full.job?.error ? ` (${full.job.error})` : ''}`);
    }
    if (full.counts.questions && full.counts.solved < full.counts.questions) {
      await call('POST', `/v1/admin/past/${p.id}/solve`, {});
      full = await waitJob(p.id);
    }
    console.log(`  ${label}: ${full.counts.solved}/${full.counts.questions} solved${full.counts.mcqWithoutKey ? `, ${full.counts.mcqWithoutKey} letters to set` : ''}: check and publish it on the admin console`);
  } catch (err) {
    console.log(`! ${label}: ${err.message}`);
  }
}
console.log('done');
