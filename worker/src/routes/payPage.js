// The payment page (klass8.com/pay, website/src/pay.html): "Pay now" in the
// app opens it in the phone's browser with a private link, so the person does
// not log in again. They choose a plan, type a mobile money number and approve
// on their phone; the app opens by itself.
// A link can only pay for its account and see what the page shows: first name,
// the account's own phone number, the children linked to a parent, the prices.
import { HttpError, clientIp, limit, now, ok, readJson } from '../lib/http.js';
import { PAYING_ROLES, accessEnd, isPro, paywallOn, requireUser, trialUntil } from '../lib/auth.js';
import { randomToken, sha256 } from '../lib/crypto.js';
import { firstName } from '../lib/mailer.js';
import { paymentsConfigured } from '../lib/providers.js';
import { currentPlans } from '../lib/settings.js';
import { paymentState, startPayment } from './billing.js';

const DAY = 86_400_000;
const PAGE = 'https://klass8.com/pay';

// A new link for an account (3 days from the app, longer from an email).
export async function makePayLink(env, userId, { forId = null, days = 3 } = {}) {
  const token = randomToken(18);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pay_links WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO pay_links (token_hash, user_id, for_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256(token), userId, forId, now(), now() + days * DAY),
  ]);
  // after the #: browsers never send it to a server, so it is in no log
  return `${env.PAY_PAGE_URL || PAGE}#${token}`;
}

const childrenOf = async (env, user) =>
  ['parent', 'teacher'].includes(user.role)
    ? (await env.DB.prepare('SELECT u.id, u.name, u.role, u.created_at, u.pro_until, u.is_admin FROM parent_links l JOIN users u ON u.id = l.student_id WHERE l.parent_id = ? AND u.deleted_at IS NULL ORDER BY u.name LIMIT 30').bind(user.id).all()).results
    : [];

// { for?: a linked child's id } → { url }
export async function payLink(request, env) {
  const user = await requireUser(request, env);
  await limit(env.WRITE_LIMITER, `paylink:${user.id}`, 'Please wait a moment before trying again.');
  const b = await readJson(request);
  const kid = typeof b.for === 'string' ? (await childrenOf(env, user)).find((k) => k.id === b.for) : null;
  return ok({ url: await makePayLink(env, user.id, { forId: kid?.id || null }) });
}

// The account a link belongs to.
async function linked(request, env) {
  const b = await readJson(request);
  const t = typeof b.t === 'string' && /^[A-Za-z0-9_-]{20,40}$/.test(b.t) ? b.t : null;
  // counted per link: many phones share one address on the mobile networks
  await limit(env.VOICE_LIMITER, `paypage:${t || clientIp(request)}`, 'Please wait a moment, then try again.');
  const row = t && (await env.DB.prepare('SELECT * FROM pay_links WHERE token_hash = ? AND expires_at > ?').bind(await sha256(t), now()).first());
  const user = row && (await env.DB.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL AND blocked_at IS NULL').bind(row.user_id).first());
  if (!user) throw new HttpError(404, 'This payment link has ended. Open Klass8 and tap Pay now again.', 'link_ended');
  return { b, row, user };
}

const access = (u, env) => ({
  open: isPro(u, env),
  until: accessEnd(u) || null,
  free: !(u.pro_until > now()) && trialUntil(u) > now(),
});

// What the page shows when it opens.
export async function payOpen(request, env) {
  const { row, user } = await linked(request, env);
  const plans = currentPlans();
  const ph = String(user.phone || '');
  return ok({
    name: firstName(user.name),
    lang: user.lang === 'fr' ? 'fr' : 'en',
    phone: /^2376\d{8}$/.test(ph) ? ph.slice(3) : '',
    pays: paywallOn(env) && !user.is_admin && PAYING_ROLES.includes(user.role),
    open: paymentsConfigured(env),
    access: access(user, env),
    children: (await childrenOf(env, user)).map((k) => ({ id: k.id, name: firstName(k.name), first: k.id === row.for_id, ...access(k, env) })),
    plans: { month: plans.month.amount, year: plans.year.amount },
  });
}

// { t, plan: 'month' | 'year', phone, medium, for?, self? } → { payment }
export async function payStart(request, env) {
  const { b, user } = await linked(request, env);
  const plan = b.plan === 'year' ? 'year' : 'month';
  return startPayment(request, env, user, { plan, months: 1, phone: b.phone, medium: b.medium, for: b.for, self: b.self });
}

// { t, id } → { status, until }
export async function payCheck(request, env) {
  const { b, user } = await linked(request, env);
  const r = await paymentState(env, user, String(b.id || ''));
  // for children: the end of the first child paid for
  const kid = await env.DB.prepare('SELECT u.role, u.created_at, u.pro_until FROM payment_for f JOIN users u ON u.id = f.user_id WHERE f.payment_id = ? ORDER BY f.user_id = ? LIMIT 1').bind(r.payment.id, user.id).first();
  return ok({ status: r.status, until: accessEnd(kid || r.user) || null });
}
