// Study timetables. A parent (or a teacher who follows their own child) sets
// when a linked child studies: the days, the start time, how long, the subject
// and how many multiple choice and written questions. The child starts each
// session from Home. The questions come from the app's banks for the child's
// class; multiple choice is marked at once and written answers by the AI
// against the mark scheme. Every linked parent gets the report (score, weak
// and strong topics, what to practise next), and a message when study time
// has begun but the child has not started.
import { HttpError, created, limit, now, ok, readJson } from '../lib/http.js';
import { requireUser } from '../lib/auth.js';
import { int } from '../lib/validate.js';
import { uuid } from '../lib/crypto.js';
import { notify } from '../lib/notify.js';
import { MAIL, emailUser } from '../lib/mailer.js';
import { markAnswer } from '../lib/ai.js';
import { isSubjectId, subjectShort as subjectTitle } from '../lib/subjects.js';

// Cameroon is UTC+1 all year.
const TZ_MS = 3600_000;
export const localDay = (t = now()) => new Date(t + TZ_MS).toISOString().slice(0, 10);
const weekday = (t = now()) => {
  const d = new Date(t + TZ_MS).getUTCDay();
  return d === 0 ? 7 : d;
};
const minuteOfDay = (t = now()) => {
  const d = new Date(t + TZ_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};
const first = (name) => String(name || '').trim().split(/\s+/)[0] || name;
const parse = (s, f) => {
  try {
    return s ? JSON.parse(s) : f;
  } catch {
    return f;
  }
};

const MAX_SLOTS = 21;
const GRACE_MIN = 15; // the parent is told when the child has not started 15 minutes in

async function mustBeLinked(env, parentId, studentId) {
  const r = await env.DB.prepare('SELECT u.id, u.name, u.class_name FROM parent_links l JOIN users u ON u.id = l.student_id WHERE l.parent_id = ? AND l.student_id = ? AND u.deleted_at IS NULL')
    .bind(parentId, studentId)
    .first();
  if (!r) throw new HttpError(404, 'This child is not linked to your account.', 'not_linked');
  return r;
}
const parentsOf = async (env, studentId) =>
  (await env.DB.prepare('SELECT u.* FROM parent_links l JOIN users u ON u.id = l.parent_id WHERE l.student_id = ? AND u.deleted_at IS NULL').bind(studentId).all()).results;

const slotOut = (s) => ({ id: s.id, days: parse(s.days, []), start: s.start, minutes: s.minutes, subject: s.subject, mcq: s.mcq, written: s.written });
const sessionOut = (s) => ({
  id: s.id,
  slotId: s.slot_id,
  day: s.day,
  subject: s.subject,
  score: s.score,
  report: parse(s.report, null),
  startedAt: s.started_at,
  finishedAt: s.finished_at,
});

function cleanSlot(x) {
  const days = Array.isArray(x?.days) ? [...new Set(x.days.map(Number))].filter((d) => Number.isInteger(d) && d >= 1 && d <= 7).sort() : [];
  if (!days.length) throw new HttpError(400, 'Choose at least one day for each study time.', 'invalid_input');
  const start = String(x.start || '');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) throw new HttpError(400, 'Choose a start time for each study time.', 'invalid_input');
  const minutes = int(x.minutes, 'Minutes', { min: 10, max: 240 });
  const subject = String(x.subject || '');
  if (!isSubjectId(subject)) throw new HttpError(400, 'Choose a subject for each study time.', 'invalid_input');
  const mcq = int(x.mcq ?? 0, 'Multiple choice', { min: 0, max: 40 });
  const written = int(x.written ?? 0, 'Written questions', { min: 0, max: 6 });
  if (!mcq && !written) throw new HttpError(400, 'Set at least one question for each study time.', 'invalid_input');
  return { id: typeof x.id === 'string' && x.id.length <= 64 ? x.id : null, days, start, minutes, subject, mcq, written };
}

// ---------- the parent ----------

// GET /v1/parent/children/:id/timetable: the study times and the recent sessions.
export async function getTimetable(request, env, studentId) {
  const user = await requireUser(request, env, ['parent', 'teacher']);
  await mustBeLinked(env, user.id, studentId);
  const { results } = await env.DB.prepare('SELECT * FROM study_slots WHERE student_id = ? ORDER BY start').bind(studentId).all();
  const { results: sessions } = await env.DB.prepare('SELECT * FROM study_sessions WHERE student_id = ? ORDER BY started_at DESC LIMIT 20').bind(studentId).all();
  return ok({ slots: results.map(slotOut), sessions: sessions.map(sessionOut) });
}

