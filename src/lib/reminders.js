// Reminders on the phone, scheduled by the app itself (local notifications):
// they arrive with no internet and need no push service, so everyone gets
// them, with or without an email address. The plan is made again every time
// the app is opened or left, so a "we miss you" reminder only fires if the
// app really stays closed, and a reminder never refers to work already done.
//   study time: every day at the student's chosen time (Settings > Study plan)
//   comeback: 2, 5 and 10 days after the app was last used (every role)
//   streak: 20:00 today, when a student on a streak has not studied yet today
//   work due: 18 hours (or 2 hours) before a teacher's deadline, if not done
//   GCE: 30, 14, 7, 3 and 1 days before (exam-year students; the date comes
//        from the server, set by the CTO)
//   weekly: parents on Friday 18:30 (the report), teachers on Monday 07:30
//   access: two weeks before the free month or paid time ends, then every day
//           of the last week and for a week after it ends (the popup in the app
//           says the same; tapping opens the payment screen, or the voucher
//           screen in the Google Play app, which sells nothing)
// Tapping one opens the right tab. They are always on: there is no switch to
// turn them off. When the phone blocks notifications, the app asks again (at
// most once a day) and Settings offers to allow them.
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { studyTimeLabel } from './studyTime';
import { get } from '../api/client';
import { iso } from '../state/progress';
import { subjectName } from '../data/subjects';
import { STORE_BUILD, accessEnd, chargesOn, longDate } from './payments';

const ID = 'daily-revision';
const PREFIX = 'k8-';
const ASKED = 'k8:notif:askedAt'; // when the app last asked for permission
const native = Platform.OS !== 'web';

// A reminder that arrives while the app is open shows as a banner, quietly.
if (native) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
  } catch {
    // older runtime: the default (not shown in the app) is fine
  }
}

async function channel(lang) {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('reminders', {
    name: lang === 'fr' ? 'Rappels de révision' : 'Revision reminders',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

// Whether this phone lets Klass8 show notifications.
export async function notificationsAllowed() {
  if (!native) return false;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// Asks for permission to show notifications when the phone does not allow
// them yet: after setup (never on the first screen), and again at most once a
// day until it is allowed (the phone itself stops showing the question after
// it is refused twice; Settings then opens the phone's settings). True when
// allowed.
export async function askIfNeeded() {
  if (!native) return false;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (perm.granted) return true;
    if (perm.canAskAgain === false) return false;
    const last = Number(await AsyncStorage.getItem(ASKED)) || 0;
    if (Date.now() - last < 22 * 3600_000) return false;
    await AsyncStorage.setItem(ASKED, String(Date.now()));
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// Settings, when the phone blocks notifications: asks, or opens the phone's
// settings for Klass8 when it will not ask any more. Plans the reminders once
// allowed. True when allowed.
export async function allowNotifications(plan) {
  if (!native) return false;
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain !== false) perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) {
    Linking.openSettings().catch(() => {});
    return false;
  }
  if (plan) await armReminders(plan);
  return true;
}

// The daily study-time reminder (Settings > Study plan). Asks for permission
// if needed: the student has just chosen a time.
export async function scheduleDailyReminder(time, minutes, lang = 'en') {
  if (!native) return false;
  try {
    const perm = await Notifications.getPermissionsAsync();
    let granted = perm.granted;
    if (!granted && perm.canAskAgain !== false) granted = (await Notifications.requestPermissionsAsync()).granted;
    if (!granted) return false;
    await channel(lang);
    await dailyAt(time, minutes, lang);
    return true;
  } catch {
    return false;
  }
}

async function dailyAt(time, minutes, lang) {
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {});
  const [hour, minute] = String(time).split(':').map(Number);
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: lang === 'fr' ? 'C’est l’heure de réviser' : 'Time to study',
      body:
        lang === 'fr'
          ? `Votre objectif du jour : ${studyTimeLabel(minutes)}. Même une courte session garde votre série active.`
          : `Today's goal: ${studyTimeLabel(minutes)}. Even a short session keeps your streak alive.`,
      data: { to: 'Home' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'reminders' },
  });
}

export async function cancelDailyReminder() {
  if (!native) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(ID);
  } catch {
    // nothing scheduled
  }
}

async function cancelOurs() {
  const all = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  await Promise.all(all.filter((n) => String(n.identifier).startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})));
}

// On sign-out: nothing for the next person on this phone.
export async function cancelAllReminders() {
  if (!native) return;
  await cancelOurs();
  await cancelDailyReminder();
}

let dates = null; // the GCE date from the server, asked once a session
const gceDate = () =>
  (dates =
    dates ||
    get('/v1/app/dates', { auth: false })
      .then((r) => r.gce || null)
      .catch(() => {
        dates = null;
        return null;
      }));

