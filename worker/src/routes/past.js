// GCE past papers.
// Adding a paper (the same steps for Klass8 on the admin console, where it is
// for everyone, and for a teacher, where it is for the classes they choose):
//   create it (subject, year, paper 1/2/3) -> send its pages (photos) or its
//   PDF/Word file -> Find the questions (AI) -> check and correct them ->
//   Solve all (AI, once: each question solved step by step and checked) ->
//   Publish (Klass8 confirms it has the right to publish the paper).
// Using a paper: the list of papers a person can see, and the whole paper as
// one pack the phone keeps for offline use. Klass8's GCE papers are kept as
// their printed pages (images on the server, the klass8.com watermark already
// in them) and are read in the app only: each page comes through a signed link
// that lasts a few hours, never as a file to save.
import { createReadStream, existsSync, rmSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { HttpError, created, now, ok, readJson } from '../lib/http.js';
import { requireAccess, requireUser } from '../lib/auth.js';
import { requireAdmin } from '../lib/adminAuth.js';
import { uuid } from '../lib/crypto.js';
import { int, oneOf, str } from '../lib/validate.js';
import { isSubjectId, subjectTitle } from '../lib/subjects.js';
import { readDocument } from '../lib/docs.js';
import { notify } from '../lib/notify.js';
import { securityEvent } from '../lib/monitor.js';
import { PAST_DOCS, buildPack, docPages, isRunning, jobOf, levelOf, paperOut, questionOut, startExtract, startSolve, visiblePapers } from '../lib/past.js';
import { PAPER_PRICE, unlockPaper } from './billing.js';
import { publicAdmin } from '../lib/adminAuth.js';
import { signJwt, verifyJwt } from '../lib/crypto.js';
import { zipSync, strToU8 } from 'fflate';

const MAX_PAGES = 40;
const MAX_PAGE_B64 = 2_000_000; // about 1.5 MB of photo
const MAX_SOURCES = 5;
const MAX_DOC_B64 = 8_000_000;
const TEACHER_PAPERS_A_DAY = 5;

// ---------- who is editing ----------
const asAdmin = async (request, env) => {
  const a = await requireAdmin(request, env);
  return { kind: 'klass8', id: a.id || 'operator', name: a.name || 'Klass8' };
};
const asTeacher = async (request, env) => {
  const u = await requireUser(request, env, ['teacher']);
  return { kind: 'teacher', id: u.id, name: u.name, user: u };
};

async function ownPaper(env, who, id) {
  const p = await env.DB.prepare('SELECT * FROM past_papers WHERE id = ?').bind(id).first();
  if (!p || p.owner_kind !== who.kind || (who.kind === 'teacher' && p.owner_id !== who.id)) throw new HttpError(404, 'Paper not found.', 'not_found');
  return p;
}
const busy = (p) => {
  if (isRunning(p.id)) throw new HttpError(409, 'Klass8 is still working on this paper. Wait for it to finish.', 'busy');
};
const parse = (s, f) => {
  try {
    return s ? JSON.parse(s) : f;
  } catch {
    return f;
  }
};
const titleFor = (subject, year, paper, session) => `${subjectTitle(subject)} Paper ${paper}, ${session ? `${session} ` : ''}${year}`;
// A published paper that changes gets a new version: phones fetch it again.
const touch = (env, p) => env.DB.prepare(`UPDATE past_papers SET updated_at = ?${p.status === 'published' ? ', version = version + 1' : ''} WHERE id = ?`).bind(now(), p.id).run();

async function fullPaper(env, p, { solutions = false } = {}) {
  const { results: qs } = await env.DB.prepare('SELECT * FROM past_questions WHERE paper_id = ? ORDER BY n').bind(p.id).all();
  const { results: pages } = await env.DB.prepare('SELECT n FROM past_pages WHERE paper_id = ? ORDER BY n').bind(p.id).all();
  const { results: sources } = await env.DB.prepare('SELECT id, name, LENGTH(text) AS chars FROM past_sources WHERE paper_id = ? ORDER BY created_at').bind(p.id).all();
  const questions = qs.map((q) => questionOut(q, { solution: solutions }));
  return {
    ...paperOut(p, { classIds: parse(p.class_ids, []), rights: parse(p.rights), job: jobOf(p) }),
    questions,
    pages: pages.map((x) => x.n),
    sources,
    counts: { questions: questions.length, solved: questions.filter((q) => q.solved).length, mcqWithoutKey: questions.filter((q) => q.kind === 'mcq' && !q.key).length, doubts: questions.reduce((a, q) => a + (q.doubts?.length || 0), 0) },
  };
}

// ---------- the editing steps (shared) ----------
const EDIT = {
  // GET .../past : the papers this person added
  async list(request, env, who) {
    const tests = new URL(request.url).searchParams.get('kind') === 'test';
    const { results } = await env.DB.prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM past_questions q WHERE q.paper_id = p.id) AS questions,
         (SELECT COUNT(*) FROM past_questions q WHERE q.paper_id = p.id AND q.solution IS NOT NULL) AS solved
       FROM past_papers p WHERE p.owner_kind = ?${who.kind === 'teacher' ? ' AND p.owner_id = ?' : ''} AND p.kind ${tests ? "= 'test'" : "!= 'test'"} ORDER BY p.updated_at DESC LIMIT 300`
    )
      .bind(who.kind, ...(who.kind === 'teacher' ? [who.id] : []))
      .all();
    return ok({ papers: results.map((p) => paperOut(p, { questions: p.questions, solved: p.solved, job: jobOf(p) })) });
  },

  // POST .../past { subject, year, paper, session?, minutes?, title? }
  async create(request, env, who) {
    const b = await readJson(request);
    const subject = str(b.subject, 'Subject', { max: 32 });
    if (!isSubjectId(subject)) throw new HttpError(400, 'Choose a subject.', 'invalid_input');
    if (b.kind === 'test' && who.kind === 'teacher') {
      const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM past_papers WHERE owner_kind = 'teacher' AND owner_id = ? AND kind = 'test' AND created_at > ?").bind(who.id, now() - 86_400_000).first();
      if (r.n >= TEACHER_TESTS_A_DAY) throw new HttpError(429, `You can start ${TEACHER_TESTS_A_DAY} test papers a day. Try again tomorrow.`, 'limit');
      const header = cleanHeader({ school: who.user?.school_name || '', subjectName: subjectTitle(subject).replace(/^GCE (Ordinary|Advanced) Level /, ''), ...(b.header || {}) });
      const id = uuid();
      const t = now();
      await env.DB.prepare(
        `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at, kind, header)
         VALUES (?, ?, ?, ?, 0, NULL, ?, ?, 'teacher', ?, NULL, NULL, 'draft', NULL, 1, ?, ?, 'test', ?)`
      )
        .bind(id, subject, levelOf(subject), new Date().getUTCFullYear(), testTitle(header), header.minutes || null, who.id, t, t, JSON.stringify(header))
        .run();
      return created({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
    }
    const year = int(b.year, 'Year', { min: 1990, max: new Date().getUTCFullYear() + 1 });
    const paper = int(b.paper, 'Paper', { min: 1, max: 3 });
    const session = str(b.session, 'Session', { max: 20, optional: true }) || null;
    const minutes = b.minutes == null || b.minutes === '' ? null : int(b.minutes, 'Time', { min: 10, max: 300 });
    if (who.kind === 'teacher') {
      const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM past_papers WHERE owner_kind = 'teacher' AND owner_id = ? AND created_at > ?").bind(who.id, now() - 86_400_000).first();
      if (r.n >= TEACHER_PAPERS_A_DAY) throw new HttpError(429, `You can add ${TEACHER_PAPERS_A_DAY} papers a day. Try again tomorrow.`, 'limit');
    }
    const title = str(b.title, 'Title', { max: 160, optional: true }) || titleFor(subject, year, paper, session);
    const id = uuid();
    const t = now();
    await env.DB.prepare(
      `INSERT INTO past_papers (id, subject, level, year, paper, session, title, minutes, owner_kind, owner_id, class_ids, rights, status, job, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'draft', NULL, 1, ?, ?)`
    )
      .bind(id, subject, levelOf(subject), year, paper, session, title, minutes, who.kind, who.id, t, t)
      .run();
    return created({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
  },

  // GET .../past/:id
  async get(request, env, who, id) {
    // ?solutions=1: with every solution (a teacher's test, for its marking guide)
    const solutions = new URL(request.url).searchParams.get('solutions') === '1';
    return ok({ paper: await fullPaper(env, await ownPaper(env, who, id), { solutions }) });
  },

  // GET .../past/:id/pages/:n  the photo, to check it
  async page(request, env, who, id, n) {
    await ownPaper(env, who, id);
    const pg = await env.DB.prepare('SELECT mime, data FROM past_pages WHERE paper_id = ? AND n = ?').bind(id, Number(n)).first();
    if (!pg) throw new HttpError(404, 'Page not found.', 'not_found');
    return ok({ mime: pg.mime, data: pg.data });
  },

  // PATCH .../past/:id { title?, year?, paper?, session?, minutes?, classIds?, status?, rightsConfirmed? }
  async update(request, env, who, id) {
    const p = await ownPaper(env, who, id);
    const b = await readJson(request);
    const f = {};
    if ('title' in b) f.title = str(b.title, 'Title', { min: 3, max: 160 });
    if (p.kind === 'test' && 'header' in b) {
      const header = cleanHeader(b.header || {});
      f.header = JSON.stringify(header);
      f.minutes = header.minutes || null;
      f.title = testTitle(header);
      f.approved_at = null; // a change is approved again
    }
    if (p.kind === 'test' && 'approved' in b) {
      if (b.approved) {
        const info = await fullPaper(env, p);
        const h = parse(p.header, {});
        if (!info.counts.questions) throw new HttpError(400, 'Add the questions first.', 'invalid_input');
        if (info.counts.doubts) throw new HttpError(400, `Answer the ${info.counts.doubts} question${info.counts.doubts > 1 ? 's' : ''} Klass8 asked about first.`, 'invalid_input');
        if (info.counts.mcqWithoutKey) throw new HttpError(400, `Give the correct letter for the ${info.counts.mcqWithoutKey} multiple-choice question${info.counts.mcqWithoutKey > 1 ? 's' : ''} without one.`, 'invalid_input');
        if (!h.school || !h.subjectName || !h.minutes) throw new HttpError(400, 'Fill in the school, the subject and the duration first.', 'invalid_input');
      }
      f.approved_at = b.approved ? now() : null;
    }
    if ('year' in b) f.year = int(b.year, 'Year', { min: 1990, max: new Date().getUTCFullYear() + 1 });
    if ('paper' in b) f.paper = int(b.paper, 'Paper', { min: 1, max: 3 });
    if ('session' in b) f.session = str(b.session, 'Session', { max: 20, optional: true }) || null;
    if ('minutes' in b) f.minutes = b.minutes == null || b.minutes === '' ? null : int(b.minutes, 'Time', { min: 10, max: 300 });
    if ('classIds' in b && who.kind === 'teacher') {
      const ids = Array.isArray(b.classIds) ? [...new Set(b.classIds.map(String))].slice(0, 30) : [];
      if (ids.length) {
        const { results } = await env.DB.prepare(`SELECT id FROM classes WHERE teacher_id = ? AND id IN (${ids.map(() => '?').join(', ')})`).bind(who.id, ...ids).all();
        if (results.length !== ids.length) throw new HttpError(400, 'Choose your own classes.', 'invalid_input');
      }
      f.class_ids = JSON.stringify(ids);
    }
    let published = false;
    if ('status' in b) {
      const status = oneOf(b.status, 'Status', ['draft', 'published']);
      if (status === 'published' && p.status !== 'published') {
        busy(p);
        const info = await fullPaper(env, p);
        // a paper kept as its printed pages has no questions to check
        if (!docPages(p)) {
          if (!info.counts.questions) throw new HttpError(400, 'Find the questions first.', 'invalid_input');
          if (info.counts.solved < info.counts.questions) throw new HttpError(400, 'Solve every question first, so students get every answer and the board works offline.', 'invalid_input');
          if (info.counts.mcqWithoutKey) throw new HttpError(400, `Give the correct letter for the ${info.counts.mcqWithoutKey} multiple-choice question${info.counts.mcqWithoutKey > 1 ? 's' : ''} without one.`, 'invalid_input');
        }
        if (who.kind === 'klass8') {
          if (b.rightsConfirmed !== true) throw new HttpError(400, 'Confirm that Klass8 has the right to publish this paper.', 'rights_needed');
          f.rights = JSON.stringify({ by: who.name, id: who.id, at: now(), statement: 'Klass8 has permission to publish this paper to everyone, or wrote it.' });
        } else {
          const classes = 'class_ids' in f ? parse(f.class_ids, []) : parse(p.class_ids, []);
          if (!classes.length) throw new HttpError(400, 'Choose the classes that will see this paper.', 'invalid_input');
          f.rights = JSON.stringify({ by: who.name, id: who.id, at: now(), statement: 'For my own classes.' });
        }
        published = true;
      }
      f.status = status;
    }
    const keys = Object.keys(f);
    if (keys.length) {
      await env.DB.prepare(`UPDATE past_papers SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ?${p.status === 'published' || published ? ', version = version + 1' : ''} WHERE id = ?`)
        .bind(...keys.map((k) => f[k]), now(), id)
        .run();
    }
    const fresh = await ownPaper(env, who, id);
    if (published) {
      if (who.kind === 'klass8') await securityEvent(env, 'past_paper_published', request, `${who.name}: ${fresh.title}`);
      else {
        // tell the students of the classes chosen
        const ids = parse(fresh.class_ids, []);
        const { results } = ids.length ? await env.DB.prepare(`SELECT DISTINCT student_id FROM class_members WHERE class_id IN (${ids.map(() => '?').join(', ')})`).bind(...ids).all() : { results: [] };
        for (const r of results) await notify(env, r.student_id, 'class', `New past paper from ${who.name}`, `${fresh.title} is in your GCE past papers, with every answer worked out.`, { paperId: id });
      }
    }
    return ok({ paper: await fullPaper(env, fresh) });
  },

  // DELETE .../past/:id
  async remove(request, env, who, id) {
    const p = await ownPaper(env, who, id);
    busy(p);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM past_questions WHERE paper_id = ?').bind(id),
      env.DB.prepare('DELETE FROM past_pages WHERE paper_id = ?').bind(id),
      env.DB.prepare('DELETE FROM past_sources WHERE paper_id = ?').bind(id),
      env.DB.prepare('DELETE FROM past_papers WHERE id = ?').bind(id),
    ]);
    if (docPages(p)) rmSync(docDir(id), { recursive: true, force: true });
    return ok({ deleted: true });
  },

  // POST .../past/:id/files { name, mime, base64 }  a page photo, or a PDF / Word / text file
  async addFile(request, env, who, id) {
    const p = await ownPaper(env, who, id);
    busy(p);
    const b = await readJson(request, MAX_DOC_B64 + 64 * 1024);
    const mime = String(b.mime || '');
    const data = typeof b.base64 === 'string' ? b.base64.replace(/\s+/g, '') : '';
    if (!data || !/^[A-Za-z0-9+/]+=*$/.test(data)) throw new HttpError(400, 'The file could not be read.', 'invalid_input');
    if (/^image\/(jpeg|png|webp)$/.test(mime)) {
      if (data.length > MAX_PAGE_B64) throw new HttpError(413, 'This photo is too large. Take it again a little further away.', 'too_large');
      const r = await env.DB.prepare('SELECT COUNT(*) AS n, MAX(n) AS last FROM past_pages WHERE paper_id = ?').bind(id).first();
      if (r.n >= MAX_PAGES) throw new HttpError(400, `A paper can have ${MAX_PAGES} pages.`, 'limit');
      const n = (r.last || 0) + 1;
      await env.DB.prepare('INSERT INTO past_pages (paper_id, n, mime, data, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, n, mime, data, now()).run();
      await touch(env, p);
      return created({ page: n });
    }
    if (data.length > MAX_DOC_B64) throw new HttpError(413, 'This file is larger than 6 MB. Send photos of the pages instead.', 'too_large');
    const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM past_sources WHERE paper_id = ?').bind(id).first();
    if (c.n >= MAX_SOURCES) throw new HttpError(400, `A paper can have ${MAX_SOURCES} files.`, 'limit');
    const doc = await readDocument(mime, Buffer.from(data, 'base64'));
    const text = String(doc.text || '').trim();
    if (text.replace(/--- Page \d+ ---/g, '').replace(/\s/g, '').length < 80) throw new HttpError(422, 'This file has no text Klass8 can read (it is probably a scan). Send photos of the pages instead.', 'scanned');
    const sid = uuid();
    await env.DB.prepare('INSERT INTO past_sources (id, paper_id, name, text, created_at) VALUES (?, ?, ?, ?, ?)').bind(sid, id, str(b.name, 'Name', { max: 120, optional: true }) || 'document', text, now()).run();
    await touch(env, p);
    return created({ source: { id: sid, name: b.name, chars: text.length } });
  },

  // DELETE .../past/:id/pages/:n   and   DELETE .../past/:id/sources/:sid
  async removePage(request, env, who, id, n) {
    const p = await ownPaper(env, who, id);
    busy(p);
    await env.DB.prepare('DELETE FROM past_pages WHERE paper_id = ? AND n = ?').bind(id, Number(n)).run();
    await touch(env, p);
    return ok({ deleted: true });
  },
  async removeSource(request, env, who, id, sid) {
    const p = await ownPaper(env, who, id);
    busy(p);
    await env.DB.prepare('DELETE FROM past_sources WHERE paper_id = ? AND id = ?').bind(id, sid).run();
    await touch(env, p);
    return ok({ deleted: true });
  },

  // POST .../past/:id/extract   find the questions in the pages and files (replaces those found before)
  async extract(request, env, who, id) {
    const p = await ownPaper(env, who, id);
    busy(p);
    const r = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM past_pages WHERE paper_id = ?) AS pages, (SELECT COUNT(*) FROM past_sources WHERE paper_id = ?) AS files').bind(id, id).first();
    if (!r.pages && !r.files) throw new HttpError(400, 'Add the pages (photos) or the file of the paper first.', 'invalid_input');
    startExtract(env, p);
    return ok({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
  },

  // POST .../past/:id/solve   solve every question without a solution
  async solve(request, env, who, id) {
    const p = await ownPaper(env, who, id);
    busy(p);
    const r = await env.DB.prepare('SELECT COUNT(*) AS n, SUM(CASE WHEN solution IS NULL THEN 1 ELSE 0 END) AS open FROM past_questions WHERE paper_id = ?').bind(id).first();
    if (!r.n) throw new HttpError(400, 'Find the questions first.', 'invalid_input');
    if (!r.open) throw new HttpError(400, 'Every question is already solved.', 'invalid_input');
    startSolve(env, p);
    return ok({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
  },

  // POST .../past/:id/questions { label, kind, text, options?, marks? }   a question added by hand
  async addQuestion(request, env, who, id) {
    const p = await ownPaper(env, who, id);
    busy(p);
    const b = await readJson(request);
    const q = questionFields(b);
    const r = await env.DB.prepare('SELECT COALESCE(MAX(n), 0) AS n FROM past_questions WHERE paper_id = ?').bind(id).first();
    await env.DB.prepare('INSERT INTO past_questions (id, paper_id, n, label, kind, body, answer_key, solution, solved_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)')
      .bind(uuid(), id, r.n + 1, q.label || String(r.n + 1), q.kind, JSON.stringify(p.kind === 'test' ? { ...q.body, source: 'typed' } : q.body), q.key, now())
      .run();
    if (p.kind === 'test' && p.approved_at) await env.DB.prepare('UPDATE past_papers SET approved_at = NULL WHERE id = ?').bind(id).run();
    await touch(env, p);
    return created({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
  },

  // PATCH .../past/:id/questions/:qid { label?, kind?, text?, options?, marks?, key? }
  // A change to the question itself clears its solution (it is solved again).
  async editQuestion(request, env, who, id, qid) {
    const p = await ownPaper(env, who, id);
    busy(p);
    const row = await env.DB.prepare('SELECT * FROM past_questions WHERE id = ? AND paper_id = ?').bind(qid, id).first();
    if (!row) throw new HttpError(404, 'Question not found.', 'not_found');
    const b = await readJson(request);
    const old = questionOut(row);
    const q = questionFields({ ...old, ...b, key: 'key' in b ? b.key : old.key });
    const changed = q.kind !== old.kind || q.body.text !== old.text || JSON.stringify(q.body.options) !== JSON.stringify(old.options) || JSON.stringify(q.body.parts) !== JSON.stringify(old.parts);
    const doubts = 'doubts' in b ? cleanDoubts(b.doubts) : old.doubts;
    await env.DB.prepare(`UPDATE past_questions SET label = ?, kind = ?, body = ?, answer_key = ?, updated_at = ?${changed ? ', solution = NULL, solved_at = NULL' : ''} WHERE id = ?`)
      .bind(q.label || old.label, q.kind, JSON.stringify({ ...q.body, page: old.page, figure: 'figure' in b ? Boolean(b.figure) : old.figure, ...(old.source ? { source: old.source } : {}), ...(doubts.length ? { doubts } : {}) }), q.key, now(), qid)
      .run();
    if (p.kind === 'test' && p.approved_at && changed) await env.DB.prepare('UPDATE past_papers SET approved_at = NULL WHERE id = ?').bind(id).run();
    await touch(env, p);
    return ok({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
  },

  // DELETE .../past/:id/questions/:qid
  async deleteQuestion(request, env, who, id, qid) {
    const p = await ownPaper(env, who, id);
    busy(p);
    await env.DB.prepare('DELETE FROM past_questions WHERE id = ? AND paper_id = ?').bind(qid, id).run();
    await touch(env, p);
    return ok({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
  },

  // GET .../past/:id/questions/:qid   one question with its full solution (to check it)
  async question(request, env, who, id, qid) {
    await ownPaper(env, who, id);
    const row = await env.DB.prepare('SELECT * FROM past_questions WHERE id = ? AND paper_id = ?').bind(qid, id).first();
    if (!row) throw new HttpError(404, 'Question not found.', 'not_found');
    return ok({ question: questionOut(row, { solution: true }) });
  },
};

// ---------- a teacher's test ----------
const TEACHER_TESTS_A_DAY = 10;
const DEFAULT_INSTRUCTIONS = 'Answer all the questions. Write your answers clearly.';
function cleanHeader(h) {
  const t = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const n = (v, min, max) => {
    const x = Math.round(Number(v));
    return Number.isFinite(x) && x >= min && x <= max ? x : null;
  };
  return {
    school: t(h.school, 120),
    subjectName: t(h.subjectName, 60),
    className: t(h.className, 40),
    term: n(h.term, 1, 3),
    sequence: n(h.sequence, 1, 6),
    minutes: n(h.minutes, 10, 300),
    instructions: t(h.instructions, 600) || DEFAULT_INSTRUCTIONS,
  };
}
const testTitle = (h) => [h.subjectName || 'Test', h.className, h.sequence ? `Sequence ${h.sequence}` : h.term ? `Term ${h.term}` : null].filter(Boolean).join(', ').slice(0, 160);
function cleanDoubts(list) {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, 12)
    .map((d) => ({ where: String(d?.where || '').slice(0, 80), read: String(d?.read || '').slice(0, 300), choices: (Array.isArray(d?.choices) ? d.choices : []).map((c) => String(c).slice(0, 300)).slice(0, 4) }))
    .filter((d) => d.read);
}

function questionFields(b) {
  const kind = oneOf(b.kind, 'Kind', ['mcq', 'structured']);
  const parts =
    kind === 'structured' && Array.isArray(b.parts)
      ? b.parts
          .slice(0, 20)
          .map((pt, i) => ({ label: str(pt?.label, `Part ${i + 1} label`, { max: 20, optional: true }) || String.fromCharCode(97 + i), text: String(pt?.text || '').trim().slice(0, 4000), marks: pt?.marks == null || pt.marks === '' ? null : int(pt.marks, `Part ${i + 1} marks`, { min: 1, max: 40 }) }))
          .filter((pt) => pt.text)
      : [];
  const text = str(b.text, 'Question', { min: parts.length ? 0 : 3, max: 6000, optional: Boolean(parts.length) }) || '';
  const options = kind === 'mcq' ? (Array.isArray(b.options) ? b.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 6) : []) : [];
  if (kind === 'mcq' && options.length < 2) throw new HttpError(400, 'A multiple-choice question needs at least two options.', 'invalid_input');
  const partMarks = parts.reduce((a, pt) => a + (pt.marks || 0), 0);
  const marks = b.marks == null || b.marks === '' ? (kind === 'mcq' ? 1 : partMarks || null) : int(b.marks, 'Marks', { min: 1, max: 100 });
  const key = kind === 'mcq' && b.key ? oneOf(String(b.key).toUpperCase(), 'Answer', ['A', 'B', 'C', 'D', 'E'].slice(0, Math.max(2, options.length))) : null;
  return { kind, label: str(b.label, 'Number', { max: 20, optional: true }), body: { text, parts, options, marks }, key };
}

// Each step for Klass8 (/v1/admin/past...) and for teachers (/v1/teacher/past...).
const route = (who, step) => async (request, env, ...args) => step(request, env, await who(request, env), ...args);
export const admin = Object.fromEntries(Object.entries(EDIT).map(([k, f]) => [k, route(asAdmin, f)]));
export const teacher = Object.fromEntries(Object.entries(EDIT).map(([k, f]) => [k, route(asTeacher, f)]));

// ---------- using papers ----------
// GET /v1/past?subject=   the papers this person can see
export async function listPapers(request, env) {
  const user = await requireUser(request, env);
  const subject = new URL(request.url).searchParams.get('subject');
  // apps from before papers were kept as pages cannot open them: they get the others
  const readsPages = Number(request.headers.get('x-klass8-client')) >= 3;
  const papers = (await visiblePapers(env, user, { subject: subject && isSubjectId(subject) ? subject : null })).filter((p) => readsPages || !docPages(p));
  const counts = new Map();
  if (papers.length) {
    const { results } = await env.DB.prepare(`SELECT paper_id, COUNT(*) AS n, SUM(CASE WHEN kind = 'mcq' THEN 1 ELSE 0 END) AS mcq FROM past_questions WHERE paper_id IN (${papers.map(() => '?').join(', ')}) GROUP BY paper_id`)
      .bind(...papers.map((p) => p.id))
      .all();
    for (const r of results) counts.set(r.paper_id, r);
  }
  papers.sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject) || a.paper - b.paper);
  return ok({ papers: papers.map((p) => paperOut(p, { questions: counts.get(p.id)?.n || 0, mcq: counts.get(p.id)?.mcq || 0 })) });
}

// GET /v1/past/:id/pack   the whole paper, for offline use. GCE past papers
// are free for everyone; Klass8 practice papers need full access.
export async function paperPack(request, env, id) {
  const user = await requireUser(request, env);
  const papers = await visiblePapers(env, user);
  const p = papers.find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'Paper not found.', 'not_found');
  if (p.kind === 'practice') requireAccess(user, env);
  if (docPages(p)) {
    // a printed-page GCE paper: its questions and checked solutions (full access),
    // once the solutions engine has prepared some
    const s = parse(p.solutions);
    if (!s?.verified) throw new HttpError(409, 'The solutions of this paper are being prepared.', 'no_solutions');
    requireAccess(user, env);
  }
  return ok({ pack: await buildPack(env, p) });
}

// ---------- reading a paper kept as its printed pages ----------
const PAGE_LINK_TTL = 6 * 3600;
const docDir = (id) => resolve(PAST_DOCS(), id);

// GET /v1/past/:id/view  -> the paper, the size of each page, and where each
// page is read from (a signed link, for this person, for a few hours)
export async function paperView(request, env, id) {
  const user = await requireUser(request, env);
  const p = (await visiblePapers(env, user)).find((x) => x.id === id);
  const sizes = p && docPages(p);
  if (!sizes) throw new HttpError(404, 'Paper not found.', 'not_found');
  const token = await signJwt({ sub: p.id, u: user.id, kind: 'past_page' }, env.JWT_SECRET, PAGE_LINK_TTL);
  return ok({ paper: paperOut(p), pages: sizes.map(([w, h], i) => ({ n: i + 1, w, h })), base: `/v1/past-page/${token}/`, expiresIn: PAGE_LINK_TTL });
}

// GET /v1/past-page/:token/:n  -> one page image (shown in the reader, never offered as a download)
export async function pageImage(request, env, token, n) {
  const claims = await verifyJwt(token, env.JWT_SECRET).catch(() => null);
  if (!claims || claims.kind !== 'past_page' || !/^[A-Za-z0-9-]{8,64}$/.test(claims.sub || '')) throw new HttpError(404, 'Not found.', 'not_found');
  const dir = docDir(claims.sub);
  // a page is a PNG (the black and white O Level scans) or a JPEG (papers kept in their own colours)
  const [path, type] = [['jpg', 'image/jpeg'], ['png', 'image/png']].map(([ext, t]) => [resolve(dir, `${Number(n)}.${ext}`), t]).find(([f]) => existsSync(f)) || [];
  if (!path || !path.startsWith(dir + sep)) throw new HttpError(404, 'Not found.', 'not_found');
  return new Response(Readable.toWeb(createReadStream(path)), {
    status: 200,
    headers: {
      'content-type': type,
      'content-length': String(statSync(path).size),
      'content-disposition': 'inline',
      'cache-control': 'private, max-age=21600',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, noimageindex',
    },
  });
}

// ---------- downloading a paper ----------
// Klass8's GCE papers download (as PDFs, made on the phone) for 50 FCFA each,
// solutions included; a teacher's own papers are free for their classes, and
// staff accounts are free. The app shows the download only when allowed.
// Klass8's GCE papers are read in the app only for now (owner's decision, 2026-12-10):
// no PDF download, no unlock. Set to true to open downloads again.
const KLASS8_DOWNLOADS_OPEN = false;
async function downloadState(env, user, p) {
  if (p.owner_kind === 'klass8' && !KLASS8_DOWNLOADS_OPEN && !user.is_admin) return { download: false, free: false, closed: true, price: PAPER_PRICE, credits: 0 };
  const free = p.owner_kind !== 'klass8' || Boolean(user.is_admin);
  const unlocked = free || Boolean(await env.DB.prepare('SELECT 1 FROM paper_unlocks WHERE user_id = ? AND paper_id = ?').bind(user.id, p.id).first());
  const c = await env.DB.prepare('SELECT credits FROM paper_credits WHERE user_id = ?').bind(user.id).first();
  return { download: unlocked, free, price: PAPER_PRICE, credits: c?.credits || 0 };
}

// GET /v1/past/:id/access
export async function paperAccess(request, env, id) {
  const user = await requireUser(request, env);
  const p = (await visiblePapers(env, user)).find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'Paper not found.', 'not_found');
  return ok(await downloadState(env, user, p));
}

// POST /v1/past/:id/unlock   spends one paper credit
export async function unlockForDownload(request, env, id) {
  const user = await requireUser(request, env);
  const p = (await visiblePapers(env, user)).find((x) => x.id === id);
  if (!p) throw new HttpError(404, 'Paper not found.', 'not_found');
  const state = await downloadState(env, user, p);
  if (state.closed) throw new HttpError(403, 'Downloads are closed for now. Read the paper in the app.', 'closed');
  if (state.download) return ok(state);
  if (!(await unlockPaper(env, user.id, id))) throw new HttpError(402, `Buy paper credits first (${PAPER_PRICE} FCFA a paper).`, 'no_credits');
  return ok(await downloadState(env, user, p));
}

// ---------- the CTO's copy of every past paper ----------
// GET /v1/admin/past/export/link  -> a signed link for 15 minutes (owners only)
export async function exportLink(request, env) {
  const a = await requireAdmin(request, env);
  if (!publicAdmin(a).can.owner) throw new HttpError(403, 'Only the founder or the CTO can download every past paper.', 'forbidden');
  const token = await signJwt({ sub: a.id || 'operator', kind: 'past_export' }, env.JWT_SECRET, 900);
  await securityEvent(env, 'past_export', request, `${a.name}: download link for every past paper`);
  return ok({ url: `/v1/past-export/${token}`, expiresIn: 900 });
}

const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'paper';

// GET /v1/past-export/:token  -> one zip: a folder per subject, a folder per
// paper with its questions and solutions (paper.json, questions.txt) and the
// photos of its pages.
export async function exportZip(request, env, token) {
  const claims = await verifyJwt(token, env.JWT_SECRET).catch(() => null);
  if (!claims || claims.kind !== 'past_export') throw new HttpError(404, 'Not found.', 'not_found');
  const { results: papers } = await env.DB.prepare("SELECT * FROM past_papers WHERE owner_kind = 'klass8' AND kind != 'test' ORDER BY subject, year DESC, paper").all();
  const files = {};
  const index = [];
  for (const p of papers) {
    if (docPages(p)) {
      // kept as printed pages on the server (the owners have the original PDFs)
      index.push(`${subjectTitle(p.subject)}, ${p.year}${p.session ? ` ${p.session}` : ''} Paper ${p.paper}: ${docPages(p).length} printed pages, ${p.status}`);
      continue;
    }
    const dir = `Klass8 past papers/${safeName(subjectTitle(p.subject))}/${safeName(`${p.year} Paper ${p.paper}${p.session ? ` ${p.session}` : ''}${p.kind === 'practice' ? ' (Klass8 practice)' : ''}${p.status !== 'published' ? ' (draft)' : ''}`)}`;
    const { results: rows } = await env.DB.prepare('SELECT * FROM past_questions WHERE paper_id = ? ORDER BY n').bind(p.id).all();
    const questions = rows.map((r) => questionOut(r, { solution: true }));
    const text = questions
      .map((q) => [`${q.label}. ${q.text}`, ...q.parts.map((pt) => `   (${pt.label}) ${pt.text}${pt.marks ? ` [${pt.marks}]` : ''}`), ...(q.kind === 'mcq' ? q.options.map((o) => `   ${o}`) : []), q.key ? `   Answer: ${q.key}` : null, q.solution?.answer ? `   Solution: ${q.solution.answer}` : null].filter(Boolean).join('\n'))
      .join('\n\n');
    files[`${dir}/paper.json`] = strToU8(JSON.stringify({ ...paperOut(p), questions }, null, 1));
    files[`${dir}/questions.txt`] = strToU8(`${p.title}\n\n${text}\n`);
    const { results: pages } = await env.DB.prepare('SELECT n, mime, data FROM past_pages WHERE paper_id = ? ORDER BY n').bind(p.id).all();
    for (const pg of pages) files[`${dir}/pages/page-${pg.n}.${pg.mime === 'image/png' ? 'png' : pg.mime === 'image/webp' ? 'webp' : 'jpg'}`] = [new Uint8Array(Buffer.from(pg.data, 'base64')), { level: 0 }];
    index.push(`${subjectTitle(p.subject)}, ${p.year} Paper ${p.paper}: ${questions.length} questions, ${questions.filter((q) => q.solution).length} solved, ${p.status}`);
  }
  files['Klass8 past papers/index.txt'] = strToU8(`Every past paper in Klass8 (${papers.length}), ${new Date().toISOString().slice(0, 10)}\n\n${index.join('\n')}\n`);
  const zip = zipSync(files, { level: 6 });
  return new Response(zip, {
    status: 200,
    headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="Klass8 past papers ${new Date().toISOString().slice(0, 10)}.zip"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}
