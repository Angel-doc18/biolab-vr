// GCE past papers.
// Adding a paper (the same steps for Klass8 on the admin console, where it is
// for everyone, and for a teacher, where it is for the classes they choose):
//   create it (subject, year, paper 1/2/3) -> send its pages (photos) or its
//   PDF/Word file -> Find the questions (AI) -> check and correct them ->
//   Solve all (AI, once: each question solved step by step and checked) ->
//   Publish (Klass8 confirms it has the right to publish the paper).
// Using a paper: the list of papers a person can see, and the whole paper as
// one pack the phone keeps for offline use.
import { HttpError, created, now, ok, readJson } from '../lib/http.js';
import { requireAccess, requireUser } from '../lib/auth.js';
import { requireAdmin } from '../lib/adminAuth.js';
import { uuid } from '../lib/crypto.js';
import { int, oneOf, str } from '../lib/validate.js';
import { isSubjectId, subjectTitle } from '../lib/subjects.js';
import { readDocument } from '../lib/docs.js';
import { notify } from '../lib/notify.js';
import { securityEvent } from '../lib/monitor.js';
import { buildPack, isRunning, jobOf, levelOf, paperOut, questionOut, startExtract, startSolve, visiblePapers } from '../lib/past.js';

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

async function fullPaper(env, p) {
  const { results: qs } = await env.DB.prepare('SELECT * FROM past_questions WHERE paper_id = ? ORDER BY n').bind(p.id).all();
  const { results: pages } = await env.DB.prepare('SELECT n FROM past_pages WHERE paper_id = ? ORDER BY n').bind(p.id).all();
  const { results: sources } = await env.DB.prepare('SELECT id, name, LENGTH(text) AS chars FROM past_sources WHERE paper_id = ? ORDER BY created_at').bind(p.id).all();
  const questions = qs.map((q) => questionOut(q));
  return {
    ...paperOut(p, { classIds: parse(p.class_ids, []), rights: parse(p.rights), job: jobOf(p) }),
    questions,
    pages: pages.map((x) => x.n),
    sources,
    counts: { questions: questions.length, solved: questions.filter((q) => q.solved).length, mcqWithoutKey: questions.filter((q) => q.kind === 'mcq' && !q.key).length },
  };
}

// ---------- the editing steps (shared) ----------
const EDIT = {
  // GET .../past : the papers this person added
  async list(request, env, who) {
    const { results } = await env.DB.prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM past_questions q WHERE q.paper_id = p.id) AS questions,
         (SELECT COUNT(*) FROM past_questions q WHERE q.paper_id = p.id AND q.solution IS NOT NULL) AS solved
       FROM past_papers p WHERE p.owner_kind = ?${who.kind === 'teacher' ? ' AND p.owner_id = ?' : ''} ORDER BY p.updated_at DESC LIMIT 300`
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
    return ok({ paper: await fullPaper(env, await ownPaper(env, who, id)) });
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
        if (!info.counts.questions) throw new HttpError(400, 'Find the questions first.', 'invalid_input');
        if (info.counts.solved < info.counts.questions) throw new HttpError(400, 'Solve every question first, so students get every answer and the board works offline.', 'invalid_input');
        if (info.counts.mcqWithoutKey) throw new HttpError(400, `Give the correct letter for the ${info.counts.mcqWithoutKey} multiple-choice question${info.counts.mcqWithoutKey > 1 ? 's' : ''} without one.`, 'invalid_input');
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
      .bind(uuid(), id, r.n + 1, q.label || String(r.n + 1), q.kind, JSON.stringify(q.body), q.key, now())
      .run();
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
    await env.DB.prepare(`UPDATE past_questions SET label = ?, kind = ?, body = ?, answer_key = ?, updated_at = ?${changed ? ', solution = NULL, solved_at = NULL' : ''} WHERE id = ?`)
      .bind(q.label || old.label, q.kind, JSON.stringify({ ...q.body, page: old.page, figure: 'figure' in b ? Boolean(b.figure) : old.figure }), q.key, now(), qid)
      .run();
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
  const papers = await visiblePapers(env, user, { subject: subject && isSubjectId(subject) ? subject : null });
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
  return ok({ pack: await buildPack(env, p) });
}