const IDLE = {
  student: [
    ['Your revision is waiting', 'A short session today keeps you ready for the exam. Pick up where you stopped.'],
    ['Vos révisions vous attendent', 'Une courte séance aujourd’hui vous garde prêt pour l’examen. Reprenez là où vous vous êtes arrêté.'],
  ],
  teacher: [
    ['Your classes on Klass8', 'See who is keeping up, or give a short test from the Assistant.'],
    ['Vos classes sur Klass8', 'Voyez qui suit, ou donnez un court devoir depuis l’Assistant.'],
  ],
  parent: [
    ['How is your child revising?', 'Open Klass8 to see their revision time and scores this week.'],
    ['Comment révise votre enfant ?', 'Ouvrez Klass8 pour voir son temps de révision et ses notes de la semaine.'],
  ],
  partner: [
    ['Your Klass8 invites', 'See your invites and earnings, and share your code with more families.'],
    ['Vos invitations Klass8', 'Voyez vos invitations et vos gains, et partagez votre code avec d’autres familles.'],
  ],
};

// The study timetable a parent set, kept on the phone so its reminders are
// planned even offline (Home saves it each time it loads).
const TIMETABLE = 'k8:timetable';
export const keepTimetable = (slots) => AsyncStorage.setItem(TIMETABLE, JSON.stringify(slots || [])).catch(() => {});
const keptTimetable = async () => {
  try {
    return JSON.parse((await AsyncStorage.getItem(TIMETABLE)) || '[]');
  } catch {
    return [];
  }
};

