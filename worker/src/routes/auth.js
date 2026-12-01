import { HttpError, clientIp, created, limit, now, ok, readJson } from '../lib/http.js';
import { hashPassword, randomDigits, sha256, uuid, verifyPassword, safeEqual } from '../lib/crypto.js';
import { UPDATE_MESSAGE, blockedMessage, issueSession, outdatedApp, publicUser, requireUser, revokeRefresh, rotateRefresh } from '../lib/auth.js';
import { setting } from '../lib/settings.js';
import { countAuthFailure, securityEvent } from '../lib/monitor.js';
import { applyCode, cleanCode } from '../lib/partners.js';
import { email, oneOf, password, phone, str } from '../lib/validate.js';
import { channels, messagingConfigured, sendCode } from '../lib/messaging.js';
import { mailConfigured, sendEmail, simpleEmail } from '../lib/mail.js';
import { adminLogin, adminSession } from '../lib/adminAuth.js';
import { googleClientIds, verifyGoogleToken } from '../lib/google.js';
import { MAIL, emailLater } from '../lib/mailer.js';

const GENERIC_LOGIN_ERROR = 'Phone number, email or password is incorrect.';
const OTP_TTL = 10 * 60 * 1000;

// A precomputed hash so failed logins for unknown users cost the same time.
const DUMMY = { hash: '0'.repeat(64), salt: '00112233445566778899aabbccddeeff' };

const currentApp = (request, env) => {
  if (outdatedApp(request, env)) throw new HttpError(426, UPDATE_MESSAGE, 'update_required');
};

