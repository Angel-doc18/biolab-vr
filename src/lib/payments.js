// Shared by the platform charges screens (Plans, Pay, Voucher).

// The build published on Google Play takes no payment inside the app: "Pay now"
// opens the payment page in the browser (lib/payPage).
export const STORE_BUILD = process.env.EXPO_PUBLIC_STORE === 'play';

export const PROVIDERS = [
  { id: 'mobile money', name: 'MTN MoMo', ussd: '*126#' },
  { id: 'orange money', name: 'Orange Money', ussd: '#150#' },
];

// Cameroon mobile numbers: MTN 67/650-654, Orange 69/655-659. Null for the
// others (68, 640): the person chooses the network.
export function operatorFor(d) {
  if (/^67\d{7}$/.test(d) || /^65[0-4]\d{6}$/.test(d)) return 'mobile money';
  if (/^69\d{7}$/.test(d) || /^65[5-9]\d{6}$/.test(d)) return 'orange money';
  return null;
}

export const longDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// Where a student stands, from the server's user: the free month still running
// (and nothing paid on top), or paid until a date.
export function accessState(user, now) {
  const paidUntil = user?.proUntil && user.proUntil > now ? user.proUntil : null;
  const freeUntil = !paidUntil && user?.trialUntil && user.trialUntil > now ? user.trialUntil : null;
  const hadFree = !!user?.trialUntil && user.trialUntil - (user.createdAt || 0) >= 86_400_000;
  return { paidUntil, freeUntil, hadFree };
}

// Reminders before access ends (the popup in the app and the phone's
// notifications): once when two weeks are left, then every day from the last
// week until they pay, and every day after it has ended. Only while the charges
// are on (the server sends trialUntil only then), for the accounts that pay.
const DAY = 86_400_000;
export const chargesOn = (user) => !!user && ['student', 'parent', 'teacher'].includes(user.role) && !user.isAdmin && !user.preview && user.trialUntil != null;
export function accessEnd(user, now) {
  const { paidUntil, freeUntil } = accessState(user, now);
  return { end: paidUntil || freeUntil || null, free: !paidUntil && !!freeUntil };
}
// calendar days on the phone's clock: 0 = it ends today, 1 = tomorrow
const startOf = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const daysLeft = (end, now) => Math.max(0, Math.round((startOf(end) - startOf(now)) / DAY));
const dayOf = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
// seen: what this phone already showed { end, two, day }. Returns the reminder
// to show now, or null; `mark` is what to keep once it is shown.
export function reminderDue(user, now, seen = {}) {
  if (!chargesOn(user)) return null;
  const { end, free } = accessEnd(user, now);
  const day = dayOf(now);
  if (!end) return seen.day === day && seen.end == null ? null : { kind: 'ended', left: 0, free: false, end: null, mark: { end: null, two: false, day } };
  const left = daysLeft(end, now);
  if (left > 14) return null;
  const same = seen.end === end;
  if (left > 7) return same && seen.two ? null : { kind: 'two', left, free, end, mark: { end, two: true, day } };
  return same && seen.day === day ? null : { kind: 'week', left, free, end, mark: { end, two: same && !!seen.two, day } };
}
