// What Klass8 will say on this phone, and when. Only decides: lib/reminders
// hands the list to the phone. Made again each time the app is opened or left,
// so "now" is the last visit, and the days since then are exact.
// Times are the phone's own. In a day, at most:
//   morning (06:30, 08:30 at the weekend): the days left to the exam (students
//     in an exam class: Form 5 and Upper Sixth), or a word of encouragement
//   afternoon (16:00): how many days since the app was last opened
//   17:00: access ending or ended
//   the study time a student chose (lib/reminders), and 20:00 to save a streak
import { AWAY, EXAM_FAR, EXAM_LAST, EXAM_NEAR, MESSAGES } from './motivation';
import { examName } from '../data/subjects';
import { firstName } from '../state/selectors';
import { accessEnd, chargesOn, longDate } from './payments';

const DAY = 86_400_000;
const EXAM_CLASSES = ['Form 5', 'Upper Sixth', '3e', '1re', 'Tle'];
export const AWAY_DAYS = [2, 3, 5, 7, 10, 14, 21, 30, 45, 60, 90];

const localDay = (t) => {
  const d = new Date(t);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
};

// The next exam of a student in an exam class: { days (from the day of t),
// exact, name }, or null. The GCE date comes from the server (set by the CTO);
// until it is set, and for the francophone exams, it is about 1 June.
export function examAhead(user, gce, t = Date.now()) {
  if (user?.role !== 'student' || !EXAM_CLASSES.includes(user.className)) return null;
  const gceClass = ['Form 5', 'Upper Sixth'].includes(user.className);
  const today = localDay(t);
  const at = (date) => Date.parse(`${date}T00:00:00Z`) / DAY;
  let exact = false;
  let day = null;
  if (gceClass && /^\d{4}-\d{2}-\d{2}$/.test(gce?.date || '') && at(gce.date) >= today) {
    day = at(gce.date);
    exact = !!gce.exact;
  } else {
    const y = new Date(t).getFullYear();
    day = at(`${y}-06-01`);
    if (day < today) day = at(`${y + 1}-06-01`);
  }
  const name = examName(user);
  // from August: just after an exam, the next one is not theirs yet
  if (day - today > 300) return null;
  return { days: day - today, exact, name: name.startsWith('GCE') ? 'GCE' : name };
}

