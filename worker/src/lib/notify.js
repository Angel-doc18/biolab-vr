import { uuid } from './crypto.js';
import { now } from './http.js';
import { MAIL, emailUser } from './mailer.js';

export async function notify(env, userId, kind, title, body, data = null) {
  await env.DB.prepare(
    'INSERT INTO notifications (id, user_id, kind, title, body, data, read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  )
    .bind(uuid(), userId, kind, title.slice(0, 140), body.slice(0, 500), data ? JSON.stringify(data) : null, now())
    .run();
}

export const today = () => new Date().toISOString().slice(0, 10);

// A message from Klass8 to everyone, or to every student, parent, teacher or
// ambassador: in the app (a phone with the app open shows it within two
// minutes, the others when they open it), and by email when asked, which a
// closed phone shows at once. Emails go one by one after the answer, within
// the day's limit, to those who keep reminder emails on.
export async function tellAll(env, kind, { audience, title, body, data = null, email = false }) {
  const { results } = await env.DB.prepare("SELECT * FROM users WHERE deleted_at IS NULL AND blocked_at IS NULL AND (? = 'everyone' OR role = ?)").bind(audience, audience).all();
  const t = now();
  const json = data ? JSON.stringify(data) : null;
  for (let i = 0; i < results.length; i += 200) {
    await env.DB.batch(
      results.slice(i, i + 200).map((u) => env.DB.prepare('INSERT INTO notifications (id, user_id, kind, title, body, data, read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)').bind(uuid(), u.id, kind, title, body, json, t))
    );
  }
  const to = email ? results.filter((u) => u.email && !u.preview_of && Number(u.email_reminders) !== 0) : [];
  const sending = (async () => {
    for (const u of to) {
      await emailUser(env, u, 'announcement', MAIL.announcement({ title, body }), { ref: String(t), reminder: true });
      await new Promise((r) => setTimeout(r, env.REMINDER_PAUSE_MS != null ? Number(env.REMINDER_PAUSE_MS) : 300));
    }
  })().catch(() => {});
  return { sent: results.length, emails: to.length, sending };
}