// Plans every reminder for this person on this phone, when notifications are
// allowed (it never asks: askIfNeeded and Settings do).
// plan: { user, days (study days, 'YYYY-MM-DD'), streak, lang }
export async function armReminders({ user, days = [], streak = 0, lang = 'en' } = {}) {
  if (!native || !user) return;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await channel(lang);
    await cancelOurs();
    const fr = lang === 'fr';
    const L = (en, f) => (fr ? f : en);
    const now = Date.now();
    const [h, m] = String(user.reminderTime || '18:00').split(':').map(Number);
    const dayAt = (ahead, hour = h, minute = m) => {
      const d = new Date();
      d.setDate(d.getDate() + ahead);
      d.setHours(hour, minute, 0, 0);
      return d.getTime();
    };
    const list = [];
    const at = (id, t, title, body, to = 'Home') => t > now + 5 * 60_000 && list.push({ id: PREFIX + id, t, title, body, to });

    // study time, every day (students: at the time they chose, else 18:30)
    if (user.role === 'student') await dailyAt(user.reminderTime || '18:30', user.dailyMinutes || 60, lang).catch(() => {});

    // comeback: 2, 5 and 10 days from now
    const [it, ib] = (IDLE[user.role] || IDLE.student)[fr ? 1 : 0];
    for (const d of [2, 5, 10]) at(`idle-${d}`, dayAt(d), it, ib);

    // access ending: planned again each time the app opens, so they stop once paid
    if (chargesOn(user)) {
      const DAY = 86_400_000;
      const { end, free } = accessEnd(user, now);
      const to = STORE_BUILD ? 'Voucher' : 'Paywall';
      const how = STORE_BUILD ? L('Tap to enter the voucher from your school.', 'Touchez pour entrer le code de votre école.') : L('Tap to pay with MTN MoMo or Orange Money.', 'Touchez pour payer avec MTN MoMo ou Orange Money.');
      const what = free ? L('Your free month', 'Votre mois gratuit') : L('Your Klass8 access', 'Votre accès Klass8');
      const hourOf = (t, hour) => {
        const d = new Date(t);
        d.setHours(hour, 0, 0, 0);
        return d.getTime();
      };
      if (end) {
        const ends = `${what} ${L('ends on', 'se termine le')} ${longDate(end)}.`;
        at('pay-14', hourOf(end - 14 * DAY, 17), L('Two weeks of Klass8 left', 'Plus que deux semaines de Klass8'), `${ends} ${how}`, to);
        for (let k = 7; k >= 2; k--) at(`pay-${k}`, hourOf(end - k * DAY, 17), L(`${k} days of Klass8 left`, `Plus que ${k} jours de Klass8`), `${ends} ${how}`, to);
        at('pay-1', hourOf(end - DAY, 17), `${what} ${L('ends tomorrow', 'se termine demain')}`, how, to);
        if (hourOf(end, 8) < end) at('pay-0', hourOf(end, 8), `${what} ${L('ends today', 'se termine aujourd’hui')}`, how, to);
      }
      for (let k = 1; k <= 7; k++) at(`pay-after-${k}`, hourOf((end || now) + k * DAY, 17), L('Your Klass8 access has ended', 'Votre accès Klass8 est terminé'), how, to);
    }

    if (user.role === 'student') {
      // keep the streak: tonight at 20:00 if not studied today
      if (streak > 0 && !days.includes(iso())) at('streak', dayAt(0, 20, 0), L(`Keep your ${streak}-day streak`, `Gardez votre série de ${streak} jours`), L('A few minutes of revision today keeps it going.', 'Quelques minutes de révision aujourd’hui suffisent.'));

      // work from a teacher, not handed in
      try {
        const r = await get('/v1/me/assignments');
        for (const a of (r.items || []).filter((x) => !x.doneAt && x.dueAt > now).slice(0, 8)) {
          const t = a.dueAt - 18 * 3600_000 > now + 5 * 60_000 ? a.dueAt - 18 * 3600_000 : a.dueAt - 2 * 3600_000;
          at(`due-${a.id}`, t, L(`Due soon: ${a.title}`, `À rendre bientôt : ${a.title}`), L(`${a.className}: hand it in before the deadline.`, `${a.className} : rendez-le avant la date limite.`), 'Exams');
        }
      } catch {
        // offline: the server's reminders cover it
      }

      // the GCE countdown, in the student's exam year
      const g = await gceDate();
      if (g?.date && Number(user.examYear) === Number(g.date.slice(0, 4))) {
        const [y, mo, d] = g.date.split('-').map(Number);
        for (const before of g.exact ? [30, 14, 7, 3, 1] : [30]) {
          const t = new Date(y, mo - 1, d - before, 18, 0, 0, 0).getTime();
          const when = g.exact ? L(`in ${before} day${before > 1 ? 's' : ''}`, `dans ${before} jour${before > 1 ? 's' : ''}`) : L(`in about ${before} days`, `dans environ ${before} jours`);
          at(`gce-${before}`, t, L(`The GCE starts ${when}`, `Le GCE commence ${when}`), before > 6 ? L('Past papers and your weakest topics first.', 'Épreuves passées et chapitres les plus faibles d’abord.') : L('Go over your summaries and check your timetable.', 'Relisez vos résumés et vérifiez votre emploi du temps.'));
        }
      }
    }

    for (const r of list) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { to: r.to } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.t), channelId: 'reminders' },
      });
    }

    // every week
    const weekly = (id, weekday, hour, minute, title, body) =>
      Notifications.scheduleNotificationAsync({
        identifier: PREFIX + id,
        content: { title, body, data: { to: 'Home' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute, channelId: 'reminders' },
      });
    // the study timetable: each study time, every week on its days (1 = Monday;
    // the phone counts 1 = Sunday)
    if (user.role === 'student') {
      for (const s of (await keptTimetable()).slice(0, 21)) {
        const [sh, sm] = String(s.start || '18:00').split(':').map(Number);
        const what = [s.mcq ? L(`${s.mcq} multiple choice`, `${s.mcq} QCM`) : null, s.written ? L(`${s.written} written`, `${s.written} rédigées`) : null].filter(Boolean).join(L(' and ', ' et '));
        for (const d of s.days || []) {
          await weekly(`tt-${s.id}-${d}`, d === 7 ? 1 : d + 1, sh, sm, L(`Study time: ${subjectName(s.subject, 'en')}`, `Heure d’étude : ${subjectName(s.subject, 'fr')}`), L(`${s.minutes} minutes, ${what}. Open Klass8 and press Start.`, `${s.minutes} minutes, ${what}. Ouvrez Klass8 et appuyez sur Commencer.`)).catch(() => {});
        }
      }
    }
    if (user.role === 'parent') await weekly('parent-week', 6, 18, 30, L('Your weekly report is ready', 'Votre rapport de la semaine est prêt'), L('See how your child revised this week.', 'Voyez comment votre enfant a révisé cette semaine.'));
    if (user.role === 'teacher') await weekly('teacher-week', 2, 7, 30, L('Plan your week on Klass8', 'Préparez votre semaine sur Klass8'), L('See who is keeping up, and prepare your lessons with the Assistant.', 'Voyez qui suit, et préparez vos leçons avec l’Assistant.'));
  } catch {
    // reminders are a help, never a reason for the app to fail
  }
}

// Opens the tab a reminder points to when it is tapped (also when the tap
// started the app). `go(to)` navigates.
export function onReminderTap(go) {
  if (!native) return () => {};
  const open = (resp) => {
    const to = resp?.notification?.request?.content?.data?.to;
    if (to) go(to);
  };
  Notifications.getLastNotificationResponseAsync()
    .then((r) => r && open(r))
    .catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