export async function register(request, env) {
  currentApp(request, env);
  await limit(env.AUTH_LIMITER, `reg:${clientIp(request)}`, 'Too many attempts. Wait a minute and try again.');
  const body = await readJson(request);
  const name = str(body.name, 'Full name', { min: 2, max: 80 });
  const ph = phone(body.phone);
  const mail = email(body.email);
  const pw = password(body.password);
  const role = oneOf(body.role ?? 'student', 'Role', ['student', 'parent', 'teacher', 'partner']);
  const lang = oneOf(body.lang ?? 'en', 'Language', ['en', 'fr']);
  if (setting('lock_signups') === 'on') throw new HttpError(503, 'New accounts are paused for a short while. Please try again later.', 'signups_paused');
  // A promo code is checked before the account is made, so a typo can be fixed.
  const promo = body.referralCode ? cleanCode(body.referralCode) : '';
  if (promo) {
    const owner = await env.DB.prepare('SELECT id FROM users WHERE ref_code = ? AND deleted_at IS NULL AND blocked_at IS NULL AND ref_paused = 0').bind(promo).first();
    if (!owner) throw new HttpError(400, 'This promo code does not exist. Check it, or leave the box empty.', 'invalid_code');
  }

  const existing = await env.DB.prepare('SELECT id FROM users WHERE phone = ? OR (email IS NOT NULL AND email = ?)')
    .bind(ph, mail)
    .first();
  if (existing) throw new HttpError(409, 'An account already exists with this phone number or email.', 'exists');

  const { hash, salt } = await hashPassword(pw);
  const id = uuid();
  const t = now();
  await env.DB.prepare(
    `INSERT INTO users (id, role, name, phone, email, password_hash, password_salt, lang, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, role, name, ph, mail, hash, salt, lang, t, t)
    .run();
  let user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (promo) {
    try {
      await applyCode(env, user, promo);
      user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    } catch (e) {
      console.error('promo_on_signup', e?.code || e?.message);
    }
  }
  const session = await issueSession(env, user);
  return created({ user: publicUser(user, env), ...session, otpAvailable: messagingConfigured(env) });
}

export async function login(request, env) {
  currentApp(request, env);
  await limit(env.AUTH_LIMITER, `login:${clientIp(request)}`, 'Too many attempts. Wait a minute and try again.');
  const body = await readJson(request);
  const identifier = str(body.identifier, 'Phone number or email', { max: 254 });
  const pw = str(body.password, 'Password', { max: 128 });
  let user = null;
  if (identifier.includes('@')) {
    user = await env.DB.prepare('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL').bind(identifier.toLowerCase()).first();
  } else {
    let ph = null;
    try {
      ph = phone(identifier);
    } catch {
      ph = null;
    }
    if (ph) user = await env.DB.prepare('SELECT * FROM users WHERE phone = ? AND deleted_at IS NULL').bind(ph).first();
  }
  // Admin accounts sign in on this same page. They are their own accounts
  // (lib/adminAuth.js); when the details are an admin's, the answer is an admin
  // session (kind: 'admin') and the app opens the admin console. Both
  // passwords are always checked, so the answer takes as long either way.
  const adminKey = adminLogin(identifier);
  const admin = adminKey ? await env.DB.prepare('SELECT * FROM admins WHERE login = ?').bind(adminKey).first() : null;
  const adminValid = await verifyPassword(pw, admin?.password_hash || DUMMY.hash, admin?.password_salt || DUMMY.salt);
  const valid = await verifyPassword(pw, user?.password_hash || DUMMY.hash, user?.password_salt || DUMMY.salt);
  if (admin && adminValid) {
    if (admin.disabled) throw new HttpError(403, 'This account is switched off. Contact Klass8.', 'admin_disabled');
    return ok(await adminSession(env, admin, request));
  }
  if (!user || !valid) {
    countAuthFailure();
    await securityEvent(env, admin ? 'admin_login_failed' : 'login_failed', request, `${admin ? admin.login : identifier.slice(0, 60)} wrong password`);
    throw new HttpError(401, GENERIC_LOGIN_ERROR, 'invalid_credentials');
  }
  if (user.blocked_at) throw new HttpError(403, blockedMessage(user), 'account_blocked');
  if (setting('lock_logins') === 'on') throw new HttpError(503, 'Signing in is paused for a short while for maintenance. Please try again later.', 'logins_paused');
  if (setting('maintenance') === 'on') throw new HttpError(503, setting('maintenance_message') || 'Klass8 is being updated. Please try again in a few minutes.', 'maintenance');
  const session = await issueSession(env, user);
  return ok({ user: publicUser(user, env), ...session });
}

export async function refresh(request, env) {
  // 401, so an outdated app drops its session and shows the login screen.
  if (outdatedApp(request, env)) throw new HttpError(401, UPDATE_MESSAGE, 'update_required');
  await limit(env.AUTH_LIMITER, `refresh:${clientIp(request)}`);
  const body = await readJson(request);
  return ok(await rotateRefresh(env, body.refreshToken));
}

export async function logout(request, env) {
  const body = await readJson(request);
  await revokeRefresh(env, body.refreshToken);
  return ok();
}

// The channel a code is expected to arrive on, without revealing whether an account exists.
const usualChannel = (env) => (channels(env)[0] === 'whatsapp' ? 'whatsapp' : 'sms');

async function storeAndSendOtp(env, ph, purpose, lang) {
  const code = randomDigits(6);
  await env.DB.prepare(
    `INSERT INTO otp_codes (phone, purpose, code_hash, expires_at, attempts) VALUES (?, ?, ?, ?, 0)
     ON CONFLICT(phone, purpose) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0`
  )
    .bind(ph, purpose, await sha256(`${ph}:${code}`), now() + OTP_TTL)
    .run();
  return sendCode(env, ph, code, lang);
}

async function checkOtp(env, ph, purpose, code) {
  if (!/^\d{6}$/.test(String(code || ''))) throw new HttpError(400, 'Enter the 6 digit code.', 'invalid_input');
  const row = await env.DB.prepare('SELECT * FROM otp_codes WHERE phone = ? AND purpose = ?').bind(ph, purpose).first();
  if (!row || row.expires_at < now() || row.attempts >= 5) {
    throw new HttpError(400, 'This code has expired. Request a new one.', 'otp_expired');
  }
  const matches = safeEqual(row.code_hash, await sha256(`${ph}:${code}`));
  if (!matches) {
    await env.DB.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ? AND purpose = ?').bind(ph, purpose).run();
    throw new HttpError(400, 'That code is not correct.', 'otp_invalid');
  }
  await env.DB.prepare('DELETE FROM otp_codes WHERE phone = ? AND purpose = ?').bind(ph, purpose).run();
}

// Sends a verification code to the logged-in user's own phone.
export async function sendVerifyOtp(request, env) {
  const user = await requireUser(request, env);
  if (String(user.phone).startsWith('g:')) throw new HttpError(400, 'Add your phone number in Settings first.', 'no_phone');
  await limit(env.OTP_LIMITER, `otp:${user.phone}`, 'Please wait a minute before requesting another code.');
  const channel = await storeAndSendOtp(env, user.phone, 'verify', user.lang);
  return ok({ sentTo: user.phone.slice(0, 5) + '••••' + user.phone.slice(-2), channel });
}

export async function verifyOtp(request, env) {
  const user = await requireUser(request, env);
  const body = await readJson(request);
  await checkOtp(env, user.phone, 'verify', body.code);
  await env.DB.prepare('UPDATE users SET phone_verified = 1, updated_at = ? WHERE id = ?').bind(now(), user.id).run();
  return ok({ verified: true });
}

// Password reset: the response is identical whether or not the account exists.
// A reset code by email (Brevo): kept in otp_codes under 'email:<address>'.
async function storeAndSendEmailOtp(env, em, user) {
  const code = randomDigits(6);
  const key = `email:${em}`;
  await env.DB.prepare(
    `INSERT INTO otp_codes (phone, purpose, code_hash, expires_at, attempts) VALUES (?, ?, ?, ?, 0)
     ON CONFLICT(phone, purpose) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0`
  )
    .bind(key, 'reset', await sha256(`${key}:${code}`), now() + OTP_TTL)
    .run();
  const fr = user.lang === 'fr';
  const first = String(user.name || '').split(' ')[0];
  const m = simpleEmail({
    title: fr ? 'Votre code Klass8' : 'Your Klass8 code',
    lines: fr
      ? [`Bonjour ${first},`, 'Utilisez ce code pour choisir un nouveau mot de passe. Il est valable 10 minutes.', 'Si vous ne l’avez pas demandé, ignorez cet e-mail : votre mot de passe ne change pas.']
      : [`Hello ${first},`, 'Use this code to choose a new password. It works for 10 minutes.', 'If you did not ask for it, you can ignore this email: your password stays the same.'],
    code,
  });
  await sendEmail(env, { to: em, toName: user.name, subject: fr ? 'Code pour votre mot de passe Klass8' : 'Your Klass8 password code', html: m.html, text: m.text });
}

export async function forgotPassword(request, env) {
  await limit(env.AUTH_LIMITER, `forgot:${clientIp(request)}`, 'Too many attempts. Wait a minute and try again.');
  const body = await readJson(request);
  if (body.email) {
    const em = email(body.email, 'Email', { optional: false });
    if (!(await mailConfigured(env))) throw new HttpError(503, 'Password reset by email is not available yet. Contact support.', 'mail_unavailable');
    await limit(env.OTP_LIMITER, `otp:email:${em}`, 'Please wait a minute before requesting another code.');
    const user = await env.DB.prepare('SELECT id, name, lang FROM users WHERE email = ? AND deleted_at IS NULL').bind(em).first();
    if (user) {
      try {
        await storeAndSendEmailOtp(env, em, user);
      } catch (e) {
        console.error('reset_email_failed', e?.code || e?.message);
      }
    }
    return ok({ sent: true, channel: 'email' });
  }
  const ph = phone(body.phone);
  if (!messagingConfigured(env)) {
    if (await mailConfigured(env)) throw new HttpError(503, 'Codes by SMS are not available yet. Use the email address on your account instead.', 'use_email');
    throw new HttpError(503, 'Password reset by code is not available yet. Contact support.', 'messaging_unavailable');
  }
  await limit(env.OTP_LIMITER, `otp:${ph}`, 'Please wait a minute before requesting another code.');
  const user = await env.DB.prepare('SELECT id, lang FROM users WHERE phone = ? AND deleted_at IS NULL').bind(ph).first();
  if (user) {
    try {
      await storeAndSendOtp(env, ph, 'reset', user.lang);
    } catch (e) {
      // Same answer either way; delivery problems are logged, not revealed.
      console.error('reset_code_failed', e?.code || e?.message);
    }
  }
  return ok({ sent: true, channel: usualChannel(env) });
}

export async function resetPassword(request, env) {
  await limit(env.AUTH_LIMITER, `reset:${clientIp(request)}`, 'Too many attempts. Wait a minute and try again.');
  const body = await readJson(request);
  const pw = password(body.password);
  let user;
  if (body.email) {
    const em = email(body.email, 'Email', { optional: false });
    await checkOtp(env, `email:${em}`, 'reset', body.code);
    user = await env.DB.prepare('SELECT id FROM users WHERE email = ? AND deleted_at IS NULL').bind(em).first();
  } else {
    const ph = phone(body.phone);
    await checkOtp(env, ph, 'reset', body.code);
    user = await env.DB.prepare('SELECT id FROM users WHERE phone = ? AND deleted_at IS NULL').bind(ph).first();
  }
  if (!user) throw new HttpError(400, 'This code has expired. Request a new one.', 'otp_expired');
  const { hash, salt } = await hashPassword(pw);
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET password_hash = ?, password_salt = ?, ${body.email ? '' : 'phone_verified = 1, '}updated_at = ? WHERE id = ?`).bind(hash, salt, now(), user.id),
    env.DB.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?').bind(user.id),
  ]);
  emailLater(env, user.id, 'password_changed', MAIL.passwordChanged(now()));
  return ok({ reset: true });
}

