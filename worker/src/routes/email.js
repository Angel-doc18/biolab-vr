// The link at the bottom of every reminder email: turns reminder emails off
// for that account, with no sign-in (the link carries a signature only Klass8
// can make). GET shows a small page; POST is the one-click unsubscribe that
// email apps send (List-Unsubscribe-Post). Emails about the account itself
// (payments, security) still go. They can be turned on again in Settings.
import { now } from '../lib/http.js';
import { unsubscribeOk } from '../lib/mailer.js';

const page = (title, text, fr) => `<!doctype html><html lang="${fr ? 'fr' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f3f5fa;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#101b36;padding:24px 16px;box-sizing:border-box}
main{max-width:420px;background:#fff;border:1px solid #e3e8f2;border-radius:16px;padding:28px 24px}.b{font-size:26px;font-weight:800;color:#02287b}.b span{color:#fbac02}
h1{font-size:20px;color:#02287b;margin:16px 0 8px}p{line-height:1.55;color:#4e5b77;margin:0 0 12px}a{color:#02287b;font-weight:700}</style></head>
<body><main><div class="b">Klass<span>8</span></div><h1>${title}</h1><p>${text}</p><p><a href="https://klass8.com/app/">${fr ? 'Ouvrir Klass8' : 'Open Klass8'}</a></p></main></body></html>`;

async function turnOff(request, env) {
  const url = new URL(request.url);
  const id = url.searchParams.get('u') || '';
  const t = url.searchParams.get('t') || '';
  if (!(await unsubscribeOk(env, id, t))) return null;
  const u = await env.DB.prepare('SELECT id, lang FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  await env.DB.prepare('UPDATE users SET email_reminders = 0, updated_at = ? WHERE id = ?').bind(now(), id).run();
  return u;
}

const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

// GET /v1/email/unsubscribe?u=<user id>&t=<signature>
export async function unsubscribePage(request, env) {
  const u = await turnOff(request, env);
  if (!u) return html(page('Link not valid', 'This link is not valid any more. You can turn reminder emails off in Klass8: Me, then Settings.', false), 400);
  const fr = u.lang === 'fr';
  return html(
    fr
      ? page('Rappels par e-mail désactivés', 'Vous ne recevrez plus de rappels par e-mail de Klass8. Les e-mails sur votre compte (paiements, sécurité) continuent. Vous pouvez les réactiver dans Klass8 : Moi, puis Paramètres.', true)
      : page('Reminder emails turned off', 'You will not get reminder emails from Klass8 any more. Emails about your account (payments, security) still come. You can turn reminders on again in Klass8: Me, then Settings.', false)
  );
}

// POST /v1/email/unsubscribe?u=...&t=...  (one click, from the email app)
export async function unsubscribeOneClick(request, env) {
  const u = await turnOff(request, env);
  return new Response(u ? 'ok' : 'invalid', { status: u ? 200 : 400, headers: { 'content-type': 'text/plain' } });
}
