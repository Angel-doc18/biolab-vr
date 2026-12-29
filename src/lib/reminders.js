// Reminders on the phone, scheduled by the app itself (local notifications):
// they arrive with no internet and need no push service, so everyone gets
// them, with or without an email address. The plan is made again every time
// the app is opened or left, so a "we miss you" reminder only fires if the
// app really stays closed, and a reminder never refers to work already done.
//   study time: every day at the student's chosen time (Settings > Study plan)
//   the study timetable a parent set; parents on Friday 18:30, teachers on
//   Monday 07:30
//   everything else (days to the exam, days since the last visit, a word of
//   encouragement, access, streak, work due): lib/reminderPlan
// News from Klass8 (an announcement, something new in the app) shows on the
// phone at once while the app is open, or as soon as it is opened.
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
import { STUDY } from './motivation';
import { planReminders } from './reminderPlan';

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
  await Notifications.setNotificationChannelAsync('news', {
    name: lang === 'fr' ? 'Nouvelles de Klass8' : 'News from Klass8',
    importance: Notifications.AndroidImportance.HIGH,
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

// One for each day of the week, so the words change from day to day.
async function dailyAt(time, minutes, lang) {
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {}); // the single one of older versions
  const [hour, minute] = String(time).split(':').map(Number);
  const fr = lang === 'fr';
  await Promise.all(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
      Notifications.scheduleNotificationAsync({
        identifier: `${ID}-${weekday}`,
        content: {
          title: fr ? 'C’est l’heure de réviser' : 'Time to study',
          body: `${fr ? 'Votre objectif du jour :' : "Today's goal:"} ${studyTimeLabel(minutes)}. ${STUDY[(weekday + 5) % 7][fr ? 1 : 0]}`,
          data: { to: 'Home' },
        },
        // the phone counts 1 = Sunday
        trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday, hour, minute, channelId: 'reminders' },
      })
    )
  );
}

// On sign-out: nothing for the next person on this phone.
export async function cancelAllReminders() {
  if (!native) return;
  planned = null;
  studyGiven = '';
  shownAt = null;
  known = { gce: known.gce, work: [] };
  await AsyncStorage.multiRemove([TIMETABLE, SHOWN]).catch(() => {});
  const all = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
  await Promise.all(all.map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})));
}

// What the server last said, so the plan is still right with no internet.
const GCE = 'k8:gce';
let known = { gce: null, work: [] };
let dates = null; // asked once a session
const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);
async function learn(user) {
  if (!known.gce) known.gce = await AsyncStorage.getItem(GCE).then((v) => JSON.parse(v || 'null')).catch(() => null);
  if (user.role !== 'student') return;
  dates =
    dates ||
    get('/v1/app/dates', { auth: false })
      .then((r) => {
        known.gce = r.gce || null;
        return AsyncStorage.setItem(GCE, JSON.stringify(known.gce));
      })
      .catch(() => {
        dates = null;
      });
  const work = get('/v1/me/assignments')
    .then((r) => {
      known.work = r.items || [];
    })
    .catch(() => {});
  await within(5000, Promise.all([dates, work])).catch(() => {});
}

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
// The first plan of a session is handed to the phone in full (some phones
// forget alarms when an app is closed); later ones only where they differ, so
// it is quick when the app is being left.
let planned = null; // id -> what the phone was given
let arming = null;
let next = null;
export function armReminders(plan) {
  if (!native || !plan?.user) return Promise.resolve();
  next = plan;
  arming =
    arming ||
    (async () => {
      while (next) {
        const p = next;
        next = null;
        await arm(p).catch(() => {}); // reminders are a help, never a reason for the app to fail
      }
      arming = null;
    })();
  return arming;
}

