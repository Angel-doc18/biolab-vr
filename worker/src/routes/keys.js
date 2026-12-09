// The CTO's keys: the AI keys (Groq x10, Gemini x5, Mistral x4) and the email senders (Gmail, Brevo), set, replaced
// ("rotated"), tested and removed from System in the app. Only the CTO (or the
// operator token) may use these. A key is checked with its provider before it is
// saved and is never sent back in full.
import { HttpError, ok, readJson } from '../lib/http.js';
import { requireAdminCan } from '../lib/adminAuth.js';
import { email as emailField, str } from '../lib/validate.js';
import { saveSettings, setting } from '../lib/settings.js';
import { hint, setSecret } from '../lib/secrets.js';
import { PROVIDERS, SLOTS, forgetHealth, keyOf, slotHealth, testKey, usageToday } from '../lib/llm.js';
import { brevoKey, checkBrevoKey, checkGmail, cleanAppPassword, gmailPassword, gmailUser, looksLikeAppPassword, mailFrom, mailWay, sendEmail, simpleEmail } from '../lib/mail.js';
import { securityEvent } from '../lib/monitor.js';

const slotOf = (id) => {
  const s = SLOTS.find((x) => x.id === id);
  if (!s) throw new HttpError(404, 'Unknown key.', 'not_found');
  return s;
};

async function slotView(env, slot, usage) {
  const { value, from } = await keyOf(env, slot);
  const today = (usage || (await usageToday(env)))[slot.id] || null;
  const h = slotHealth(slot.id);
  // used up for the day or refused, even if the server restarted since
  const out = !h.resting && today?.usedUpUntil ? { resting: true, restUntil: today.usedUpUntil, reason: today.reason } : {};
  return { id: slot.id, label: slot.label, provider: slot.provider, providerName: PROVIDERS[slot.provider].name, set: Boolean(value), from, hint: hint(value), ...h, ...out, today };
}

// GET /v1/admin/system/ai-keys
export async function listAiKeys(request, env) {
  await requireAdminCan(request, env, 'system');
  const usage = await usageToday(env);
  return ok({ keys: await Promise.all(SLOTS.map((s) => slotView(env, s, usage))) });
}

// PUT /v1/admin/system/ai-keys/:slot { key }  (an empty key removes the one set in the app)
export async function putAiKey(request, env, id) {
  const admin = await requireAdminCan(request, env, 'system');
  const slot = slotOf(id);
  const b = await readJson(request);
  // No format rule: providers change their key formats, so the only judge of a
  // key is the provider itself (testKey below). Spaces and line breaks picked
  // up when copying are dropped.
  const key = String(b.key || '').replace(/\s+/g, '');
  let test = null;
  if (key) {
    if (key.length > 1000) throw new HttpError(400, 'That is too long to be an API key. Copy only the key itself.', 'invalid_input');
    // the same key twice gives no extra allowance
    for (const other of SLOTS) {
      if (other.id !== slot.id && (await keyOf(env, other)).value === key) throw new HttpError(400, `This key is already saved in ${other.label}. Each place needs a different key (a new key from another account gives more free requests).`, 'invalid_input');
    }
    test = await testKey(env, slot, key);
    if (!test.ok && test.definite) {
      await securityEvent(env, 'ai_key', request, `${admin.name}: ${slot.label} refused (${test.error.slice(0, 120)})`);
      throw new HttpError(400, `${test.error} The key was not saved.`, 'key_refused');
    }
  }
  await setSecret(env, `ai_${slot.id}`, key, admin.id || 'operator');
  forgetHealth(env, slot.id);
  await securityEvent(env, 'ai_key', request, `${admin.name}: ${slot.label} ${key ? `set (${hint(key)})` : 'removed from the app'}`);
  return ok({ key: await slotView(env, slot), test });
}

// POST /v1/admin/system/ai-keys/:slot/test
export async function testAiKey(request, env, id) {
  await requireAdminCan(request, env, 'system');
  const slot = slotOf(id);
  const { value } = await keyOf(env, slot);
  if (!value) throw new HttpError(400, 'No key is set here yet.', 'invalid_input');
  const t = await testKey(env, slot, value);
  if (t.ok) forgetHealth(env, slot.id);
  return ok({ test: t, key: await slotView(env, slot) });
}

async function emailView(env) {
  const { value, from } = await brevoKey(env);
  const sender = mailFrom(env);
  const gUser = gmailUser(env);
  const gPass = await gmailPassword(env);
  const brevoReady = Boolean(value && sender.email);
  const gmailReady = Boolean(gUser && gPass.value);
  return {
    // Brevo (the fields the app already reads)
    set: Boolean(value),
    from,
    hint: hint(value),
    senderEmail: sender.email || null,
    senderName: sender.name,
    brevoReady,
    // Gmail
    gmail: { address: gUser || null, set: Boolean(gPass.value), from: gPass.from, hint: hint(gPass.value), ready: gmailReady },
    // what password reset emails use first
    via: await mailWay(env),
    ready: brevoReady || gmailReady,
  };
}

// GET /v1/admin/system/email
export async function getEmailSettings(request, env) {
  await requireAdminCan(request, env, 'system');
  return ok({ email: await emailView(env) });
}