export async function changePassword(request, env) {
  const user = await requireUser(request, env);
  const body = await readJson(request);
  const current = str(body.currentPassword, 'Current password', { max: 128 });
  if (!(await verifyPassword(current, user.password_hash, user.password_salt))) {
    throw new HttpError(400, 'Your current password is not correct.', 'invalid_credentials');
  }
  const { hash, salt } = await hashPassword(password(body.newPassword));
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?').bind(hash, salt, now(), user.id),
    env.DB.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?').bind(user.id),
  ]);
  emailLater(env, user, 'password_changed', MAIL.passwordChanged(now()));
  const session = await issueSession(env, user);
  return ok(session);
}

// ---------- Google ----------
// GET /v1/auth/recovery: how a forgotten password can be reset right now:
// by email once the CTO has set up Brevo and a sender, by phone once SMS or
// WhatsApp codes are set up. The app shows "Forgot password?" when one works.
export async function recoveryOptions(request, env) {
  return ok({ email: await mailConfigured(env), phone: messagingConfigured(env) });
}

// GET /v1/auth/google/config: the public Client ID, or null while Google
// sign-in is not set up (the app then hides the button).
export async function googleConfig(request, env) {
  return ok({ clientId: googleClientIds(env)[0] || null });
}

// The account for a Google user: the one linked to this Google account, or
// the one with the same verified email (linked now), or a new one.
async function googleAccount(env, request, g, { role, lang, referralCode }) {
  let user = await env.DB.prepare('SELECT * FROM users WHERE google_sub = ? AND deleted_at IS NULL').bind(g.sub).first();
  if (!user) {
    user = await env.DB.prepare('SELECT * FROM users WHERE email = ? AND deleted_at IS NULL').bind(g.email).first();
    if (user) {
      await env.DB.prepare('UPDATE users SET google_sub = ?, updated_at = ? WHERE id = ?').bind(g.sub, now(), user.id).run();
      await securityEvent(env, 'google_linked', request, `${user.id} linked to Google`);
    }
  }
  if (user) return { user, created: false };
  if (setting('lock_signups') === 'on') throw new HttpError(503, 'New accounts are paused for a short while. Please try again later.', 'signups_paused');
  const promo = referralCode ? cleanCode(referralCode) : '';
  // A Google account has no password: an unusable one is kept, so signing in
  // with a password works only after the person sets one (forgot password).
  const { hash, salt } = await hashPassword(`${uuid()}${uuid()}`);
  const id = uuid();
  const t = now();
  await env.DB.prepare(
    `INSERT INTO users (id, role, name, phone, email, password_hash, password_salt, lang, google_sub, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(id, role, g.name, `g:${g.sub}`, g.email, hash, salt, lang, g.sub, t, t)
    .run();
  user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (promo) {
    try {
      await applyCode(env, user, promo);
      user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    } catch (e) {
      console.error('promo_on_google_signup', e?.code || e?.message);
    }
  }
  return { user, created: true };
}

// POST /v1/auth/google { credential, role?, lang?, referralCode?, challenge? }
// credential: the ID token from "Sign in with Google". On the web the answer
// is a session; from the phone app's sign-in page (challenge set) it is a
// one-time code the app exchanges for its session.
export async function googleSignIn(request, env) {
  currentApp(request, env);
  await limit(env.AUTH_LIMITER, `google:${clientIp(request)}`, 'Too many attempts. Wait a minute and try again.');
  const b = await readJson(request);
  const g = await verifyGoogleToken(env, str(b.credential, 'Google sign-in', { max: 4096 }));
  // the one-time value the sign-in page put in Google's request: no replayed tokens
  if (b.nonce && g.nonce !== String(b.nonce)) throw new HttpError(401, 'Google sign-in could not be checked. Try again.', 'google_invalid');
  const role = oneOf(b.role ?? 'student', 'Role', ['student', 'parent', 'teacher', 'partner']);
  const lang = oneOf(b.lang ?? 'en', 'Language', ['en', 'fr']);
  const { user, created: isNew } = await googleAccount(env, request, g, { role, lang, referralCode: b.referralCode });
  if (user.blocked_at) throw new HttpError(403, blockedMessage(user), 'account_blocked');
  if (setting('lock_logins') === 'on') throw new HttpError(503, 'Signing in is paused for a short while for maintenance. Please try again later.', 'logins_paused');
  if (b.challenge) {
    const challenge = str(b.challenge, 'Challenge', { min: 43, max: 128 });
    const code = `${uuid()}${uuid()}`.replace(/-/g, '');
    await env.DB.prepare('DELETE FROM oauth_codes WHERE expires_at < ?').bind(now()).run();
    await env.DB.prepare('INSERT INTO oauth_codes (code, user_id, challenge, created, expires_at) VALUES (?, ?, ?, ?, ?)').bind(code, user.id, challenge, isNew ? 1 : 0, now() + 120_000).run();
    return ok({ code });
  }
  const session = await issueSession(env, user);
  return (isNew ? created : ok)({ user: publicUser(user, env), ...session, created: isNew });
}

// POST /v1/auth/google/exchange { code, verifier }: the phone app's session,
// for the code its sign-in page received (once, within two minutes, and only
// with the secret whose hash the app sent at the start).
export async function googleExchange(request, env) {
  currentApp(request, env);
  await limit(env.AUTH_LIMITER, `google:${clientIp(request)}`, 'Too many attempts. Wait a minute and try again.');
  const b = await readJson(request);
  const code = str(b.code, 'Code', { max: 128 });
  const verifier = str(b.verifier, 'Verifier', { min: 43, max: 128 });
  const row = await env.DB.prepare('SELECT * FROM oauth_codes WHERE code = ?').bind(code).first();
  await env.DB.prepare('DELETE FROM oauth_codes WHERE code = ?').bind(code).run();
  const expect = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
  if (!row || row.expires_at < now() || !safeEqual(expect, row.challenge)) throw new HttpError(401, 'The Google sign-in has expired. Try again.', 'google_expired');
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').bind(row.user_id).first();
  if (!user) throw new HttpError(401, 'The Google sign-in has expired. Try again.', 'google_expired');
  const session = await issueSession(env, user);
  return ok({ user: publicUser(user, env), ...session, created: Boolean(row.created) });
}
