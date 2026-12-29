// Klass8 API: the routes, run by server/main.js on Klass8's own server.
import { HttpError, json, now } from './lib/http.js';
import * as auth from './routes/auth.js';
import * as me from './routes/me.js';
import * as school from './routes/school.js';
import * as billing from './routes/billing.js';
import { payCheck, payLink, payOpen, payStart } from './routes/payPage.js';
import * as ai from './routes/ai.js';
import * as admin from './routes/admin.js';
import { paymentsConfigured } from './lib/providers.js';
import { channels, sendNotice } from './lib/messaging.js';
import * as avatar from './routes/avatar.js';
import * as models from './routes/models.js';
import * as voice from './routes/voice.js';
import * as team from './routes/team.js';
import * as adminAuth from './lib/adminAuth.js';
import { reportAppError } from './routes/appErrors.js';
import { sendContact } from './routes/contact.js';
import { notify } from './lib/notify.js';
import { aiProvider } from './lib/ai.js';
import { loadSettings, setting } from './lib/settings.js';
import * as partner from './routes/partner.js';
import * as adminPartners from './routes/adminPartners.js';
import * as adminAccount from './routes/adminAccount.js';
import * as emailRoutes from './routes/email.js';
import * as remindersAdmin from './routes/remindersAdmin.js';
import * as past from './routes/past.js';
import * as timetable from './routes/timetable.js';
import * as night from './routes/night.js';
import * as lessons from './routes/lessons.js';
import { SLOT_PATTERN } from './lib/llm.js';
import * as studio from './routes/studio.js';
import { runReminders } from './lib/reminders.js';
import * as system from './routes/system.js';
import * as community from './routes/community.js';
import * as keys from './routes/keys.js';
import * as study from './routes/study.js';
import * as tests from './routes/tests.js';
import * as videos from './routes/videos.js';
import { updateManifest } from './routes/updates.js';
import { isBlocked, loadBlocks, securityEvent, serverProblem, track } from './lib/monitor.js';

