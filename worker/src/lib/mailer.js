// Klass8's emails to its users. One look for all of them (the brand header, a
// white card, one button), in the user's language (English or French), sent in
// the background so a request never waits on an email, and never twice for the
// same thing (mail_log). Two kinds:
//   account emails (welcome, payments, security, blocked): always sent;
//   reminders (inactivity, GCE, work due, parent and teacher summaries): only
//     while the person keeps them on (Settings, or the link in each one), and
//     only under the daily cap, which leaves room in the sender's limit (Gmail
//     about 500 a day) for password reset codes.
// Only accounts with an email address get emails; the in-app notifications and
// the phone's own reminders reach everyone.
import { now } from './http.js';
import { setting } from './settings.js';
import { safeEqual } from './crypto.js';
import { mailConfigured, sendEmail } from './mail.js';

export const SITE = 'https://klass8.com';
export const APP = 'https://klass8.com/app/';
const TZ = 'Africa/Douala';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
export const dayText = (t, fr) => new Date(t).toLocaleDateString(fr ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ });
export const timeText = (t, fr) => new Date(t).toLocaleTimeString(fr ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
export const fcfa = (n) => `${Math.round(Number(n) || 0).toLocaleString('en-US')} FCFA`;

// ---------- the look ----------
// { fr, title, lines: [text], items: [text] (a list), rows: [[label, value]]
//   (a small table, e.g. a receipt), code, button: { label, url }, after:
//   [text] (lines after the button), unsubscribe (url, reminders only) }
export function layout({ fr, title, lines = [], items = [], rows = [], code, button, after = [], unsubscribe }) {
  const p = (t) => `<p style="margin:0 0 14px;font-size:15px;line-height:23px;color:#101b36">${esc(t)}</p>`;
  const html = `<!doctype html><html lang="${fr ? 'fr' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f5fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5fa"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:Arial,Helvetica,sans-serif">
<tr><td style="padding:4px 4px 16px"><span style="font-size:26px;font-weight:800;color:#02287b;letter-spacing:-0.5px">Klass<span style="color:#fbac02">8</span></span></td></tr>
<tr><td style="background:#ffffff;border-radius:16px;padding:28px 24px;border:1px solid #e3e8f2">
<h1 style="margin:0 0 16px;font-size:21px;line-height:28px;color:#02287b">${esc(title)}</h1>
${lines.map(p).join('')}
${items.length ? `<ul style="margin:0 0 16px;padding-left:20px">${items.map((t) => `<li style="margin:0 0 8px;font-size:15px;line-height:22px;color:#101b36">${esc(t)}</li>`).join('')}</ul>` : ''}
${rows.length ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:4px 0 18px;border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:9px 0;border-bottom:1px solid #eef1f6;font-size:14px;color:#4e5b77;width:42%;vertical-align:top">${esc(k)}</td><td style="padding:9px 0;border-bottom:1px solid #eef1f6;font-size:14px;color:#101b36;font-weight:700">${esc(v)}</td></tr>`).join('')}</table>` : ''}
${code ? `<div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#02287b;margin:6px 0 18px">${esc(code)}</div>` : ''}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr><td style="background:#02287b;border-radius:10px"><a href="${esc(button.url)}" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none">${esc(button.label)}</a></td></tr></table>` : ''}
${after.map(p).join('')}
</td></tr>
<tr><td style="padding:16px 6px;font-size:12px;line-height:18px;color:#6b7690">
${esc(fr ? 'Vous recevez cet e-mail parce que vous avez un compte Klass8.' : 'You are getting this email because you have a Klass8 account.')}
${unsubscribe ? ` ${esc(fr ? 'Vous ne voulez plus de rappels par e-mail ?' : 'No more reminder emails?')} <a href="${esc(unsubscribe)}" style="color:#02287b">${esc(fr ? 'Les désactiver' : 'Turn them off')}</a>.` : ''}<br>
${esc(fr ? 'Klass8, l’application de révision des lycées et collèges du Cameroun.' : 'Klass8, the study app for secondary schools in Cameroon.')} <a href="${SITE}" style="color:#02287b">klass8.com</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    title,
    '',
    ...lines,
    ...items.map((t) => `- ${t}`),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(code ? ['', code] : []),
    ...(button ? ['', `${button.label}: ${button.url}`] : []),
    ...(after.length ? ['', ...after] : []),
    '',
    fr ? 'Klass8, l’application de révision des lycées et collèges du Cameroun. https://klass8.com' : 'Klass8, the study app for secondary schools in Cameroon. https://klass8.com',
    ...(unsubscribe ? [`${fr ? 'Désactiver les rappels par e-mail' : 'Turn off reminder emails'}: ${unsubscribe}`] : []),
  ].join('\n');
  return { html, text };
}