// → [{ id, t, title, body, to }], soonest first
export function planReminders({ user, days = [], streak = 0, lang = 'en', now = Date.now(), gce = null, assignments = [], today = null }) {
  const fr = lang === 'fr';
  const L = (en, f) => (fr ? f : en);
  const name = firstName(user.name);
  const role = MESSAGES[user.role] ? user.role : 'student';
  const list = [];
  const add = (id, t, title, body, to = 'Home') => {
    if (t > now + 5 * 60_000) list.push({ id, t, title, body, to });
  };
  const at = (ahead, hour, minute = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + ahead);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  };
  const weekday = (ahead) => new Date(at(ahead, 12)).getDay(); // 0 Sunday
  const morning = (ahead) => ([0, 6].includes(weekday(ahead)) ? at(ahead, 8, 30) : at(ahead, 6, 30));
  const busy = new Set(); // days with a message about access

  // how long since the app was opened
  const away = AWAY[role];
  AWAY_DAYS.forEach((d, i) => {
    add(`idle-${d}`, at(d, 16), L(`${name}, you have not opened Klass8 for ${d} days`, `${name}, vous n’avez pas ouvert Klass8 depuis ${d} jours`), away[i % away.length][fr ? 1 : 0]);
  });

  // access ending, then ended
  if (chargesOn(user)) {
    const { end, free } = accessEnd(user, now);
    const to = 'Paywall';
    const how = L('Tap to pay with MTN MoMo or Orange Money.', 'Touchez pour payer avec MTN MoMo ou Orange Money.');
    const what = free ? L('Your free month', 'Votre mois gratuit') : L('Your Klass8 access', 'Votre accès Klass8');
    const hourOf = (t, hour) => {
      const d = new Date(t);
      d.setHours(hour, 0, 0, 0);
      return d.getTime();
    };
    const pay = (id, t, title, body) => {
      busy.add(localDay(t) - localDay(now));
      add(id, t, title, body, to);
    };
    if (end) {
      const ends = `${what} ${L('ends on', 'se termine le')} ${longDate(end)}.`;
      pay('pay-14', hourOf(end - 14 * DAY, 17), L('Two weeks of Klass8 left', 'Plus que deux semaines de Klass8'), `${ends} ${how}`);
      for (let k = 7; k >= 2; k--) pay(`pay-${k}`, hourOf(end - k * DAY, 17), L(`${k} days of Klass8 left`, `Plus que ${k} jours de Klass8`), `${ends} ${how}`);
      pay('pay-1', hourOf(end - DAY, 17), `${what} ${L('ends tomorrow', 'se termine demain')}`, how);
      if (hourOf(end, 8) < end) pay('pay-0', hourOf(end, 8), `${what} ${L('ends today', 'se termine aujourd’hui')}`, how);
    }
    for (let k = 1; k <= 7; k++) pay(`pay-after-${k}`, hourOf((end || now) + k * DAY, 17), L('Your Klass8 access has ended', 'Votre accès Klass8 est terminé'), how);
  }

  // the exam countdown: Monday, Wednesday and Saturday, then every day of the
  // last 60. After two weeks away, once a week until the last 30 days.
  // An estimated date is worded "about", and stops 10 days before it.
  const counted = new Set();
  const exam = examAhead(user, gce, now);
  if (exam) {
    for (let a = 0; a <= exam.days; a++) {
      const left = exam.days - a;
      if (!exam.exact && left < 10) break;
      const day = weekday(a);
      const due = left <= 30 || (a > 14 ? day === 1 : left <= 60 || [1, 3, 6].includes(day));
      if (!due) continue;
      const title = left === 0 ? L(`The ${exam.name} starts today`, `${exam.name} : c’est aujourd’hui`) : left === 1 ? L(`The ${exam.name} starts tomorrow`, `${exam.name} : c’est demain`) : `${exam.exact ? '' : L('About ', 'Environ ')}${left} ${L(`days to the ${exam.name}`, `jours avant le ${exam.name}`)}`;
      const turn = left <= 60 ? left : Math.floor(left / 7) * 3 + [6, 3, 1].indexOf(day); // the next tip each time
      const tips = left <= 7 ? EXAM_LAST : left <= 60 ? EXAM_NEAR : EXAM_FAR;
      const body = left === 0 ? L('You have worked for this. Read each question twice, and good luck.', 'Vous avez travaillé pour cela. Lisez chaque question deux fois, et bonne chance.') : `${name}${L(', ', ', ')}${lower(tips[turn % tips.length][fr ? 1 : 0])}`;
      add(`gce-${left}`, morning(a), title, body);
      counted.add(a);
    }
  }

  // encouragement: students each morning for two weeks, then on Saturdays;
  // the others on Tuesday and Saturday
  const words = MESSAGES[role];
  let n = role === 'student' ? localDay(now) : Math.floor(localDay(now) / 3);
  for (let a = 1; a <= 56; a++) {
    n += role === 'student' || [2, 6].includes(weekday(a)) ? 1 : 0;
    if (counted.has(a) || busy.has(a)) continue;
    if (role === 'student' ? a > 14 && weekday(a) !== 6 : ![2, 6].includes(weekday(a)) || a > 28) continue;
    const m = words[n % words.length];
    add(`word-${a}`, morning(a), (fr ? m[2] : m[0]).replace('{name}', name), fr ? m[3] : m[1]);
  }

  if (user.role === 'student') {
    // keep the streak: tonight at 20:00 if not studied today
    if (streak > 0 && !days.includes(today)) add('streak', at(0, 20), L(`Keep your ${streak}-day streak`, `Gardez votre série de ${streak} jour${streak > 1 ? 's' : ''}`), L('A few minutes of revision today keeps it going.', 'Quelques minutes de révision aujourd’hui suffisent.'));
    // work from a teacher, not handed in
    for (const a of assignments.filter((x) => !x.doneAt && x.dueAt > now).slice(0, 8)) {
      const t = a.dueAt - 18 * 3600_000 > now + 5 * 60_000 ? a.dueAt - 18 * 3600_000 : a.dueAt - 2 * 3600_000;
      add(`due-${a.id}`, t, L(`Due soon: ${a.title}`, `À rendre bientôt : ${a.title}`), L(`${a.className}: hand it in before the deadline.`, `${a.className} : rendez-le avant la date limite.`), 'Exams');
    }
  }
  return list.sort((a, b) => a.t - b.t);
}

const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
