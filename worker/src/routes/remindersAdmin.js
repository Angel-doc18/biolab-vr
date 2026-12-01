// The CTO's reminder controls (System > AI keys and email > Reminders): the
// GCE start date the countdown uses, the most reminder emails a day, what the
// last daily run sent, and a button to run today's reminders now (each
// reminder still goes once only).
import { HttpError, now, ok, readJson } from '../lib/http.js';
import { requireAdminCan } from '../lib/adminAuth.js';
import { saveSettings, setting } from '../lib/settings.js';
import { securityEvent } from '../lib/monitor.js';
import { dailyCap, sentToday } from '../lib/mailer.js';
import { daysTo, gceInfo, runReminders } from '../lib/reminders.js';
import { mailWay } from '../lib/mail.js';

async function view(env) {
  const g = gceInfo();
  let last = null;
  try {
    last = JSON.parse(setting('reminders_last_run') || 'null');
  } catch {
    last = null;
  }
  return {
    gceDate: setting('gce_date') || null,
    gce: { date: g.date, exact: g.exact, daysLeft: daysTo(g.at, now()) },
    dailyCap: dailyCap(),
    sentToday: await sentToday(env),
    emailVia: await mailWay(env),
    lastRun: last,
  };
}

// GET /v1/admin/system/reminders
export async function getReminders(request, env) {
  await requireAdminCan(request, env, 'system');
  return ok({ reminders: await view(env) });
}

// PUT /v1/admin/system/reminders { gceDate?: 'YYYY-MM-DD' | '', dailyCap?: number }
export async function putReminders(request, env) {
  const admin = await requireAdminCan(request, env, 'system');
  const b = await readJson(request);
  const s = {};
  if (b.gceDate !== undefined) {
    const d = String(b.gceDate || '').trim();
    if (d) {
      const t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T08:00:00+01:00`) : NaN;
      if (!Number.isFinite(t) || new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) !== d) throw new HttpError(400, 'Enter the date as YYYY-MM-DD, for example 2027-05-31.', 'invalid_input');
      if (t < now() - 86_400_000 || t > now() + 2 * 365 * 86_400_000) throw new HttpError(400, 'Choose a date from today to two years ahead.', 'invalid_input');
    }
    s.gce_date = d;
  }
  if (b.dailyCap !== undefined) {
    const n = Math.round(Number(b.dailyCap));
    if (!Number.isFinite(n) || n < 10 || n > 2000) throw new HttpError(400, 'Choose between 10 and 2000 emails a day. With Gmail, stay under 450.', 'invalid_input');
    s.mail_daily_cap = String(n);
  }
  if (Object.keys(s).length) {
    await saveSettings(env, s, admin.id || 'operator');
    await securityEvent(env, 'reminder_settings', request, `${admin.name}: ${Object.entries(s).map(([k, v]) => `${k}=${v || 'cleared'}`).join(', ')}`);
  }
  return ok({ reminders: await view(env) });
}

// POST /v1/admin/system/reminders/run
export async function runNow(request, env) {
  const admin = await requireAdminCan(request, env, 'system');
  const result = await runReminders(env);
  await securityEvent(env, 'reminders_run', request, `${admin.name}: ${result.app} in the app, ${result.emails} emails`);
  return ok({ result, reminders: await view(env) });
}

// GET /v1/app/dates  (public) the GCE start date the phone's own countdown
// reminders use: { gce: { date: 'YYYY-MM-DD', exact } }.
export async function appDates() {
  const g = gceInfo();
  return new Response(JSON.stringify({ gce: { date: g.date, exact: g.exact } }), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
}