// PUT /v1/admin/system/email { apiKey?, senderEmail?, senderName? }
export async function putEmailSettings(request, env) {
  const admin = await requireAdminCan(request, env, 'system');
  const b = await readJson(request);
  const changes = [];
  if (b.apiKey !== undefined) {
    const key = String(b.apiKey || '').trim();
    if (key) {
      const c = await checkBrevoKey(key);
      if (!c.ok) throw new HttpError(400, `${c.error} The key was not saved.`, 'key_refused');
    }
    await setSecret(env, 'brevo', key, admin.id || 'operator');
    changes.push(key ? `key set (${hint(key)})` : 'key removed');
  }
  const s = {};
  if (b.senderEmail !== undefined) s.mail_from = b.senderEmail ? emailField(b.senderEmail, 'Sender email', { optional: false }) : '';
  if (b.senderName !== undefined) s.mail_from_name = str(b.senderName, 'Sender name', { max: 60, optional: true }) || '';
  if (Object.keys(s).length) {
    await saveSettings(env, s, admin.id || 'operator');
    changes.push('sender changed');
  }
  if (changes.length) await securityEvent(env, 'email_settings', request, `${admin.name}: ${changes.join(', ')}`);
  return ok({ email: await emailView(env) });
}

// PUT /v1/admin/system/email/gmail { address, appPassword }
// Checked with Google before it is saved. An empty address removes Gmail.
export async function putGmailSettings(request, env) {
  const admin = await requireAdminCan(request, env, 'system');
  const b = await readJson(request);
  const address = String(b.address || '').trim().toLowerCase();
  if (!address) {
    await saveSettings(env, { gmail_user: '' }, admin.id || 'operator');
    await setSecret(env, 'gmail', '', admin.id || 'operator');
    await securityEvent(env, 'email_settings', request, `${admin.name}: Gmail removed`);
    return ok({ email: await emailView(env) });
  }
  const user = emailField(address, 'Gmail address', { optional: false });
  // a new app password, or the one already saved (when only the address changes)
  const typed = cleanAppPassword(b.appPassword);
  const pass = typed || (await gmailPassword(env)).value;
  if (!pass) throw new HttpError(400, 'Enter the app password Google gave you (16 letters).', 'invalid_input');
  if (typed && !looksLikeAppPassword(typed)) throw new HttpError(400, 'An app password is 16 letters (Google shows it in four groups of four). Your normal Gmail password does not work here.', 'invalid_input');
  const c = await checkGmail(env, user, pass);
  if (!c.ok) throw new HttpError(400, `${c.error} Nothing was saved.`, 'key_refused');
  await saveSettings(env, { gmail_user: user }, admin.id || 'operator');
  if (typed) await setSecret(env, 'gmail', typed, admin.id || 'operator');
  await securityEvent(env, 'email_settings', request, `${admin.name}: Gmail set (${user}${typed ? `, app password ${hint(typed)}` : ''})`);
  return ok({ email: await emailView(env) });
}

// POST /v1/admin/system/email/test { to }
export async function testEmail(request, env) {
  await requireAdminCan(request, env, 'system');
  const b = await readJson(request);
  const to = emailField(b.to, 'Email address', { optional: false });
  const way = await mailWay(env);
  const name = way === 'gmail' ? `Gmail (${gmailUser(env)})` : 'Brevo';
  const m = simpleEmail({ title: 'Klass8 email works', lines: [`This test message was sent from the CTO page of Klass8 through ${name}. Password reset codes will arrive the same way.`] });
  try {
    const went = await sendEmail(env, { to, subject: 'Klass8: test email', html: m.html, text: m.text });
    return ok({ sent: true, via: went });
  } catch (e) {
    // the CTO sees why, not just "could not be sent"
    if (e.reason) throw new HttpError(e.status || 502, `The test email was not sent. ${e.reason}`, e.code || 'mail_failed');
    throw e;
  }
}

// ---------- Google sign-in ----------
// The Google Client ID ("Web application" OAuth client) that "Sign in with
// Google" uses. It is public (it is in every web page that shows the button),
// so it is stored as a plain setting.
const googleView = (env) => ({ clientId: setting('google_client_id') || env.GOOGLE_CLIENT_ID || null, from: setting('google_client_id') ? 'app' : env.GOOGLE_CLIENT_ID ? 'server' : null });

// GET /v1/admin/system/google
export async function getGoogleSettings(request, env) {
  await requireAdminCan(request, env, 'system');
  return ok({ google: googleView(env) });
}

// PUT /v1/admin/system/google { clientId }  (empty turns Google sign-in off)
export async function putGoogleSettings(request, env) {
  const admin = await requireAdminCan(request, env, 'system');
  const b = await readJson(request);
  const id = String(b.clientId || '').trim();
  if (id && !/^\d{6,20}-[a-z0-9]{20,40}\.apps\.googleusercontent\.com$/.test(id)) throw new HttpError(400, 'That is not a Google Client ID. It looks like 1234567890-abc123def456.apps.googleusercontent.com (Google Cloud, Credentials, your Web application client).', 'invalid_input');
  await saveSettings(env, { google_client_id: id }, admin.id || 'operator');
  await securityEvent(env, 'google_settings', request, `${admin.name}: Google sign-in ${id ? 'set' : 'turned off'}`);
  return ok({ google: googleView(env) });
}
