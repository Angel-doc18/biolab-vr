import { useEffect, useState } from 'react';
import { Ic, P, T, V } from './kit';
import { useL } from '../i18n';
import { PLANS } from '../data/plan';
import { get } from '../api/client';

// The platform charges in plain sight for students, on Home and Me: the price
// and a Pay button, so nobody has to look for where to pay. Shown only while
// the charges are on (the server sends trialUntil only then); admins, parents
// and teachers never pay.
const STORE_BUILD = process.env.EXPO_PUBLIC_STORE === 'play';
const longDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const daysBetween = (from, to) => Math.ceil((to - from) / 86_400_000);

// The prices an admin set, from the server; the last ones seen are kept while
// the app is open, and the built-in prices are used until the first answer.
let lastPlans = null;
export function usePlans() {
  const [plans, setPlans] = useState(lastPlans || PLANS);
  useEffect(() => {
    let live = true;
    get('/v1/billing/plans', { auth: false })
      .then((r) => {
        if (!r?.plans?.month || !r?.plans?.year) return;
        lastPlans = r.plans;
        if (live) setPlans(r.plans);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return plans;
}

// quiet: only when something needs doing soon (Home): paid or free time
// ending within a week, or nothing left.
export default function ChargesCard({ user, onPress, quiet = false }) {
  const L = useL();
  // Read the clock once when the card appears; the screen re-mounts it when opened again.
  const [now] = useState(() => Date.now());
  if (!user || !['student', 'parent', 'teacher'].includes(user.role) || user.isAdmin || user.trialUntil == null) return null;
  const paidUntil = user.proUntil && user.proUntil > now ? user.proUntil : null;
  const WEEK = 7 * 86_400_000;
  if (quiet && paidUntil && paidUntil - now > WEEK) return null;
  if (quiet && !paidUntil && user.trialUntil - now > WEEK) return null;

  // one small line (owner, 2026-12-17: the reminder must not be big); the
  // prices are on the payment screen it opens
  const Row = ({ icon, text, action, strong }) => (
    <P
      c={`flex-row items-center gap-space-sm px-space-md py-2.5 rounded-xl ${strong ? 'bg-primary-container' : 'bg-surface-container-low border border-outline-variant'}`}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${text}. ${action}`}
    >
      <Ic n={icon} s={18} c={strong ? 'on-primary' : 'primary-container'} fill={icon === 'verified'} />
      <T c={`flex-1 font-label-md text-label-md ${strong ? 'text-on-primary' : 'text-on-surface'}`} style={{ fontWeight: '700' }} numberOfLines={1}>
        {text}
      </T>
      <T c={`font-label-md text-label-md ${strong ? 'text-on-primary' : 'text-primary-container'}`} style={{ fontWeight: '800' }}>
        {action}
      </T>
      <Ic n="chevron_right" s={18} c={strong ? 'on-primary' : 'outline'} />
    </P>
  );

  if (paidUntil) {
    return (
      <Row
        icon="verified"
        text={`${STORE_BUILD ? L('Full access until', 'Accès complet jusqu’au') : L('Paid until', 'Payé jusqu’au')} ${longDate(paidUntil)}`}
        action={STORE_BUILD ? L('Voucher', 'Code') : L('Add time', 'Prolonger')}
      />
    );
  }

  const left = user.trialUntil > now ? daysBetween(now, user.trialUntil) : 0;
  // The server can start the charges at sign-up (no free period).
  const hadFree = user.trialUntil - (user.createdAt || 0) >= 86_400_000;
  const text =
    left > 1
      ? `${L('Free month', 'Mois gratuit')}: ${left} ${L('days left', 'jours restants')}`
      : left === 1
      ? L('Your free month ends tomorrow', 'Votre mois gratuit se termine demain')
      : hadFree
      ? L('Your free month has ended', 'Votre mois gratuit est terminé')
      : STORE_BUILD
      ? L('Enter a voucher to continue', 'Entrez un code pour continuer')
      : L('Payment due', 'Paiement à faire');
  return <Row icon={STORE_BUILD ? 'redeem' : 'payments'} text={text} action={STORE_BUILD ? L('Voucher', 'Code') : L('Pay', 'Payer')} strong={left <= 1} />;
}