async function arm({ user, days = [], streak = 0, lang = 'en' }) {
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;
  await channel(lang);
  const first = !planned;
  const give = async () => {
    const want = new Map();
    const { DATE, WEEKLY } = Notifications.SchedulableTriggerInputTypes;
    for (const r of planReminders({ user, days, streak, lang, gce: known.gce, assignments: known.work, today: iso() })) want.set(PREFIX + r.id, { ...r, trigger: { type: DATE, date: r.t, channelId: 'reminders' } });
    for (const r of await everyWeek(user, lang)) want.set(PREFIX + r.id, { ...r, to: 'Home', trigger: { type: WEEKLY, weekday: r.weekday, hour: r.hour, minute: r.minute, channelId: 'reminders' } });
    const before = planned || new Map((await Notifications.getAllScheduledNotificationsAsync()).filter((n) => String(n.identifier).startsWith(PREFIX)).map((n) => [n.identifier, '']));
    const now = new Map([...want].map(([id, r]) => [id, JSON.stringify([r.title, r.body, r.to, r.trigger])]));
    const change = [...want].filter(([id]) => before.get(id) !== now.get(id));
    planned = now;
    for (let i = 0; i < change.length; i += 12) {
      await Promise.all(
        change.slice(i, i + 12).map(([identifier, r]) =>
          Notifications.scheduleNotificationAsync({ identifier, content: { title: r.title, body: r.body, data: { to: r.to } }, trigger: r.trigger }).catch(() => planned?.delete(identifier))
        )
      );
    }
    await Promise.all([...before.keys()].filter((id) => !want.has(id)).map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => {})));
  };
  // at once with what is known, then again when the server has answered
  if (!first) await give();
  await learn(user);
  await give();
  // study time, every day (students: at the time they chose, else 18:30)
  const study = user.role === 'student' ? JSON.stringify([user.reminderTime || '18:30', user.dailyMinutes || 60, lang]) : '';
  if (study && (first || study !== studyGiven)) {
    await dailyAt(user.reminderTime || '18:30', user.dailyMinutes || 60, lang);
    studyGiven = study;
  }
}
let studyGiven = '';

// The ones that come back every week, on a weekday (1 = Sunday).
async function everyWeek(user, lang) {
  const L = (en, f) => (lang === 'fr' ? f : en);
  if (user.role === 'parent') return [{ id: 'parent-week', weekday: 6, hour: 18, minute: 30, title: L('Your weekly report is ready', 'Votre rapport de la semaine est prêt'), body: L('See how your child revised this week.', 'Voyez comment votre enfant a révisé cette semaine.') }];
  if (user.role === 'teacher') return [{ id: 'teacher-week', weekday: 2, hour: 7, minute: 30, title: L('Plan your week on Klass8', 'Préparez votre semaine sur Klass8'), body: L('See who is keeping up, and prepare your lessons with the Assistant.', 'Voyez qui suit, et préparez vos leçons avec l’Assistant.') }];
  if (user.role !== 'student') return [];
  // the study timetable: each study time, every week on its days (1 = Monday)
  const list = [];
  for (const s of (await keptTimetable()).slice(0, 21)) {
    const [hour, minute] = String(s.start || '18:00').split(':').map(Number);
    const what = [s.mcq ? L(`${s.mcq} multiple choice`, `${s.mcq} QCM`) : null, s.written ? L(`${s.written} written`, `${s.written} rédigées`) : null].filter(Boolean).join(L(' and ', ' et '));
    for (const d of s.days || []) list.push({ id: `tt-${s.id}-${d}`, weekday: d === 7 ? 1 : d + 1, hour, minute, title: L(`Study time: ${subjectName(s.subject, 'en')}`, `Heure d’étude : ${subjectName(s.subject, 'fr')}`), body: L(`${s.minutes} minutes, ${what}. Open Klass8 and press Start.`, `${s.minutes} minutes, ${what}. Ouvrez Klass8 et appuyez sur Commencer.`) });
  }
  return list;
}

// Shows what Klass8 sent since the last time (an announcement, something new,
// a payment received) on the phone itself, at once. items: from
// /v1/notifications. The newest three, never the same one twice.
const SHOWN = 'k8:notif:shownAt';
let shownAt = null;
export async function newsSince() {
  if (shownAt == null) shownAt = Number(await AsyncStorage.getItem(SHOWN).catch(() => 0)) || Date.now() - 2 * 86_400_000;
  return shownAt;
}
export async function showNews(items, lang = 'en') {
  if (!native || !items?.length) return;
  const since = await newsSince();
  const fresh = items.filter((n) => !n.read && n.createdAt > since && n.kind !== 'exam'); // the phone counts the days itself
  const newest = Math.max(since, ...items.map((n) => n.createdAt));
  if (newest === since) return;
  shownAt = newest;
  await AsyncStorage.setItem(SHOWN, String(newest)).catch(() => {});
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await channel(lang);
    for (const n of fresh.sort((a, b) => b.createdAt - a.createdAt).slice(0, 3).reverse()) {
      await Notifications.scheduleNotificationAsync({ identifier: `news-${n.id}`, content: { title: n.title, body: n.body, data: { to: 'Notifications' } }, trigger: Platform.OS === 'android' ? { channelId: 'news' } : null });
    }
  } catch {
    // they are in the Notifications page all the same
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