const ID = '([A-Za-z0-9-]{8,64})';
const SIG = '(p[0-9a-z]{1,12})';
const IP = '([0-9a-fA-F:.]{3,45})';
const SLUG = '([a-z0-9-]{2,60})';
const routes = [
  ['GET', '/v1/health', (req, env) => json({ ok: true, ai: aiProvider(env), messaging: channels(env), payments: paymentsConfigured(env), voices: voice.voiceChoices(env), voice: voice.voiceTag(env) })],
  ['POST', '/v1/voice', voice.speak],
  ['POST', '/v1/app/errors', reportAppError],
  // over-the-air updates of the Android app (expo-updates); the files come from nginx at /ota/
  ['GET', '/v1/updates/manifest', updateManifest],
  ['POST', '/v1/contact', sendContact],
  // the videos page of the public website
  ['GET', '/v1/videos', videos.listVideos],
  ['GET', `/v1/videos/${SLUG}/comments`, videos.listComments],
  ['POST', `/v1/videos/${SLUG}/comments`, videos.addComment],
  ['POST', `/v1/videos/${SLUG}/comments/${ID}/delete`, videos.deleteOwnComment],
  ['POST', `/v1/videos/${SLUG}/view`, videos.countView],
  ['POST', `/v1/videos/${SLUG}/like`, videos.setLike],
  ['POST', `/v1/videos/${SLUG}/download`, videos.countDownload],
  ['GET', '/v1/admin/videos', videos.adminVideos],
  ['PUT', `/v1/admin/videos/${SLUG}`, videos.adminUpdateVideo],
  ['DELETE', `/v1/admin/videos/comments/${ID}`, videos.adminDeleteComment],
  ['POST', '/v1/ai/report', ai.report],
  ['GET', '/v1/models/([a-z]{3,20})/link', models.modelLink],
  ['GET', '/v1/models/([a-z]{3,20})\\.glb', models.modelFile],
  ['POST', '/v1/auth/register', auth.register],
  ['POST', '/v1/auth/login', auth.login],
  ['GET', '/v1/auth/google/config', auth.googleConfig],
  ['POST', '/v1/auth/google', auth.googleSignIn],
  ['POST', '/v1/auth/google/exchange', auth.googleExchange],
  ['POST', '/v1/auth/refresh', auth.refresh],
  ['POST', '/v1/auth/logout', auth.logout],
  ['POST', '/v1/auth/otp/send', auth.sendVerifyOtp],
  ['POST', '/v1/auth/otp/verify', auth.verifyOtp],
  ['GET', '/v1/auth/recovery', auth.recoveryOptions],
  ['GET', '/v1/email/unsubscribe', emailRoutes.unsubscribePage],
  ['POST', '/v1/email/unsubscribe', emailRoutes.unsubscribeOneClick],
  ['POST', '/v1/auth/password/forgot', auth.forgotPassword],
  ['POST', '/v1/auth/password/reset', auth.resetPassword],
  ['POST', '/v1/auth/password/change', auth.changePassword],
  ['GET', '/v1/me', me.getMe],
  ['PATCH', '/v1/me', me.patchMe],
  ['DELETE', '/v1/me', me.deleteMe],
  ['GET', '/v1/me/avatar', avatar.getAvatar],
  ['PUT', '/v1/me/avatar', avatar.putAvatar],
  ['DELETE', '/v1/me/avatar', avatar.deleteAvatar],
  ['GET', '/v1/me/progress', me.getProgress],
  ['PUT', '/v1/me/progress', me.putProgress],
  ['GET', '/v1/me/report', me.myReport],
  ['GET', '/v1/me/ai-profile', me.getAiProfile],
  ['DELETE', '/v1/me/ai-profile', me.clearAiProfile],
  ['GET', '/v1/me/classes', school.myClasses],
  ['GET', '/v1/me/assignments', school.myAssignments],
  ['GET', '/v1/notifications', me.listNotifications],
  ['POST', '/v1/notifications/read', me.markNotifications],
  ['DELETE', '/v1/notifications', me.clearNotifications],
  ['GET', '/v1/schools', school.searchSchools],
  ['POST', '/v1/schools', school.createSchool],
  ['GET', '/v1/classes', school.listMyClasses],
  ['POST', '/v1/classes', school.createClass],
  ['POST', '/v1/classes/join', school.joinClass],
  ['GET', `/v1/classes/${ID}`, school.classDetail],
  ['POST', `/v1/classes/${ID}/assignments`, school.createAssignment],
  ['POST', `/v1/assignments/${ID}/complete`, school.completeAssignment],
  ['POST', `/v1/classes/${ID}/tests`, tests.giveTest],
  ['GET', `/v1/assignments/${ID}/test`, tests.getTest],
  ['POST', `/v1/assignments/${ID}/test`, tests.submitTest],
  ['GET', `/v1/classes/${ID}/assignments/${ID}/results`, tests.testResults],
  ['POST', '/v1/parent/link-code', school.createLinkCode],
  ['POST', '/v1/parent/link', school.linkChild],
  ['GET', '/v1/parent/children', school.myChildren],
  // study timetables (routes/timetable.js)
  ['GET', `/v1/parent/children/${ID}/timetable`, timetable.getTimetable],
  ['PUT', `/v1/parent/children/${ID}/timetable`, timetable.putTimetable],
  ['GET', '/v1/me/timetable', timetable.myTimetable],
  // the night engine (routes/night.js)
  ['GET', '/v1/admin/night', night.report],
  ['PUT', '/v1/admin/night', night.settings],
  ['POST', '/v1/admin/night/run', night.runNow],
  ['POST', '/v1/admin/night/items/([a-f0-9]{20})', night.decide],
  ['GET', '/v1/night/pack', night.pack],
  // the lesson engine (routes/lessons.js)
  ['GET', '/v1/content/manifest', lessons.manifest],
  ['GET', '/v1/content/pack', lessons.pack],
  ['GET', '/v1/admin/lessons', lessons.overview],
  ['PUT', '/v1/admin/lessons', lessons.settings],
  ['POST', '/v1/admin/lessons/run', lessons.runNow],
  ['GET', `/v1/admin/lessons/drafts/${ID}`, lessons.draft],
  ['POST', `/v1/admin/lessons/drafts/${ID}`, lessons.decide],
  ['POST', '/v1/admin/lessons/programmes', lessons.addProgramme],
  ['POST', '/v1/admin/lessons/sources', lessons.addSource],
  ['POST', '/v1/admin/lessons/sources/check', lessons.checkSources],
  ['DELETE', `/v1/admin/lessons/sources/${ID}`, lessons.removeSource],
  ['POST', '/v1/me/study-sessions', timetable.startSession],
  ['GET', `/v1/me/study-sessions/${ID}`, timetable.getSession],
  ['POST', `/v1/me/study-sessions/${ID}/finish`, timetable.finishSession],
  ['GET', '/v1/billing/plans', billing.plans],
  ['POST', '/v1/billing/pay', billing.initiatePayment],
  ['GET', '/v1/billing/payments', billing.listPayments],
  // the payment page in the browser (klass8.com/pay), opened by the app's Pay now
  ['POST', '/v1/billing/pay-link', payLink],
  ['POST', '/v1/pay/open', payOpen],
  ['POST', '/v1/pay/start', payStart],
  ['POST', '/v1/pay/check', payCheck],
  ['GET', `/v1/billing/payments/${ID}`, billing.getPayment],
  ['POST', '/v1/billing/fapshi-webhook', billing.fapshiWebhook],
  // Opened in a browser: says it is ready (Fapshi itself sends POST requests).
  ['GET', '/v1/billing/fapshi-webhook', () => json({ ok: true, message: 'Klass8 payment webhook is ready. Fapshi sends payment confirmations here.' })],
  ['GET', '/v1/billing/return', billing.returnPage],
  ['POST', '/v1/billing/redeem', billing.redeemVoucher],
  ['POST', '/v1/billing/licence-request', billing.licenceRequest],
  ['GET', '/v1/ai/quota', ai.aiQuota],
  ['POST', '/v1/ai/ask', ai.ask],
  ['POST', '/v1/ai/mark', ai.mark],
  ['POST', '/v1/ai/explain', ai.explain],
  ['POST', '/v1/ai/solve', ai.solve],
  ['POST', '/v1/ai/mark-any', ai.markAny],
  ['POST', '/v1/admin/login', adminAuth.signIn],
  ['POST', '/v1/admin/refresh', adminAuth.refreshAdmin],
  ['POST', '/v1/admin/logout', adminAuth.signOut],
  ['GET', '/v1/admin/me', adminAuth.me],
  ['GET', '/v1/admin/overview', admin.overview],
  ['GET', '/v1/admin/users', admin.listUsers],
  ['POST', `/v1/admin/users/${ID}/days`, admin.grantDays],
  ['GET', '/v1/admin/payments', admin.listPayments],
  ['GET', '/v1/admin/vouchers', admin.listVouchers],
  ['POST', '/v1/admin/vouchers', admin.createVouchers],
  ['GET', '/v1/admin/licence-requests', admin.listLicenceRequests],
  ['GET', '/v1/admin/app-errors', admin.listAppErrors],
  ['GET', '/v1/admin/contact-messages', admin.listContactMessages],
  ['POST', `/v1/admin/contact-messages/${ID}/done`, admin.markMessage],
  ['DELETE', `/v1/admin/contact-messages/${ID}`, admin.deleteMessage],
  ['GET', `/v1/admin/users/${ID}`, admin.getUser],
  ['POST', `/v1/admin/users/${ID}/block`, admin.blockUser],
  ['DELETE', `/v1/admin/users/${ID}`, admin.deleteUser],
  ['GET', '/v1/admin/settings', admin.getSettings],
  ['PUT', '/v1/admin/settings', admin.putSettings],
  ['GET', '/v1/admin/ai-reports', admin.listAiReports],
  ['POST', `/v1/admin/ai-reports/${ID}/resolve`, admin.resolveAiReport],
  ['POST', '/v1/admin/announce', admin.announce],
  ['GET', '/v1/admin/money', admin.money],
  ['GET', '/v1/admin/people-stats', admin.peopleStats],
  // each admin's own account
  ['GET', '/v1/admin/account', adminAccount.getAccount],
  ['PATCH', '/v1/admin/account', adminAccount.patchAccount],
  ['POST', '/v1/admin/account/login', adminAccount.changeLogin],
  ['POST', '/v1/admin/account/password', adminAccount.changeAdminPassword],
  ['GET', '/v1/admin/notices', adminAccount.listNotices],
  ['GET', '/v1/admin/admins', adminAccount.listAdmins],
  ['POST', '/v1/admin/preview', adminAccount.previewAs],
  ['POST', '/v1/me/preview', adminAccount.previewAsPartner],
  ['GET', '/v1/community', community.getCommunity],
  ['GET', '/v1/study/chats', study.listChats],
  ['POST', '/v1/study/chats', study.createChat],
  ['GET', `/v1/study/chats/${ID}`, study.getChat],
  ['PATCH', `/v1/study/chats/${ID}`, study.patchChat],
  ['DELETE', `/v1/study/chats/${ID}`, study.deleteChat],
  ['POST', `/v1/study/chats/${ID}/files`, study.addFile],
  ['POST', `/v1/study/chats/${ID}/ask`, study.ask],
  ['POST', '/v1/study/transcribe', study.transcribeSpeech],
  ['PUT', '/v1/admin/community', community.putCommunity],
  // the partner programme
  ['GET', '/v1/partner/programme', partner.publicProgramme],
  ['GET', '/v1/partner', partner.myPartner],
  ['POST', '/v1/partner/apply', partner.applyPromo],
  ['POST', '/v1/partner/autopay', partner.setAutopay],
  ['POST', '/v1/partner/withdraw', partner.withdraw],
  ['POST', `/v1/partner/withdrawals/${ID}/cancel`, partner.cancelWithdrawal],
  ['GET', `/v1/partner/withdrawals/${ID}/proof`, partner.withdrawalProof],
  ['GET', '/v1/admin/partners', adminPartners.listPartners],
  ['PUT', '/v1/admin/partners/settings', adminPartners.putProgramme],
  ['GET', `/v1/admin/partners/${ID}`, adminPartners.getPartner],
  ['PATCH', `/v1/admin/partners/${ID}`, adminPartners.patchPartner],
  ['GET', '/v1/admin/withdrawals', adminPartners.listWithdrawals],
  ['POST', `/v1/admin/withdrawals/${ID}/paid`, adminPartners.markPaid],
  ['PUT', `/v1/admin/withdrawals/${ID}/proof`, adminPartners.putProof],
  ['GET', `/v1/admin/withdrawals/${ID}/proof`, adminPartners.getProof],
  ['POST', `/v1/admin/withdrawals/${ID}/reject`, adminPartners.rejectWithdrawal],
  ['POST', `/v1/admin/commissions/${ID}/cancel`, adminPartners.cancelCommission],
  // the CTO's system tools
  ['GET', '/v1/admin/system', system.systemStatus],
  ['GET', '/v1/admin/alerts', system.listAlerts],
  ['POST', `/v1/admin/alerts/${ID}/resolve`, system.resolveAlert],
  ['GET', '/v1/admin/problems', system.listProblems],
  ['POST', `/v1/admin/problems/${SIG}/fixed`, system.markProblem],
  ['GET', '/v1/admin/security-events', system.listSecurityEvents],
  ['POST', '/v1/admin/ip-blocks', system.blockIp],
  ['DELETE', `/v1/admin/ip-blocks/${IP}`, system.unblockIp],
  ['PUT', '/v1/admin/system/switches', system.putSwitches],
  ['GET', '/v1/admin/system/ai-keys', keys.listAiKeys],
  ['GET', '/v1/admin/system/google', keys.getGoogleSettings],
  ['PUT', '/v1/admin/system/google', keys.putGoogleSettings],
  ['PUT', `/v1/admin/system/ai-keys/${SLOT_PATTERN}`, keys.putAiKey],
  ['POST', `/v1/admin/system/ai-keys/${SLOT_PATTERN}/test`, keys.testAiKey],
  ['GET', '/v1/admin/system/email', keys.getEmailSettings],
  ['PUT', '/v1/admin/system/email', keys.putEmailSettings],
  ['POST', '/v1/admin/system/email/test', keys.testEmail],
  ['PUT', '/v1/admin/system/email/gmail', keys.putGmailSettings],
  ['GET', '/v1/app/dates', remindersAdmin.appDates],
  // GCE past papers (routes/past.js)
  ['GET', '/v1/past', past.listPapers],
  ['GET', `/v1/past/${ID}/pack`, past.paperPack],
  ['GET', `/v1/past/${ID}/access`, past.paperAccess],
  ['GET', `/v1/past/${ID}/view`, past.paperView],
  ['GET', '/v1/past-page/([A-Za-z0-9._-]{20,2000})/(\\d{1,3})', past.pageImage],
  ['POST', `/v1/past/${ID}/unlock`, past.unlockForDownload],
  ['GET', '/v1/admin/past/export/link', past.exportLink],
  ['GET', '/v1/past-export/([A-Za-z0-9._-]{20,2000})', past.exportZip],
  ['GET', '/v1/admin/studio', studio.overview],
  ['POST', '/v1/admin/studio/jobs', studio.requestJob],
  ['POST', `/v1/admin/studio/jobs/${ID}/now`, studio.runNow],
  ['POST', `/v1/admin/studio/jobs/${ID}/cancel`, studio.cancel],
  ['DELETE', `/v1/admin/studio/jobs/${ID}`, studio.remove],
  ['GET', `/v1/admin/studio/jobs/${ID}/link`, studio.link],
  ['PUT', `/v1/admin/studio/jobs/${ID}/keep`, studio.keep],
  ['PUT', '/v1/admin/studio/settings', studio.saveStudioSettings],
  ['PUT', '/v1/admin/studio/grants', studio.setGrant],
  ['GET', '/v1/studio/file/([A-Za-z0-9_.-]{20,800})', studio.file],
  ['GET', '/v1/admin/past', past.admin.list],
  ['POST', '/v1/admin/past', past.admin.create],
  ['GET', `/v1/admin/past/${ID}`, past.admin.get],
  ['PATCH', `/v1/admin/past/${ID}`, past.admin.update],
  ['DELETE', `/v1/admin/past/${ID}`, past.admin.remove],
  ['POST', `/v1/admin/past/${ID}/files`, past.admin.addFile],
  ['GET', `/v1/admin/past/${ID}/pages/(\\d+)`, past.admin.page],
  ['DELETE', `/v1/admin/past/${ID}/pages/(\\d+)`, past.admin.removePage],
  ['DELETE', `/v1/admin/past/${ID}/sources/${ID}`, past.admin.removeSource],
  ['POST', `/v1/admin/past/${ID}/extract`, past.admin.extract],
  ['POST', `/v1/admin/past/${ID}/solve`, past.admin.solve],
  ['POST', `/v1/admin/past/${ID}/questions`, past.admin.addQuestion],
  ['GET', `/v1/admin/past/${ID}/questions/${ID}`, past.admin.question],
  ['PATCH', `/v1/admin/past/${ID}/questions/${ID}`, past.admin.editQuestion],
  ['DELETE', `/v1/admin/past/${ID}/questions/${ID}`, past.admin.deleteQuestion],
  ['GET', '/v1/teacher/past', past.teacher.list],
  ['POST', '/v1/teacher/past', past.teacher.create],
  ['GET', `/v1/teacher/past/${ID}`, past.teacher.get],
  ['PATCH', `/v1/teacher/past/${ID}`, past.teacher.update],
  ['DELETE', `/v1/teacher/past/${ID}`, past.teacher.remove],
  ['POST', `/v1/teacher/past/${ID}/files`, past.teacher.addFile],
  ['GET', `/v1/teacher/past/${ID}/pages/(\\d+)`, past.teacher.page],
  ['DELETE', `/v1/teacher/past/${ID}/pages/(\\d+)`, past.teacher.removePage],
  ['DELETE', `/v1/teacher/past/${ID}/sources/${ID}`, past.teacher.removeSource],
  ['POST', `/v1/teacher/past/${ID}/extract`, past.teacher.extract],
  ['POST', `/v1/teacher/past/${ID}/solve`, past.teacher.solve],
  ['POST', `/v1/teacher/past/${ID}/questions`, past.teacher.addQuestion],
  ['GET', `/v1/teacher/past/${ID}/questions/${ID}`, past.teacher.question],
  ['PATCH', `/v1/teacher/past/${ID}/questions/${ID}`, past.teacher.editQuestion],
  ['DELETE', `/v1/teacher/past/${ID}/questions/${ID}`, past.teacher.deleteQuestion],
  ['GET', '/v1/admin/system/reminders', remindersAdmin.getReminders],
  ['PUT', '/v1/admin/system/reminders', remindersAdmin.putReminders],
  ['POST', '/v1/admin/system/reminders/run', remindersAdmin.runNow],
  ['POST', '/v1/admin/system/sign-out', system.signOutEveryone],
  ['POST', '/v1/admin/system/backup', system.backupNow],
  ['POST', '/v1/admin/updates', system.announceUpdate],
  ['GET', '/v1/team', team.listTeam],
  ['GET', `/v1/team/${ID}/photo`, team.teamPhoto],
  ['GET', '/v1/admin/team', team.adminListTeam],
  ['POST', '/v1/admin/team', team.addTeamMember],
  ['PATCH', `/v1/admin/team/${ID}`, team.editTeamMember],
  ['DELETE', `/v1/admin/team/${ID}`, team.removeTeamMember],
  ['POST', `/v1/admin/team/${ID}/move`, team.moveTeamMember],
  ['PUT', `/v1/admin/team/${ID}/photo`, team.putTeamPhoto],
  ['DELETE', `/v1/admin/team/${ID}/photo`, team.deleteTeamPhoto],
].map(([method, path, handler]) => [method, new RegExp(`^${path}$`), handler]);