// PUT /v1/parent/children/:id/timetable { slots: [...] }: the whole timetable.
export async function putTimetable(request, env, studentId) {
  const user = await requireUser(request, env, ['parent', 'teacher']);
  const child = await mustBeLinked(env, user.id, studentId);
  await limit(env.WRITE_LIMITER, `timetable:${user.id}`);
  const b = await readJson(request);
  const list = Array.isArray(b.slots) ? b.slots : [];
  if (list.length > MAX_SLOTS) throw new HttpError(400, `At most ${MAX_SLOTS} study times.`, 'invalid_input');
  const slots = list.map(cleanSlot);
  const { results: old } = await env.DB.prepare('SELECT id FROM study_slots WHERE student_id = ?').bind(studentId).all();
  const oldIds = new Set(old.map((r) => r.id));
  const t = now();
  const keep = new Set();
  const stmts = [];
  for (const s of slots) {
    if (s.id && oldIds.has(s.id)) {
      keep.add(s.id);
      stmts.push(
        env.DB.prepare('UPDATE study_slots SET days = ?, start = ?, minutes = ?, subject = ?, mcq = ?, written = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(s.days), s.start, s.minutes, s.subject, s.mcq, s.written, t, s.id)
      );
    } else {
      stmts.push(
        env.DB.prepare('INSERT INTO study_slots (id, parent_id, student_id, days, start, minutes, subject, mcq, written, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(
          uuid(),
          user.id,
          studentId,
          JSON.stringify(s.days),
          s.start,
          s.minutes,
          s.subject,
          s.mcq,
          s.written,
          t,
          t
        )
      );
    }
  }
  for (const id of oldIds) if (!keep.has(id)) stmts.push(env.DB.prepare('DELETE FROM study_slots WHERE id = ?').bind(id));
  if (stmts.length) await env.DB.batch(stmts);
  await notify(
    env,
    studentId,
    'study',
    slots.length ? 'Your study timetable' : 'Study timetable removed',
    slots.length ? `${user.name} set ${slots.length} study time${slots.length > 1 ? 's' : ''} for you. Klass8 reminds you when each one starts.` : `${user.name} removed your study timetable.`,
    { timetable: true }
  );
  const { results } = await env.DB.prepare('SELECT * FROM study_slots WHERE student_id = ? ORDER BY start').bind(studentId).all();
  return ok({ slots: results.map(slotOut), child: { id: child.id, name: child.name } });
}

// ---------- the student ----------

function todayStatus(slot, sessions, t) {
  const days = parse(slot.days, []);
  if (!days.includes(weekday(t))) return null;
  const s = sessions.find((x) => x.slot_id === slot.id);
  if (s?.finished_at) return { status: 'done', sessionId: s.id, score: s.score };
  if (s) return { status: 'started', sessionId: s.id };
  const m = minuteOfDay(t);
  const start = toMinutes(slot.start);
  if (m < start - 30) return { status: 'later' };
  if (m < start + slot.minutes) return { status: 'now' };
  return { status: 'missed' };
}

// GET /v1/me/timetable: the study times set for me, and how today's are going.
export async function myTimetable(request, env) {
  const user = await requireUser(request, env, ['student']);
  const t = now();
  const { results: slots } = await env.DB.prepare('SELECT * FROM study_slots WHERE student_id = ? ORDER BY start').bind(user.id).all();
  const { results: sessions } = await env.DB.prepare('SELECT * FROM study_sessions WHERE student_id = ? AND day = ?').bind(user.id, localDay(t)).all();
  const today = [];
  for (const s of slots) {
    const st = todayStatus(s, sessions, t);
    if (st) today.push({ ...slotOut(s), ...st });
  }
  return ok({ slots: slots.map(slotOut), today, day: localDay(t), weekday: weekday(t) });
}

function cleanQuestions(list) {
  if (!Array.isArray(list) || !list.length || list.length > 50) throw new HttpError(400, 'The session has no questions.', 'invalid_input');
  const s = (v, max) => String(v ?? '').slice(0, max);
  return list.map((q, i) => {
    const type = q?.type === 'structured' ? 'structured' : 'mcq';
    const base = { n: i + 1, type, text: s(q.text, 3000), topic: s(q.topic, 120) || null };
    if (!base.text.trim()) throw new HttpError(400, 'A question is empty.', 'invalid_input');
    if (type === 'mcq') {
      const options = (Array.isArray(q.options) ? q.options : []).slice(0, 5).map((o) => s(o, 400));
      const answer = /^[A-E]$/.test(q.answer) ? q.answer : null;
      if (options.length < 2 || !answer) throw new HttpError(400, 'A multiple choice question is incomplete.', 'invalid_input');
      return { ...base, options, answer, explanation: s(q.explanation, 1500) };
    }
    const scheme = (Array.isArray(q.scheme) ? q.scheme : []).slice(0, 15).map((p) => ({ point: s(p.point, 500), marks: Math.max(0.5, Math.min(10, Number(p.marks) || 1)) }));
    const marks = Math.max(1, Math.min(30, Math.round(Number(q.marks) || scheme.reduce((a, p) => a + p.marks, 0) || 1)));
    if (!scheme.length) throw new HttpError(400, 'A written question has no mark scheme.', 'invalid_input');
    return { ...base, marks, scheme, modelAnswer: s(q.modelAnswer, 3000) };
  });
}

// POST /v1/me/study-sessions { slotId?, subject, questions }: start a session.
export async function startSession(request, env) {
  const user = await requireUser(request, env, ['student']);
  await limit(env.WRITE_LIMITER, `session:${user.id}`);
  const b = await readJson(request, 256 * 1024);
  const t = now();
  const day = localDay(t);
  let slot = null;
  if (b.slotId) {
    slot = await env.DB.prepare('SELECT * FROM study_slots WHERE id = ? AND student_id = ?').bind(String(b.slotId), user.id).first();
    if (!slot) throw new HttpError(404, 'This study time was not found.', 'not_found');
    const had = await env.DB.prepare('SELECT * FROM study_sessions WHERE slot_id = ? AND day = ?').bind(slot.id, day).first();
    if (had?.finished_at) throw new HttpError(409, 'You have already done this study time today.', 'already_done');
    if (had) return ok({ session: { ...sessionOut(had), questions: parse(had.questions, []) } });
  }
  const subject = slot ? slot.subject : String(b.subject || '');
  if (!isSubjectId(subject)) throw new HttpError(400, 'Choose a subject.', 'invalid_input');
  const questions = cleanQuestions(b.questions);
  const id = uuid();
  await env.DB.prepare('INSERT INTO study_sessions (id, slot_id, student_id, day, subject, questions, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, slot?.id || null, user.id, day, subject, JSON.stringify(questions), t)
    .run();
  return created({ session: { id, slotId: slot?.id || null, day, subject, questions, startedAt: t } });
}

// The report: each topic's result, the weak and strong ones, and what to do next.
function makeReport(questions, marks, subject) {
  const topics = {};
  for (const q of questions) {
    const m = marks.find((x) => x.n === q.n);
    const k = q.topic || subjectTitle(subject);
    topics[k] = topics[k] || { topic: k, got: 0, total: 0 };
    topics[k].got += m?.awarded || 0;
    topics[k].total += m?.total || 0;
  }
  const list = Object.values(topics).map((x) => ({ ...x, pct: x.total ? Math.round((x.got / x.total) * 100) : 0 }));
  const weak = list.filter((x) => x.pct < 50).sort((a, b) => a.pct - b.pct).map((x) => x.topic);
  const strong = list.filter((x) => x.pct >= 80).sort((a, b) => b.pct - a.pct).map((x) => x.topic);
  const unanswered = marks.filter((m) => m.blank).length;
  const advice = [
    weak.length ? `Read the lesson again, then practise: ${weak.slice(0, 3).join(', ')}.` : 'No weak topic in this session. Keep the same rhythm.',
    unanswered ? `${unanswered} question${unanswered > 1 ? 's were' : ' was'} left blank: answer every question, even with a short attempt.` : null,
  ].filter(Boolean);
  return { topics: list, weak, strong, advice };
}

// POST /v1/me/study-sessions/:id/finish { answers }: mark, save, tell the parents.
export async function finishSession(request, env, id) {
  const user = await requireUser(request, env, ['student']);
  await limit(env.AI_LIMITER, `ai:${user.id}`, 'You are going too quickly. Wait a moment.');
  const s = await env.DB.prepare('SELECT * FROM study_sessions WHERE id = ? AND student_id = ?').bind(id, user.id).first();
  if (!s) throw new HttpError(404, 'This session was not found.', 'not_found');
  if (s.finished_at) throw new HttpError(409, 'You have already handed in this session.', 'already_done');
  const questions = parse(s.questions, []);
  const b = await readJson(request, 128 * 1024);
  const given = b.answers && typeof b.answers === 'object' ? b.answers : {};
  const answers = {};
  const marks = [];
  for (const q of questions) {
    const raw = given[String(q.n)];
    if (q.type === 'mcq') {
      const pick = typeof raw === 'string' && /^[A-E]$/.test(raw) ? raw : null;
      answers[q.n] = pick;
      marks.push({ n: q.n, awarded: pick === q.answer ? 1 : 0, total: 1, blank: !pick });
      continue;
    }
    const text = typeof raw === 'string' ? raw.trim().slice(0, 6000) : '';
    answers[q.n] = text;
    if (!text) {
      marks.push({ n: q.n, awarded: 0, total: q.marks, feedback: 'No answer given.', blank: true });
      continue;
    }
    // a marking failure (the AI busy) stops the hand-in; the answers stay on the phone
    const m = await markAnswer(env, { question: q.text, markScheme: q.scheme, maxMarks: q.marks, answerText: text, subject: s.subject });
    marks.push({ n: q.n, awarded: m.awarded, total: q.marks, feedback: m.feedback, criteria: m.criteria });
  }
  const total = marks.reduce((a, m) => a + m.total, 0);
  const got = marks.reduce((a, m) => a + m.awarded, 0);
  const score = total ? Math.round((got / total) * 100) : 0;
  const report = makeReport(questions, marks, s.subject);
  const t = now();
  await env.DB.prepare('UPDATE study_sessions SET answers = ?, marks = ?, score = ?, report = ?, finished_at = ? WHERE id = ?')
    .bind(JSON.stringify(answers), JSON.stringify(marks), score, JSON.stringify(report), t, id)
    .run();
  const subject = subjectTitle(s.subject);
  const minutes = Math.max(1, Math.round((t - s.started_at) / 60000));
  for (const p of await parentsOf(env, user.id)) {
    await notify(
      env,
      p.id,
      'study',
      `${first(user.name)} finished ${subject}: ${score}%`,
      `${minutes} min, ${questions.length} question${questions.length > 1 ? 's' : ''}. ${report.weak.length ? `To work on: ${report.weak.slice(0, 3).join(', ')}.` : 'No weak topic this time.'}`,
      { studentId: user.id, sessionId: id }
    );
    emailUser(env, p, 'study_report', MAIL.studyReport({ child: user.name, subject, score, minutes, weak: report.weak, strong: report.strong }), { ref: id, reminder: true }).catch(() => {});
  }
  return ok({ questions, result: { answers, marks, score, report, submittedAt: t } });
}

// GET /v1/me/study-sessions/:id: a session and, once handed in, its marks.
export async function getSession(request, env, id) {
  const user = await requireUser(request, env, ['student', 'parent', 'teacher']);
  const s = await env.DB.prepare('SELECT * FROM study_sessions WHERE id = ?').bind(id).first();
  if (!s) throw new HttpError(404, 'This session was not found.', 'not_found');
  if (s.student_id !== user.id) await mustBeLinked(env, user.id, s.student_id);
  return ok({
    session: { ...sessionOut(s), questions: parse(s.questions, []) },
    result: s.finished_at ? { answers: parse(s.answers, {}), marks: parse(s.marks, []), score: s.score, report: parse(s.report, null), submittedAt: s.finished_at } : null,
  });
}

// ---------- the watch (every 5 minutes) ----------
// When a study time starts, the child gets a notice; 15 minutes in, with no
// session started, every linked parent is told. Each once per day.
export async function studyWatch(env, t = now()) {
  const day = localDay(t);
  const wd = weekday(t);
  const m = minuteOfDay(t);
  const { results } = await env.DB.prepare(
    `SELECT s.*, u.name AS child_name FROM study_slots s JOIN users u ON u.id = s.student_id
     WHERE u.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM study_sessions x WHERE x.slot_id = s.id AND x.day = ?)`
  )
    .bind(day)
    .all();
  const once = async (slotId, kind) => (await env.DB.prepare('INSERT INTO study_alerts (slot_id, day, kind, sent_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(slotId, day, kind, t).run()).meta.changes === 1;
  let sent = 0;
  for (const s of results) {
    if (!parse(s.days, []).includes(wd)) continue;
    const start = toMinutes(s.start);
    const subject = subjectTitle(s.subject);
    if (m >= start && m < start + GRACE_MIN && (await once(s.id, 'start'))) {
      await notify(env, s.student_id, 'study', `Study time: ${subject}`, `Your ${s.minutes} minute ${subject} session starts now. Open Home and press Start.`, { slotId: s.id });
      sent++;
    }
    if (m >= start + GRACE_MIN && m < start + s.minutes && (await once(s.id, 'missed'))) {
      for (const p of await parentsOf(env, s.student_id)) {
        await notify(env, p.id, 'study', `${first(s.child_name)} has not started studying`, `${first(s.child_name)} was to study ${subject} at ${s.start} for ${s.minutes} minutes, and has not started yet.`, { studentId: s.student_id, slotId: s.id });
        emailUser(env, p, 'study_missed', MAIL.studyMissed({ child: s.child_name, subject, start: s.start, minutes: s.minutes }), { ref: `${s.id}:${day}`, reminder: true }).catch(() => {});
        sent++;
      }
    }
  }
  return sent;
}
