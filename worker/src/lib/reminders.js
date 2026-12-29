// The daily reminder run: every day at 18:00 in Cameroon (scheduled() in
// index.js), or when the CTO presses "Send today's reminders now". Each
// reminder is given once (reminder_log for the app, mail_log for email), as an
// in-app notification for people who open the app, and by email to those with
// an address who keep reminder emails on. Emails stop at the daily cap, most
// useful first:
//   work due within a day and not handed in (students)
//   full access ending in 3 days, or just ended (when charges are on)
//   the GCE countdown (exam-year students and their linked parents)
//   a linked child who has not revised for 3 or 7 days (parents)
//   not seen for 7, 21 or 45 days (everyone; email only)
//   the weekly summary: parents on Friday, teachers on Monday
//   behind their study goal by Thursday (students who are revising)
// The phone app also schedules its own reminders (study time, not opened for
// a few days, work due, the GCE), so people without email are reached too.
import { makePayLink } from '../routes/payPage.js';
import { now } from './http.js';
import { saveSettings, setting } from './settings.js';
import { notify } from './notify.js';
import { PAYING_ROLES, accessEnd, paywallOn } from './auth.js';
import { MAIL, dayText, emailUser, firstName } from './mailer.js';

const DAY = 86_400_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LIVE = 'u.deleted_at IS NULL AND u.blocked_at IS NULL AND u.is_admin = 0 AND u.preview_of IS NULL';

// When the GCE written papers start: the date the CTO set (exact), else about
// 1 June (an estimate: only the far reminders, worded "about").
export function gceInfo(t = now()) {
  const set = String(setting('gce_date') || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(set)) {
    const at = Date.parse(`${set}T08:00:00+01:00`);
    if (at > t - DAY) return { at, exact: true, year: Number(set.slice(0, 4)), date: set };
  }
  const y = new Date(t).getUTCFullYear();
  let at = Date.parse(`${y}-06-01T08:00:00+01:00`);
  if (at < t) at = Date.parse(`${y + 1}-06-01T08:00:00+01:00`);
  return { at, exact: false, year: new Date(at).getUTCFullYear(), date: new Date(at).toISOString().slice(0, 10) };
}
export const daysTo = (at, t) => Math.ceil((at - t) / DAY);
const GCE_STEPS = { exact: [90, 60, 30, 14, 7, 3, 1], about: [90, 60, 30] };
function gceStep(d, exact) {
  if (d < 1 || d > 90 || (!exact && d < 21)) return null;
  const steps = GCE_STEPS[exact ? 'exact' : 'about'];
  return steps.filter((m) => d <= m).pop() ?? null; // the smallest step not yet passed
}