// Browsers are only allowed from the origins listed in ALLOWED_ORIGINS (the web
// app and the local web preview). The mobile app is not a browser and needs no CORS.
function corsHeaders(request, env) {
  const origin = request.headers.get('origin');
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'authorization, content-type, x-klass8-client',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

// Open during maintenance: admins, signing in (admins still can), payments
// arriving from Fapshi, error reports and the public website's data.
const OPEN_IN_MAINTENANCE = /^\/v1\/(health|admin\/|auth\/login|billing\/(fapshi-webhook|plans|return)|app\/errors|team|contact|videos|partner\/programme)/;
const AI_PATHS = /^\/v1\/(ai\/(ask|mark|explain|solve|mark-any)|study\/(chats\/[A-Za-z0-9-]+\/ask|transcribe))$/;
const blockNoted = new Map();

async function handle(request, env) {
  const url = new URL(request.url);
  await loadSettings(env); // the admin's settings (prices, charges, switches), kept in memory
  await loadBlocks(env);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (ip && isBlocked(ip)) {
    // noted at most once a minute per address
    if (Date.now() - (blockNoted.get(ip) || 0) > 60_000) {
      if (blockNoted.size > 2000) blockNoted.clear();
      blockNoted.set(ip, Date.now());
      await securityEvent(env, 'blocked_ip', request, url.pathname.slice(0, 80));
    }
    return json({ error: 'Access from your network has been blocked. Contact Klass8 if you think this is a mistake.', code: 'ip_blocked' }, 403);
  }
  if (setting('maintenance') === 'on' && !OPEN_IN_MAINTENANCE.test(url.pathname)) {
    return json({ error: setting('maintenance_message') || 'Klass8 is being updated. Please try again in a few minutes.', code: 'maintenance' }, 503);
  }
  if (setting('ai_off') === 'on' && AI_PATHS.test(url.pathname)) {
    return json({ error: 'The AI tutor is paused for a short while. Lessons, practicals and papers still work.', code: 'ai_paused' }, 503);
  }
  for (const [method, pattern, handler] of routes) {
    const match = url.pathname.match(pattern);
    if (match && method === request.method) return handler(request, env, ...match.slice(1));
  }
  return json({ error: 'Not found.', code: 'not_found' }, 404);
}

// Daily at 17:00 UTC (18:00 in Cameroon).
async function scheduled(env) {
  await loadSettings(env);
  const day = 86_400_000;
  // Klass8's own server also checks open payments every few minutes (server/main.js).
  await billing.reconcilePayments(env).catch((e) => console.error('reconcile', e?.message));
  // Reminders: in the app and by email (lib/reminders.js).
  await runReminders(env).catch((e) => console.error('reminders', e?.message));
  // Inactivity alerts to the parent number the student gave, on day 3 and day 7 of a break.
  if (channels(env).length) {
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.name, u.parent_phone, u.parent_report_lang, p.last_active FROM users u JOIN progress p ON p.user_id = u.id
       WHERE u.role = 'student' AND u.deleted_at IS NULL AND u.inactivity_alert = 1 AND u.parent_phone IS NOT NULL
         AND p.last_active IS NOT NULL`
    ).all();
    for (const s of results) {
      const idle = Math.floor((now() - s.last_active) / day);
      if (idle !== 3 && idle !== 7) continue;
      const fr = s.parent_report_lang === 'fr';
      const sent = await sendNotice(env, s.parent_phone, {
        templateEnv: 'WHATSAPP_ALERT_TEMPLATE',
        params: [s.name, String(idle)],
        lang: s.parent_report_lang,
        text: fr
          ? `Klass8 : ${s.name} n'a pas révisé depuis ${idle} jours. Une courte séance aujourd'hui aide à rester prêt pour l'examen.`
          : `Klass8: ${s.name} has not revised for ${idle} days. A short session today keeps exam preparation on track.`,
      }).catch(() => null);
      if (!sent) console.error('inactivity_alert_failed');
    }
  }
  // Weekly report reminders on Fridays.
  if (new Date().getUTCDay() === 5) {
    const { results } = await env.DB.prepare(
      "SELECT id FROM users WHERE role = 'student' AND deleted_at IS NULL AND parent_report_freq = 'weekly' AND parent_phone IS NOT NULL"
    ).all();
    for (const s of results) {
      await notify(env, s.id, 'report', 'Weekly report ready', 'Your weekly progress report is ready to share with your parent.');
    }
    const { results: links } = await env.DB.prepare('SELECT parent_id, student_id FROM parent_links').all();
    for (const l of links) {
      await notify(env, l.parent_id, 'report', 'Weekly report ready', 'A new weekly progress report is available for your child.', { studentId: l.student_id });
    }
  }
}

export default {
  async fetch(request, env) {
    let response;
    const started = Date.now();
    try {
      response = await handle(request, env);
    } catch (err) {
      if (err instanceof HttpError) response = json({ error: err.message, code: err.code }, err.status);
      else {
        console.error('unhandled', err?.stack || err);
        await serverProblem(env, request, err);
        response = json({ error: 'Something went wrong. Please try again.', code: 'server_error' }, 500);
      }
    }
    track(request, response.status, Date.now() - started);
    const cors = corsHeaders(request, env);
    if (!cors) return response;
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(response.body, { status: response.status, headers });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(scheduled(env));
  },
};
