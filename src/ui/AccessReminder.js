// The popup before access ends: once when two weeks are left, then every day
// from the last week until they pay, and every day once it has ended (see
// reminderDue in lib/payments). It shows over the app's tabs, never during
// sign-up or on the payment screens themselves.
//   web app and the APK: "Pay now" opens the payment screen (MTN MoMo, Orange Money)
//   the Google Play app: nothing is sold inside it (Play's payments policy), so
//   the popup says when access ends and opens the voucher screen
import { useCallback, useEffect, useState } from 'react';
import { AppState, Modal } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Cta } from './chrome';
import { Ic, P, T, V } from './kit';
import { usePlans } from './ChargesCard';
import { useApp } from '../state/store';
import { useL } from '../i18n';
import { fcfa } from '../data/plan';
import { STORE_BUILD, longDate, reminderDue } from '../lib/payments';

const KEY = (id) => `k8:access-pop:${id}`;
// where the popup may appear: the tabs, and screens opened from them
const QUIET = ['Splash', 'Welcome', 'Language', 'Register', 'Login', 'Otp', 'Forgot', 'Reset', 'Role', 'SchoolSystem', 'SchoolKind', 'ClassPick', 'ExamYear', 'Series', 'Subjects', 'School', 'CreateClass', 'FollowChild', 'LinkChild', 'PartnerKind', 'SetupDone', 'Paywall', 'Pay', 'Voucher', 'Legal'];

export default function AccessReminder({ navRef }) {
  const { auth } = useApp();
  const user = auth.status === 'authed' ? auth.user : null;
  const L = useL();
  const plans = usePlans();
  const [due, setDue] = useState(null);

  const check = useCallback(async () => {
    if (!user || !navRef.isReady()) return;
    const route = navRef.getCurrentRoute()?.name;
    if (!route || QUIET.includes(route) || route.startsWith('Admin')) return;
    let seen = {};
    try {
      seen = JSON.parse((await AsyncStorage.getItem(KEY(user.id))) || '{}');
    } catch {
      seen = {};
    }
    const r = reminderDue(user, Date.now(), seen);
    if (!r) return;
    AsyncStorage.setItem(KEY(user.id), JSON.stringify(r.mark)).catch(() => {});
    setDue(r);
  }, [user, navRef]);

  useEffect(() => {
    if (!user) return undefined;
    const first = setTimeout(check, 1500); // after the app has settled on its first screen
    const onState = navRef.addListener('state', () => setTimeout(check, 400));
    const app = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      clearTimeout(first);
      onState();
      app.remove();
    };
  }, [user, navRef, check]);

  if (!due || !user) return null;
  const close = () => setDue(null);
  const go = () => {
    setDue(null);
    if (navRef.isReady()) navRef.navigate(STORE_BUILD ? 'Voucher' : 'Paywall');
  };
  const what = due.free ? L('Your free month', 'Votre mois gratuit') : L('Your Klass8 access', 'Votre accès Klass8');
  const title =
    due.kind === 'ended'
      ? L('Your Klass8 access has ended', 'Votre accès Klass8 est terminé')
      : due.left === 0
        ? `${what} ${L('ends today', 'se termine aujourd’hui')}`
        : due.left === 1
          ? `${what} ${L('ends tomorrow', 'se termine demain')}`
          : `${due.left} ${L('days left', 'jours restants')}`;
  const when = due.end ? `${what} ${L('ends on', 'se termine le')} ${longDate(due.end)}. ` : '';
  const body = STORE_BUILD
    ? `${when}${due.kind === 'ended' ? L('Enter the voucher from your school to open every subject, lesson and paper again.', 'Entrez le code de votre école pour rouvrir toutes les matières, leçons et épreuves.') : L('Enter the voucher from your school to keep every subject, lesson and paper open.', 'Entrez le code de votre école pour garder toutes les matières, leçons et épreuves ouvertes.')}`
    : `${when}${L('Pay', 'Payez')} ${fcfa(plans.month.amount)} ${L('a month or', 'par mois ou')} ${fcfa(plans.year.amount)} ${L('a year with MTN MoMo or Orange Money to', 'par an avec MTN MoMo ou Orange Money pour')} ${due.kind === 'ended' ? L('open every subject, lesson and paper again.', 'rouvrir toutes les matières, leçons et épreuves.') : L('keep every subject, lesson and paper open.', 'garder toutes les matières, leçons et épreuves ouvertes.')}`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <V c="flex-1 justify-center px-margin" style={{ backgroundColor: 'rgba(15,23,42,0.5)' }}>
        <V c="bg-surface-container-lowest rounded-3xl p-space-lg gap-space-md" style={{ maxWidth: 440, width: '100%', alignSelf: 'center' }} accessibilityViewIsModal>
          <V c="w-12 h-12 rounded-xl bg-primary-container items-center justify-center">
            <Ic n={STORE_BUILD ? 'redeem' : due.kind === 'ended' ? 'lock' : 'schedule'} s={26} c="on-primary" />
          </V>
          <T c="font-headline-md text-headline-md text-on-surface" accessibilityRole="header">
            {title}
          </T>
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {body}
          </T>
          <Cta label={STORE_BUILD ? L('Enter a voucher', 'Entrer un code') : L('Pay now', 'Payer maintenant')} icon={null} onPress={go} />
          <P c="items-center py-2" onPress={close} accessibilityRole="button" hitSlop={8}>
            <T c="font-label-lg text-label-lg text-on-surface-variant">{L('Later', 'Plus tard')}</T>
          </P>
        </V>
      </V>
    </Modal>
  );
}