// ---------- turning reminders off ----------
async function signFor(env, id) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`klass8-unsubscribe:${env.JWT_SECRET}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(id))));
  return Buffer.from(sig).toString('base64url').slice(0, 32);
}
export const unsubscribeUrl = async (env, id) => `${SITE}/v1/email/unsubscribe?u=${encodeURIComponent(id)}&t=${await signFor(env, id)}`;
export const unsubscribeOk = async (env, id, t) => Boolean(id && t) && safeEqual(String(t), await signFor(env, id));

// ---------- sending ----------
// The most emails Klass8 sends on its own (reminders) in 24 hours. Account
// emails always go; password reset codes are sent apart from this log.
export const dailyCap = () => {
  const n = Number(setting('mail_daily_cap'));
  return Number.isFinite(n) && n > 0 ? n : 300;
};
export async function sentToday(env) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM mail_log WHERE sent_at > ?').bind(now() - 86_400_000).first();
  return r?.n || 0;
}

const USER_COLS = 'id, name, email, lang, role, email_reminders, deleted_at, blocked_at';

// Sends one email to a user. `build({ fr, first, user })` gives the content
// ({ subject, title, lines, items, rows, button, after }). With `ref`, the
// same (kind, ref) is sent once only. `reminder` emails respect the person's
// choice and the daily cap. Never throws: returns true when it was sent.
export async function emailUser(env, userOrId, kind, build, { ref = null, reminder = false } = {}) {
  let logged = null;
  try {
    const u = typeof userOrId === 'object' && userOrId ? userOrId : await env.DB.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).bind(userOrId).first();
    if (!u?.email || u.deleted_at) return false;
    if (reminder && (u.blocked_at || Number(u.email_reminders) === 0)) return false;
    if (!(await mailConfigured(env))) return false;
    if (reminder && (await sentToday(env)) >= dailyCap()) return false;
    const key = ref != null ? String(ref) : `${now()}-${Math.random().toString(36).slice(2, 8)}`;
    const claim = await env.DB.prepare('INSERT INTO mail_log (user_id, kind, ref, sent_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(u.id, kind, key, now()).run();
    if (claim.meta.changes !== 1) return false; // already sent
    logged = { id: u.id, key };
    const fr = u.lang === 'fr';
    const m = await build({ fr, first: firstName(u.name), user: u });
    if (!m) {
      await env.DB.prepare('DELETE FROM mail_log WHERE user_id = ? AND kind = ? AND ref = ?').bind(u.id, kind, key).run();
      return false;
    }
    const unsub = reminder ? await unsubscribeUrl(env, u.id) : null;
    const { html, text } = layout({ ...m, fr, unsubscribe: unsub });
    const headers = unsub ? { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : undefined;
    const way = await sendEmail(env, { to: u.email, toName: u.name, subject: m.subject, html, text, headers });
    await env.DB.prepare('UPDATE mail_log SET way = ? WHERE user_id = ? AND kind = ? AND ref = ?').bind(way, u.id, kind, key).run();
    return true;
  } catch (e) {
    // not sent: forget it, so a later run can try again
    if (logged) await env.DB.prepare('DELETE FROM mail_log WHERE user_id = ? AND kind = ? AND ref = ?').bind(logged.id, kind, logged.key).run().catch(() => {});
    console.error('email_failed', kind, e?.code || '', String(e?.reason || e?.message || e).slice(0, 160));
    return false;
  }
}

// The same, without waiting (for requests: sign-up, payments, ...).
export function emailLater(env, userOrId, kind, build, opts) {
  emailUser(env, userOrId, kind, build, opts).catch(() => {});
}

// ---------- the emails ----------
const open = (fr, label, url) => ({ label: label || (fr ? 'Ouvrir Klass8' : 'Open Klass8'), url: url || APP });

export const MAIL = {
  welcome: (role) => ({ fr, first }) => {
    const list = {
      student: fr
        ? ['Ouvrez une matière et lisez une leçon, avec ses schémas et ses modèles 3D.', 'Entraînez-vous avec les questions du GCE et voyez vos notes tout de suite.', 'Demandez au tuteur quand vous bloquez : écrivez, prenez une photo ou parlez-lui.', 'Choisissez une heure de révision dans Paramètres : Klass8 vous le rappellera.']
        : ['Open a subject and read a lesson, with its diagrams and 3D models.', 'Practise with past GCE questions and see your marks at once.', 'Ask the tutor when you are stuck: type, take a photo or just talk to it.', 'Choose a study time in Settings and Klass8 will remind you.'],
      teacher: fr
        ? ['Créez une classe et donnez son code à vos élèves.', 'Donnez un devoir depuis l’Assistant : Klass8 le corrige et vous montre chaque résultat.', 'Préparez fiches de leçon, plans de cours et résumés avec l’Assistant.']
        : ['Create a class and give its join code to your students.', 'Give a test from the Assistant: Klass8 marks it and shows you every result.', 'Prepare lesson notes, lesson plans and summaries with the Assistant.'],
      parent: fr
        ? ['Liez votre enfant : dans son application, il ouvre Moi, puis Rapports au parent, et vous montre le code.', 'Chaque semaine, vous voyez son temps de révision, ses chapitres terminés et ses notes.', 'Klass8 vous prévient quand votre enfant n’a pas révisé depuis quelques jours.']
        : ['Link your child: in their app they open Me, then Parent reports, and show you the code.', 'Every week you see their revision time, finished topics and scores.', 'Klass8 tells you when your child has not revised for a few days.'],
      partner: fr
        ? ['Partagez votre code d’invitation. Quand une personne invitée paie, vous gagnez une part.', 'Suivez vos invitations et vos gains sur votre Accueil dans l’application.']
        : ['Share your invite code. When someone you invited pays, you earn a share.', 'Follow your invites and earnings on your Home in the app.'],
    }[role] || [];
    return {
      subject: fr ? `Bienvenue sur Klass8, ${first}` : `Welcome to Klass8, ${first}`,
      title: fr ? `Bienvenue, ${first}` : `Welcome, ${first}`,
      lines: [fr ? 'Votre compte Klass8 est prêt. Voici comment bien commencer :' : 'Your Klass8 account is ready. Here is how to make a good start:'],
      items: list,
      button: open(fr),
      after: [fr ? 'Une question ? Répondez simplement à cet e-mail.' : 'Any question? Just reply to this email.'],
    };
  },

  emailAdded: () => ({ fr }) => ({
    subject: fr ? 'Votre e-mail est sur votre compte Klass8' : 'Your email is on your Klass8 account',
    title: fr ? 'Adresse e-mail ajoutée' : 'Email address added',
    lines: [
      fr ? 'Cette adresse est maintenant sur votre compte Klass8. Elle sert à vous connecter et à réinitialiser votre mot de passe.' : 'This address is now on your Klass8 account. You can use it to log in and to reset your password.',
      fr ? 'Klass8 vous enverra aussi ici des rappels utiles. Vous pouvez les désactiver dans Paramètres.' : 'Klass8 will also send you helpful reminders here. You can turn them off in Settings.',
    ],
    button: open(fr),
  }),

  passwordChanged: (at) => ({ fr }) => ({
    subject: fr ? 'Votre mot de passe Klass8 a changé' : 'Your Klass8 password was changed',
    title: fr ? 'Mot de passe modifié' : 'Password changed',
    lines: [
      fr ? `Le mot de passe de votre compte Klass8 a été changé le ${dayText(at, true)} à ${timeText(at, true)}.` : `The password of your Klass8 account was changed on ${dayText(at, false)} at ${timeText(at, false)}.`,
      fr ? 'Si c’était vous, il n’y a rien à faire.' : 'If this was you, there is nothing to do.',
      fr ? 'Sinon, réinitialisez-le tout de suite avec « Mot de passe oublié ? » sur l’écran de connexion, puis contactez le support Klass8.' : 'If it was not, reset it now with "Forgot password?" on the Log in screen, then contact Klass8 support.',
    ],
    button: open(fr),
  }),

  paymentReceived: ({ what, amount, until, reference, forOthers }) => ({ fr, first }) => ({
    subject: fr ? `Paiement reçu : Klass8 est ouvert jusqu’au ${dayText(until, true)}` : `Payment received: Klass8 is open until ${dayText(until, false)}`,
    title: fr ? `Merci, ${first}` : `Thank you, ${first}`,
    lines: [fr ? 'Votre paiement est confirmé. Voici votre reçu.' : 'Your payment is confirmed. Here is your receipt.'],
    rows: [
      [fr ? 'Formule' : 'Plan', what(fr)],
      [fr ? 'Montant' : 'Amount', fcfa(amount)],
      ...(forOthers ? [[fr ? 'Pour' : 'For', forOthers(fr)]] : [[fr ? 'Ouvert jusqu’au' : 'Open until', dayText(until, fr)]]),
      [fr ? 'Référence' : 'Reference', reference],
      [fr ? 'Date' : 'Date', dayText(now(), fr)],
    ],
    button: open(fr),
    after: [fr ? 'Gardez cet e-mail comme reçu.' : 'Keep this email as your receipt.'],
  }),

  paidForYou: ({ payer, until }) => ({ fr, first }) => ({
    subject: fr ? `${payer} a payé votre Klass8` : `${payer} paid for your Klass8`,
    title: fr ? `Bonne nouvelle, ${first}` : `Good news, ${first}`,
    lines: [
      fr ? `${payer} a payé les frais de plateforme pour vous. Tout Klass8 est ouvert jusqu’au ${dayText(until, true)}.` : `${payer} paid the platform charges for you. All of Klass8 is open until ${dayText(until, false)}.`,
      fr ? 'Profitez-en pour avancer chaque jour.' : 'Make the most of it: a little revision every day.',
    ],
    button: open(fr, fr ? 'Réviser maintenant' : 'Start revising'),
  }),

  paymentFailed: ({ amount, reference, expired }) => ({ fr }) => ({
    subject: fr ? 'Votre paiement Klass8 n’a pas abouti' : 'Your Klass8 payment did not go through',
    title: fr ? 'Paiement non abouti' : 'Payment not completed',
    lines: [
      expired
        ? fr ? `Votre paiement de ${fcfa(amount)} n’a pas été terminé à temps et a expiré.` : `Your payment of ${fcfa(amount)} was not completed in time and has expired.`
        : fr ? `Votre paiement de ${fcfa(amount)} a échoué.` : `Your payment of ${fcfa(amount)} failed.`,
      fr ? 'Rien n’a été débité pour ce paiement. Vous pouvez réessayer quand vous voulez.' : 'Nothing was charged for this payment. You can try again whenever you like.',
      fr ? `Si vous voyez quand même un débit, contactez le support Klass8 avec la référence ${reference}.` : `If you still see a charge, contact Klass8 support with the reference ${reference}.`,
    ],
    button: open(fr, fr ? 'Réessayer' : 'Try again'),
  }),

  newWork: ({ teacher, title, cls, dueAt, test }) => ({ fr }) => ({
    subject: fr ? `${test ? 'Nouveau devoir' : 'Nouveau travail'} de ${teacher} : ${title}` : `New ${test ? 'test' : 'work'} from ${teacher}: ${title}`,
    title: fr ? (test ? 'Nouveau devoir' : 'Nouveau travail') : test ? 'New test' : 'New work',
    lines: [fr ? `${teacher} a donné « ${title} » à ${cls}.` : `${teacher} set "${title}" for ${cls}.`, fr ? `À rendre avant le ${dayText(dueAt, true)}.` : `Hand it in by ${dayText(dueAt, false)}.`],
    button: open(fr, fr ? 'Ouvrir le travail' : 'Open the work'),
  }),

  workDue: ({ title, cls, dueAt }) => ({ fr }) => ({
    subject: fr ? `À rendre bientôt : ${title}` : `Due soon: ${title}`,
    title: fr ? 'Un travail vous attend' : 'Work waiting for you',
    lines: [
      fr ? `« ${title} » pour ${cls} est à rendre le ${dayText(dueAt, true)}, et vous ne l’avez pas encore rendu.` : `"${title}" for ${cls} is due on ${dayText(dueAt, false)}, and you have not handed it in yet.`,
      fr ? 'Quelques minutes suffisent souvent. Faites-le maintenant pendant que c’est frais.' : 'It often takes only a few minutes. Do it now while it is fresh.',
    ],
    button: open(fr, fr ? 'Faire le travail' : 'Do the work'),
  }),

  inactive: ({ days, role, gceDays }) => ({ fr, first }) => {
    const by = {
      student: {
        subject: fr ? `${first}, vos révisions vous attendent` : `${first}, your revision is waiting`,
        lines: [
          fr ? `Vous n’avez pas révisé sur Klass8 depuis ${days} jours.` : `You have not revised on Klass8 for ${days} days.`,
          ...(gceDays ? [fr ? `Votre GCE commence dans environ ${gceDays} jours : 20 minutes par jour font une vraie différence.` : `Your GCE starts in about ${gceDays} days: 20 minutes a day makes a real difference.`] : []),
          fr ? 'Reprenez là où vous vous êtes arrêté : vos leçons, vos notes et vos échanges avec le tuteur sont enregistrés.' : 'Pick up where you stopped: your lessons, scores and tutor chats are all saved.',
        ],
        button: open(fr, fr ? 'Reprendre mes révisions' : 'Continue revising'),
      },
      teacher: {
        subject: fr ? 'Vos classes sur Klass8' : 'Your classes on Klass8',
        lines: [fr ? `Vous n’avez pas ouvert Klass8 depuis ${days} jours.` : `You have not opened Klass8 for ${days} days.`, fr ? 'Voyez qui suit, donnez un court devoir depuis l’Assistant ou préparez la fiche de votre prochaine leçon.' : 'See who is keeping up, give a short test from the Assistant, or prepare your next lesson notes.'],
        button: open(fr),
      },
      parent: {
        subject: fr ? 'Voyez comment révise votre enfant' : 'See how your child is revising',
        lines: [fr ? `Vous n’avez pas regardé Klass8 depuis ${days} jours.` : `You have not checked Klass8 for ${days} days.`, fr ? 'Ouvrez-le pour voir les révisions de votre enfant cette semaine.' : 'Open it to see your child’s revision this week.'],
        button: open(fr),
      },
      partner: {
        subject: fr ? 'Vos invitations Klass8' : 'Your Klass8 invites',
        lines: [fr ? `Vous n’avez pas ouvert Klass8 depuis ${days} jours.` : `You have not opened Klass8 for ${days} days.`, fr ? 'Voyez vos invitations et vos gains, et partagez votre code avec d’autres familles.' : 'See your invites and earnings, and share your code with more families.'],
        button: open(fr),
      },
    }[role];
    return by ? { ...by, title: by.subject } : null;
  },

  gce: ({ days, exact }) => ({ fr, first }) => {
    const tip =
      days > 29
        ? fr ? 'Faites un plan : une matière par jour, des épreuves passées le week-end.' : 'Make a plan: one subject a day, past papers at the weekend.'
        : days > 6
          ? fr ? 'Concentrez-vous sur les épreuves passées et les chapitres où vos notes sont les plus basses : Klass8 les montre sur l’Accueil.' : 'Focus on past papers and the topics where your scores are lowest: Klass8 shows them on Home.'
          : fr ? 'Relisez vos résumés, dormez bien, et vérifiez votre emploi du temps et votre centre d’examen.' : 'Go over your summaries, sleep well, and check your timetable and exam centre.';
    const when = exact ? (fr ? `dans ${days} jour${days > 1 ? 's' : ''}` : `in ${days} day${days > 1 ? 's' : ''}`) : fr ? `dans environ ${days} jours` : `in about ${days} days`;
    return {
      subject: fr ? `Le GCE commence ${when}` : `The GCE starts ${when}`,
      title: fr ? `${first}, le GCE commence ${when}` : `${first}, the GCE starts ${when}`,
      lines: [tip],
      button: open(fr, fr ? 'Réviser maintenant' : 'Revise now'),
    };
  },

  gceParent: ({ days, exact, child }) => ({ fr }) => {
    const when = exact ? (fr ? `dans ${days} jour${days > 1 ? 's' : ''}` : `in ${days} day${days > 1 ? 's' : ''}`) : fr ? `dans environ ${days} jours` : `in about ${days} days`;
    return {
      subject: fr ? `Le GCE de ${child} commence ${when}` : `${child}'s GCE starts ${when}`,
      title: fr ? `Le GCE de ${child} commence ${when}` : `${child}'s GCE starts ${when}`,
      lines: [fr ? 'Encouragez un peu de révision chaque jour. Sur Klass8, vous voyez son temps de révision et ses notes.' : 'Encourage a little revision every day. On Klass8 you can see their revision time and scores.'],
      button: open(fr, fr ? 'Voir ses progrès' : 'See their progress'),
    };
  },

  accessEnding: ({ days, until, pay }) => ({ fr }) => ({
    subject: fr ? `Votre accès Klass8 se termine dans ${days} jour${days > 1 ? 's' : ''}` : `Your Klass8 access ends in ${days} day${days > 1 ? 's' : ''}`,
    title: fr ? 'Votre accès se termine bientôt' : 'Your access ends soon',
    lines: [
      fr ? `Votre accès complet se termine le ${dayText(until, true)}.` : `Your full access ends on ${dayText(until, false)}.`,
      fr ? 'Renouvelez pour garder chaque leçon, chaque épreuve et le tuteur. Vos progrès restent enregistrés quoi qu’il arrive.' : 'Renew to keep every lesson, paper and the tutor open. Your progress stays saved whatever happens.',
    ],
    button: open(fr, fr ? 'Payer maintenant' : 'Pay now', pay),
  }),

  accessEnded: ({ until, pay }) => ({ fr }) => ({
    subject: fr ? 'Votre accès Klass8 est terminé' : 'Your Klass8 access has ended',
    title: fr ? 'Votre accès est terminé' : 'Your access has ended',
    lines: [
      fr ? `Votre accès complet s’est terminé le ${dayText(until, true)}. Vos progrès sont enregistrés.` : `Your full access ended on ${dayText(until, false)}. Your progress is saved.`,
      fr ? 'Renouvelez pour rouvrir chaque leçon, chaque épreuve et le tuteur.' : 'Renew to open every lesson, paper and the tutor again.',
    ],
    button: open(fr, fr ? 'Payer maintenant' : 'Pay now', pay),
  }),

  childInactive: ({ child, days, since }) => ({ fr }) => ({
    subject: fr ? `${child} n’a pas révisé depuis ${days} jours` : `${child} has not revised for ${days} days`,
    title: fr ? `${child} n’a pas révisé depuis ${days} jours` : `${child} has not revised for ${days} days`,
    lines: [
      fr ? `${child} n’a pas étudié sur Klass8 depuis le ${dayText(since, true)}.` : `${child} has not studied on Klass8 since ${dayText(since, false)}.`,
      fr ? 'Une courte séance aujourd’hui aide à rester prêt pour l’examen. Demandez-lui ce qu’il révise, ou proposez une épreuve passée.' : 'A short session today helps keep exam preparation on track. Ask what they are revising, or suggest a past paper.',
    ],
    button: open(fr, fr ? 'Voir ses progrès' : 'See their progress'),
  }),

  // the study timetable a parent set: a session finished, or not started
  studyReport: ({ child, subject, score, minutes, weak, strong }) => ({ fr }) => ({
    subject: fr ? `${child} a terminé ${subject} : ${score} %` : `${child} finished ${subject}: ${score}%`,
    title: fr ? `Séance de ${subject} : ${score} %` : `${subject} session: ${score}%`,
    lines: [
      fr ? `${child} a étudié ${subject} pendant ${minutes} min et a obtenu ${score} %.` : `${child} studied ${subject} for ${minutes} min and scored ${score}%.`,
      weak.length ? (fr ? `À retravailler : ${weak.slice(0, 4).join(', ')}.` : `To work on: ${weak.slice(0, 4).join(', ')}.`) : fr ? 'Aucun thème faible dans cette séance.' : 'No weak topic in this session.',
      strong.length ? (fr ? `Bien maîtrisé : ${strong.slice(0, 4).join(', ')}.` : `Done well: ${strong.slice(0, 4).join(', ')}.`) : null,
    ].filter(Boolean),
    button: open(fr, fr ? 'Voir le rapport' : 'See the report'),
  }),

  studyMissed: ({ child, subject, start, minutes }) => ({ fr }) => ({
    subject: fr ? `${child} n’a pas commencé sa séance de ${subject}` : `${child} has not started studying ${subject}`,
    title: fr ? 'La séance n’a pas commencé' : 'Study time has not started',
    lines: [
      fr ? `${child} devait étudier ${subject} à ${start} pendant ${minutes} minutes, et n’a pas encore commencé.` : `${child} was to study ${subject} at ${start} for ${minutes} minutes, and has not started yet.`,
      fr ? 'Un petit rappel suffit souvent. La séance se lance depuis l’accueil de son application.' : 'A short reminder is often enough. The session starts from Home in their app.',
    ],
    button: open(fr, fr ? 'Voir son emploi du temps' : 'See their timetable'),
  }),

  // a linked child's full access ending or ended: the parent can pay for them
  childAccessEnding: ({ child, days, until, pay }) => ({ fr }) => ({
    subject: fr ? `L’accès de ${child} se termine dans ${days} jour${days > 1 ? 's' : ''}` : `${child}'s access ends in ${days} day${days > 1 ? 's' : ''}`,
    title: fr ? `L’accès de ${child} se termine bientôt` : `${child}'s access ends soon`,
    lines: [
      fr ? `L’accès complet de ${child} se termine le ${dayText(until, true)}. Ses progrès restent enregistrés.` : `${child}'s full access ends on ${dayText(until, false)}. Their progress stays saved.`,
      fr ? 'Touchez le bouton pour payer avec MTN MoMo ou Orange Money.' : 'Tap the button to pay with MTN MoMo or Orange Money.',
    ],
    button: open(fr, fr ? 'Payer pour mon enfant' : 'Pay for my child', pay),
  }),

  childAccessEnded: ({ child, until, pay }) => ({ fr }) => ({
    subject: fr ? `L’accès de ${child} est terminé` : `${child}'s access has ended`,
    title: fr ? `L’accès de ${child} est terminé` : `${child}'s access has ended`,
    lines: [
      fr ? `L’accès complet de ${child} s’est terminé le ${dayText(until, true)}. Ses progrès restent enregistrés.` : `${child}'s full access ended on ${dayText(until, false)}. Their progress is saved.`,
      fr ? 'Touchez le bouton pour payer avec MTN MoMo ou Orange Money, et il continue à apprendre.' : 'Tap the button to pay with MTN MoMo or Orange Money, so they keep learning.',
    ],
    button: open(fr, fr ? 'Payer pour mon enfant' : 'Pay for my child', pay),
  }),

  parentWeekly: ({ children }) => ({ fr }) => ({
    subject: fr ? `Cette semaine sur Klass8 : ${children.map((c) => c.first).join(', ')}` : `This week on Klass8: ${children.map((c) => c.first).join(', ')}`,
    title: fr ? 'Le bilan de la semaine' : 'Your weekly summary',
    lines: [fr ? 'Voici ce que vos enfants ont fait sur Klass8 ces sept derniers jours.' : 'Here is what your children did on Klass8 over the last seven days.'],
    rows: children.map((c) => [
      c.first,
      c.minutes > 0
        ? fr ? `${c.minutes} min de révision, série de ${c.streak} jour${c.streak > 1 ? 's' : ''}, ${c.mastery}% du programme maîtrisé` : `${c.minutes} min revised, ${c.streak}-day streak, ${c.mastery}% of the course mastered`
        : fr ? 'Pas de révision cette semaine' : 'No revision this week',
    ]),
    button: open(fr, fr ? 'Voir le rapport complet' : 'See the full report'),
  }),

  teacherWeekly: ({ classes }) => ({ fr }) => ({
    subject: fr ? 'Vos classes cette semaine' : 'Your classes this week',
    title: fr ? 'Vos classes cette semaine' : 'Your classes this week',
    lines: [fr ? 'Le point sur vos classes Klass8 :' : 'Where your Klass8 classes stand:'],
    rows: classes.map((c) => [
      c.name,
      fr
        ? `${c.active} élève${c.active > 1 ? 's' : ''} sur ${c.members} ont révisé${c.missing ? `, ${c.missing} travail${c.missing > 1 ? 'aux' : ''} non rendu${c.missing > 1 ? 's' : ''}` : ''}`
        : `${c.active} of ${c.members} students revised${c.missing ? `, ${c.missing} hand-in${c.missing > 1 ? 's' : ''} missing` : ''}`,
    ]),
    button: open(fr, fr ? 'Voir mes classes' : 'See my classes'),
  }),

  announcement: ({ title, body }) => ({ fr }) => ({
    subject: title,
    title,
    lines: body.split(/\n+/).map((x) => x.trim()).filter(Boolean),
    button: open(fr),
  }),
  goalBehind: ({ done, goal }) => ({ fr, first }) => ({
    subject: fr ? `${first}, gardez votre plan de révision sur les rails` : `${first}, keep your study plan on track`,
    title: fr ? 'Votre plan de la semaine' : 'Your plan this week',
    lines: [
      fr ? `Cette semaine, vous avez révisé ${done} minutes. Votre plan est de ${goal} minutes par jour.` : `This week you have studied ${done} minutes. Your plan is ${goal} minutes a day.`,
      fr ? 'Deux courtes séances d’ici dimanche vous remettent dans le rythme.' : 'Two short sessions before Sunday will put you back on track.',
    ],
    button: open(fr, fr ? 'Réviser maintenant' : 'Revise now'),
  }),

  blocked: ({ reason }) => ({ fr }) => ({
    subject: fr ? 'Votre compte Klass8 a été bloqué' : 'Your Klass8 account was blocked',
    title: fr ? 'Compte bloqué' : 'Account blocked',
    lines: [fr ? `Klass8 a bloqué votre compte : ${reason}` : `Klass8 blocked your account: ${reason}`, fr ? 'Si vous pensez que c’est une erreur, répondez à cet e-mail.' : 'If you think this is a mistake, reply to this email.'],
  }),

  unblocked: () => ({ fr }) => ({
    subject: fr ? 'Votre compte Klass8 est rouvert' : 'Your Klass8 account is open again',
    title: fr ? 'Compte rouvert' : 'Account open again',
    lines: [fr ? 'Klass8 a débloqué votre compte. Vous pouvez vous connecter et l’utiliser comme avant.' : 'Klass8 unblocked your account. You can log in and use it as before.'],
    button: open(fr),
  }),

  withdrawalSent: ({ amount, phone, reference }) => ({ fr }) => ({
    subject: fr ? `Retrait envoyé : ${fcfa(amount)}` : `Withdrawal sent: ${fcfa(amount)}`,
    title: fr ? 'Votre retrait est envoyé' : 'Your withdrawal is on its way',
    rows: [
      [fr ? 'Montant' : 'Amount', fcfa(amount)],
      [fr ? 'Vers' : 'To', String(phone).replace(/^237/, '+237 ')],
      [fr ? 'Transaction' : 'Transaction', reference],
    ],
    lines: [fr ? 'Klass8 vous a envoyé ce montant par mobile money.' : 'Klass8 sent you this amount by mobile money.'],
    after: [fr ? 'S’il n’est pas arrivé dans quelques heures, répondez à cet e-mail avec le numéro de transaction.' : 'If it has not arrived within a few hours, reply to this email with the transaction number.'],
  }),

  withdrawalNotSent: ({ amount, reason }) => ({ fr }) => ({
    subject: fr ? `Retrait non envoyé : ${fcfa(amount)}` : `Withdrawal not sent: ${fcfa(amount)}`,
    title: fr ? 'Votre retrait n’a pas été envoyé' : 'Your withdrawal was not sent',
    lines: [fr ? `Votre demande de retrait de ${fcfa(amount)} n’a pas été envoyée : ${reason}` : `Your request to withdraw ${fcfa(amount)} was not sent: ${reason}`, fr ? 'Le montant est de retour dans votre solde.' : 'The amount is back in your balance.'],
    button: open(fr),
  }),
};