// The week (ISO), e.g. 2026-W49, for "once a week".
export function weekOf(t) {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7;
  const thu = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const jan4 = new Date(Date.UTC(thu.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round((thu - jan4) / (7 * DAY) - ((jan4.getUTCDay() + 6) % 7 - 3) / 7);
  return `${thu.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
// Day of the week in Cameroon (0 Sunday ... 6 Saturday).
const camDay = (t) => new Date(t + 3600_000).getUTCDay();

async function firstTime(env, userId, kind, ref, t) {
  const r = await env.DB.prepare('INSERT INTO reminder_log (user_id, kind, ref, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(userId, kind, String(ref), t).run();
  return r.meta.changes === 1;
}

export async function runReminders(env, { at } = {}) {
  const T = at ?? now();
  const out = { app: 0, emails: 0, due: 0, accessEnding: 0, accessEnded: 0, gce: 0, gceParents: 0, childIdle: 0, idle: 0, parentWeekly: 0, teacherWeekly: 0, goal: 0 };
  const mail = async (...a) => {
    const sent = await emailUser(env, ...a);
    if (sent) {
      out.emails += 1;
      await sleep(env.REMINDER_PAUSE_MS != null ? Number(env.REMINDER_PAUSE_MS) : 300);
    }
    return sent;
  };
  const app = async (userId, kind, ref, category, title, body, data) => {
    if (!(await firstTime(env, userId, kind, ref, T))) return false;
    await notify(env, userId, category, title, body, data);
    out.app += 1;
    return true;
  };
  const parentsOf = async (studentId) =>
    (await env.DB.prepare(`SELECT u.* FROM parent_links l JOIN users u ON u.id = l.parent_id WHERE l.student_id = ? AND ${LIVE}`).bind(studentId).all()).results;
  const firstOf = (name) => String(name || '').trim().split(/\s+/)[0] || name;
  // An email whose button opens the payment page, already on the right account.
  // The link is made only when the email really goes.
  const withPay = (userId, forId, build) => async (to) => build(await makePayLink(env, userId, { forId, days: 30 }))(to);
  const gce = gceInfo(T);
  const gceDays = daysTo(gce.at, T);

  // 1. work due within a day and a half, not handed in
  {
    const { results } = await env.DB.prepare(
      `SELECT a.id, a.title, a.due_at, c.name AS cls, u.id AS uid, u.name, u.email, u.lang, u.role, u.email_reminders, u.deleted_at, u.blocked_at
       FROM assignments a JOIN classes c ON c.id = a.class_id JOIN class_members m ON m.class_id = a.class_id JOIN users u ON u.id = m.student_id
       WHERE ${LIVE} AND a.due_at > ? AND a.due_at <= ?
         AND NOT EXISTS (SELECT 1 FROM assignment_done d WHERE d.assignment_id = a.id AND d.student_id = u.id)`
    )
      .bind(T, T + 36 * 3600_000)
      .all();
    for (const r of results) {
      const u = { id: r.uid, name: r.name, email: r.email, lang: r.lang, role: r.role, email_reminders: r.email_reminders, deleted_at: r.deleted_at, blocked_at: r.blocked_at };
      if (await app(u.id, 'due', r.id, 'assignment', `Due soon: ${r.title}`, `${r.title} for ${r.cls} is due on ${dayText(r.due_at, false)}. You have not handed it in yet.`, { assignmentId: r.id, dueAt: r.due_at })) out.due += 1;
      await mail(u, 'work_due', MAIL.workDue({ title: r.title, cls: r.cls, dueAt: r.due_at }), { ref: r.id, reminder: true });
    }
  }

  // 2. full access ending in 3 days, or just ended (only while charges are on)
  if (paywallOn(env)) {
    const roles = PAYING_ROLES.map(() => '?').join(', ');
    const { results } = await env.DB.prepare(`SELECT u.* FROM users u WHERE ${LIVE} AND u.role IN (${roles})`).bind(...PAYING_ROLES).all();
    for (const u of results) {
      const end = accessEnd(u);
      if (end > T && end <= T + 3 * DAY) {
        const days = Math.max(1, daysTo(end, T));
        if (await app(u.id, 'access_ending', end, 'payment', `Your full access ends in ${days} day${days > 1 ? 's' : ''}`, `Your full access ends on ${dayText(end, false)}. Your progress stays saved.`)) out.accessEnding += 1;
        await mail(u, 'access_ending', withPay(u.id, null, (pay) => MAIL.accessEnding({ days, until: end, pay })), { ref: String(end), reminder: true });
        for (const p of u.role === 'student' ? await parentsOf(u.id) : []) {
          await app(p.id, 'child_access_ending', `${u.id}:${end}`, 'payment', `${firstOf(u.name)}'s access ends in ${days} day${days > 1 ? 's' : ''}`, `Pay for ${firstOf(u.name)} from Home so they keep learning.`, { payFor: u.id });
          await mail(p, 'child_access_ending', withPay(p.id, u.id, (pay) => MAIL.childAccessEnding({ child: firstOf(u.name), days, until: end, pay })), { ref: `${u.id}:${end}`, reminder: true });
        }
      } else if (end <= T && end > T - 2 * DAY) {
        if (await app(u.id, 'access_ended', end, 'payment', 'Your full access has ended', `Your full access ended on ${dayText(end, false)}. Your progress is saved.`)) out.accessEnded += 1;
        await mail(u, 'access_ended', withPay(u.id, null, (pay) => MAIL.accessEnded({ until: end, pay })), { ref: String(end), reminder: true });
        for (const p of u.role === 'student' ? await parentsOf(u.id) : []) {
          await app(p.id, 'child_access_ended', `${u.id}:${end}`, 'payment', `${firstOf(u.name)}'s access has ended`, `Pay for ${firstOf(u.name)} from Home so they keep learning. Their progress is saved.`, { payFor: u.id });
          await mail(p, 'child_access_ended', withPay(p.id, u.id, (pay) => MAIL.childAccessEnded({ child: firstOf(u.name), until: end, pay })), { ref: `${u.id}:${end}`, reminder: true });
        }
      }
    }
  }

  // 3. the GCE countdown
  const step = gceStep(gceDays, gce.exact);
  if (step) {
    const ref = `${gce.date}:${step}`;
    const when = gce.exact ? `in ${gceDays} day${gceDays > 1 ? 's' : ''}` : `in about ${gceDays} days`;
    const { results } = await env.DB.prepare(`SELECT u.* FROM users u WHERE ${LIVE} AND u.role = 'student' AND u.exam_year = ?`).bind(gce.year).all();
    for (const u of results) {
      if (await app(u.id, 'gce', ref, 'exam', `The GCE starts ${when}`, gceDays > 29 ? 'Make a plan: one subject a day, past papers at the weekend.' : gceDays > 6 ? 'Focus on past papers and the topics where your scores are lowest.' : 'Go over your summaries, sleep well, and check your timetable and exam centre.')) out.gce += 1;
      await mail(u, 'gce', MAIL.gce({ days: gceDays, exact: gce.exact }), { ref, reminder: true });
      const { results: parents } = await env.DB.prepare(`SELECT u.* FROM parent_links l JOIN users u ON u.id = l.parent_id WHERE l.student_id = ? AND ${LIVE}`).bind(u.id).all();
      for (const p of parents) {
        const child = firstName(u.name);
        if (await app(p.id, 'gce_parent', `${u.id}:${ref}`, 'parent', `${child}'s GCE starts ${when}`, 'Encourage a little revision every day. You can follow their revision time and scores here.', { studentId: u.id })) out.gceParents += 1;
        await mail(p, 'gce_parent', MAIL.gceParent({ days: gceDays, exact: gce.exact, child }), { ref: `${u.id}:${ref}`, reminder: true });
      }
    }
  }

  // 4. a linked child who has not revised for 3 or 7 days
  {
    const { results } = await env.DB.prepare(
      `SELECT u.*, s.id AS child_id, s.name AS child_name, s.created_at AS child_created, p.last_active
       FROM parent_links l JOIN users u ON u.id = l.parent_id JOIN users s ON s.id = l.student_id AND s.deleted_at IS NULL
       LEFT JOIN progress p ON p.user_id = s.id
       WHERE ${LIVE}`
    ).all();
    for (const r of results) {
      const since = r.last_active || r.child_created;
      const d = Math.floor((T - since) / DAY);
      const kind = d >= 7 && d < 30 ? 'child7' : d >= 3 && d < 7 ? 'child3' : null;
      if (!kind) continue;
      const ref = `${r.child_id}:${kind}:${Math.floor(since / DAY)}`;
      const child = firstName(r.child_name);
      if (await app(r.id, 'child_idle', ref, 'parent', `${child} has not revised for ${d} days`, `${child} has not studied on Klass8 since ${dayText(since, false)}. A short session today helps keep exam preparation on track.`, { studentId: r.child_id })) out.childIdle += 1;
      await mail(r, 'child_idle', MAIL.childInactive({ child, days: d, since }), { ref, reminder: true });
    }
  }

  // 5. not seen for 7, 21 or 45 days (email: they are not in the app to see a notification)
  {
    const { results } = await env.DB.prepare(
      `SELECT u.*, p.last_active FROM users u LEFT JOIN progress p ON p.user_id = u.id
       WHERE ${LIVE} AND u.email IS NOT NULL AND u.email_reminders = 1`
    ).all();
    for (const u of results) {
      const seen = Math.max(u.last_seen_at || 0, u.last_active || 0, u.created_at || 0);
      const d = Math.floor((T - seen) / DAY);
      const kind = d >= 45 && d < 120 ? 'idle45' : d >= 21 && d < 45 ? 'idle21' : d >= 7 && d < 21 ? 'idle7' : null;
      if (!kind) continue;
      const examSoon = u.role === 'student' && Number(u.exam_year) === gce.year && gceDays > 0 && gceDays <= 150 ? gceDays : null;
      if (await mail(u, kind, MAIL.inactive({ days: d, role: u.role, gceDays: examSoon }), { ref: `${kind}:${Math.floor(seen / DAY)}`, reminder: true })) out.idle += 1;
    }
  }

  const week = weekOf(T);
  // 6. the weekly summaries: parents on Friday, teachers on Monday
  if (camDay(T) === 5) {
    const { results } = await env.DB.prepare(
      `SELECT u.*, s.name AS child_name, p.minutes_week, p.streak, p.mastery, p.last_active
       FROM parent_links l JOIN users u ON u.id = l.parent_id JOIN users s ON s.id = l.student_id AND s.deleted_at IS NULL
       LEFT JOIN progress p ON p.user_id = s.id
       WHERE ${LIVE} AND u.email IS NOT NULL ORDER BY u.id, s.name`
    ).all();
    const byParent = new Map();
    for (const r of results) {
      if (!byParent.has(r.id)) byParent.set(r.id, { user: r, children: [] });
      const fresh = r.last_active && T - r.last_active < 7 * DAY;
      byParent.get(r.id).children.push({ first: firstName(r.child_name), minutes: fresh ? r.minutes_week || 0 : 0, streak: fresh ? r.streak || 0 : 0, mastery: r.mastery || 0 });
    }
    for (const { user, children } of byParent.values()) {
      if (await mail(user, 'parent_weekly', MAIL.parentWeekly({ children }), { ref: week, reminder: true })) out.parentWeekly += 1;
    }
  }
  if (camDay(T) === 1) {
    const { results } = await env.DB.prepare(
      `SELECT u.*, c.id AS class_id, c.name AS class_name,
         (SELECT COUNT(*) FROM class_members m WHERE m.class_id = c.id) AS members,
         (SELECT COUNT(*) FROM class_members m JOIN progress p ON p.user_id = m.student_id WHERE m.class_id = c.id AND p.last_active > ?) AS active,
         (SELECT COUNT(*) FROM assignments a JOIN class_members m ON m.class_id = a.class_id
            WHERE a.class_id = c.id AND a.due_at > ? AND a.due_at <= ?
              AND NOT EXISTS (SELECT 1 FROM assignment_done d WHERE d.assignment_id = a.id AND d.student_id = m.student_id)) AS missing
       FROM classes c JOIN users u ON u.id = c.teacher_id
       WHERE ${LIVE} AND u.email IS NOT NULL ORDER BY u.id, c.name`
    )
      .bind(T - 7 * DAY, T - 7 * DAY, T)
      .all();
    const byTeacher = new Map();
    for (const r of results) {
      if (!r.members) continue;
      if (!byTeacher.has(r.id)) byTeacher.set(r.id, { user: r, classes: [] });
      byTeacher.get(r.id).classes.push({ name: r.class_name, members: r.members, active: r.active, missing: r.missing });
    }
    for (const { user, classes } of byTeacher.values()) {
      if (await mail(user, 'teacher_weekly', MAIL.teacherWeekly({ classes }), { ref: week, reminder: true })) out.teacherWeekly += 1;
    }
  }

  // 7. Thursday: revising this week, but well behind the study goal
  if (camDay(T) === 4) {
    const { results } = await env.DB.prepare(
      `SELECT u.*, p.minutes_week, p.last_active FROM users u JOIN progress p ON p.user_id = u.id
       WHERE ${LIVE} AND u.role = 'student' AND p.last_active > ?`
    )
      .bind(T - 7 * DAY)
      .all();
    for (const u of results) {
      const goal = Number(u.daily_minutes) || 0;
      const done = Number(u.minutes_week) || 0;
      if (!goal || done >= goal * 4 * 0.4) continue; // Monday to Thursday, less than 40% of the plan
      if (await app(u.id, 'goal', week, 'study', 'Keep your study plan on track', `You have studied ${done} minutes this week; your plan is ${goal} minutes a day. Two short sessions before Sunday put you back on track.`)) out.goal += 1;
      await mail(u, 'goal', MAIL.goalBehind({ done, goal }), { ref: week, reminder: true });
    }
  }

  await saveSettings(env, { reminders_last_run: JSON.stringify({ at: T, ...out }) }, 'reminders').catch(() => {});
  return out;
}
