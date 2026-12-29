import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { AppState, Modal } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { MARK_COLORS } from '../../ui/brand';
import { get, post } from '../../api/client';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { PLANS as LOCAL_PLANS, fcfa } from '../../data/plan';
import { STORE_BUILD, accessState, longDate } from '../../lib/payments';
import { usePayPage } from '../../lib/payPage';
import { usePlans } from '../../ui/ChargesCard';

export { operatorFor } from '../../lib/payments';

const DAY = 86_400_000;

// One plan to choose. The free month is drawn in the brand navy so it is the
// first thing seen; paid plans are plain cards.
function PlanCard({ on, free, title, price, note, badge, onPress }) {
  const fg = free ? 'text-on-primary' : 'text-on-surface';
  const sub = free ? 'text-on-primary' : 'text-on-surface-variant';
  return (
    <P
      c={`rounded-xl p-space-md gap-space-xs ${free ? 'bg-primary-container' : on ? 'bg-surface-container-low' : 'bg-surface-container-lowest'} ${on ? 'border-2 border-primary-container' : 'border border-outline-variant'}`}
      style={free && on ? { borderColor: MARK_COLORS.amber } : null}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      aria-checked={on}
      accessibilityLabel={`${title}, ${price}`}
      scale={1}
    >
      <V c="flex-row items-center gap-space-sm">
        <V
          c={`w-6 h-6 rounded-full items-center justify-center ${on ? '' : 'border-2'} ${free ? 'border-on-primary' : 'border-outline-variant'}`}
          style={on ? { backgroundColor: free ? MARK_COLORS.amber : '#043480' } : null}
        >
          {on && <Ic n="check" s={16} c={free ? 'primary-container' : 'on-primary'} />}
        </V>
        <T c={`font-headline-sm text-headline-sm ${fg} flex-1`} style={{ fontWeight: '700' }}>
          {title}
        </T>
        <T c={`font-headline-sm text-headline-sm ${fg}`} style={{ fontWeight: '700' }}>
          {price}
        </T>
      </V>
      {!!badge && (
        <V c="self-start ml-9 px-2 py-0.5 rounded-full" style={{ backgroundColor: free ? MARK_COLORS.amber : '#e8eefc' }}>
          <T c="font-label-sm text-label-sm" style={{ fontWeight: '700', color: MARK_COLORS.navy }}>
            {badge}
          </T>
        </V>
      )}
      <T c={`font-body-sm text-body-sm ${sub} pl-9`} style={{ lineHeight: 20, opacity: free ? 0.92 : 1 }}>
        {note}
      </T>
    </P>
  );
}

// How many months to pay on the monthly plan, 1 to 11 (12 is the yearly plan).
function Months({ L, months, setMonths }) {
  const step = (d) => setMonths((m) => Math.min(11, Math.max(1, m + d)));
  return (
    <V c="flex-row items-center gap-space-sm px-space-md py-space-sm rounded-xl bg-surface-container-lowest border border-outline-variant">
      <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
        {L('How many months?', 'Combien de mois ?')}
      </T>
      <P c="w-11 h-11 rounded-xl bg-surface-container-low items-center justify-center" onPress={() => step(-1)} disabled={months <= 1} accessibilityLabel={L('One month less', 'Un mois de moins')}>
        <Ic n="remove" s={22} c="primary-container" />
      </P>
      <T c="w-10 text-center font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }} accessibilityLiveRegion="polite">
        {months}
      </T>
      <P c="w-11 h-11 rounded-xl bg-surface-container-low items-center justify-center" onPress={() => step(1)} disabled={months >= 11} accessibilityLabel={L('One month more', 'Un mois de plus')}>
        <Ic n="add" s={22} c="primary-container" />
      </P>
    </V>
  );
}

function WhoRow({ on, title, sub, warn, onPress }) {
  return (
    <P c={`flex-row items-center gap-space-sm px-space-md py-space-sm rounded-xl border ${on ? 'border-primary-container bg-surface-container-low' : 'border-outline-variant bg-surface-container-lowest'}`} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} scale={1}>
      <V c={`w-6 h-6 rounded-md items-center justify-center ${on ? 'bg-primary-container' : 'border-2 border-outline-variant'}`}>{on && <Ic n="check" s={16} c="on-primary" />}</V>
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
          {title}
        </T>
        {!!sub && <T c={`font-body-sm text-body-sm ${warn ? 'text-error' : 'text-on-surface-variant'}`}>{sub}</T>}
      </V>
    </P>
  );
}

// For a parent: who this payment is for, themselves and any of their children.
function WhoFor({ L, kids, selfOn, setSelfOn, picked, toggle }) {
  const status = (a) =>
    !a
      ? ''
      : a.paidUntil
        ? `${L('Paid until', 'Payé jusqu’au')} ${longDate(a.paidUntil)}`
        : a.open
          ? `${L('Free month until', 'Mois gratuit jusqu’au')} ${longDate(a.until)}`
          : L('Platform charges due', 'Frais de plateforme à payer');
  return (
    <V c="gap-space-xs">
      <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
        {L('Who are you paying for?', 'Pour qui payez-vous ?')}
      </T>
      <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Tick each child to pay for, and yourself if you also want the lessons. One payment covers everyone ticked.', 'Cochez chaque enfant, et vous-même si vous voulez aussi les leçons. Un seul paiement pour tous.')}</T>
      {kids.map((k) => (
        <WhoRow key={k.student.id} on={picked.has(k.student.id)} title={k.student.name} sub={status(k.access)} warn={k.access && !k.access.open} onPress={() => toggle(k.student.id)} />
      ))}
      <WhoRow on={selfOn} title={L('Myself', 'Moi-même')} sub={L('Lessons, practicals and the tutor on your own account', 'Leçons, TP et tuteur sur votre propre compte')} onPress={() => setSelfOn((v) => !v)} />
    </V>
  );
}

// The platform charges: choose a plan, then pay on the next screen (Pay) or
// enter a school voucher (Voucher). For a parent, also who it is for (their
// children, themselves). route.params:
//   start  right after setting up the account: the free month comes first
//   gate   the account is locked (AppNavigator); there is no way back
// GCE past papers are free for everyone, paid or not.
function FreePapers({ navigation, L }) {
  return (
    <P c="flex-row items-center gap-space-sm p-space-md rounded-2xl bg-surface-container-lowest border border-surface-container" onPress={() => navigation.navigate('PastPapers')} accessibilityRole="button">
      <V c="w-11 h-11 rounded-xl bg-surface-container-low items-center justify-center">
        <Ic n="history_edu" s={24} c="primary-container" />
      </V>
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
          {L('GCE past papers: free', 'Annales du GCE : gratuites')}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Read them any time, even before you pay.', 'Lisez-les quand vous voulez, même avant de payer.')}</T>
      </V>
      <Ic n="chevron_right" s={22} c="outline" />
    </P>
  );
}

// The Google Play version: the account's access, the prices, and Pay now, which
// opens the payment page in the browser (lib/payPage). The plan is chosen there.
function StoreAccess({ navigation, gate, start, kids = [] }) {
  const { user, pro, logout } = useApp();
  const { pay, busy, error } = usePayPage();
  const plans = usePlans();
  const L = useL();
  const focused = useIsFocused();
  const [now] = useState(() => Date.now());
  const { paidUntil, freeUntil, hadFree } = accessState(user, now);
  useEffect(() => {
    if (gate && pro && focused) navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
  }, [gate, pro, focused, navigation]);
  const enter = () => (start || gate || !navigation.canGoBack() ? navigation.reset({ index: 0, routes: [{ name: 'Main' }] }) : navigation.goBack());
  const full = user?.isAdmin || !['student', 'parent', 'teacher'].includes(user?.role);
  const title = full
    ? L('Full access', 'Accès complet')
    : kids.length
    ? kids.length === 1
      ? L('Pay for your child', 'Payer pour votre enfant')
      : L('Pay for your children', 'Payer pour vos enfants')
    : paidUntil
    ? `${L('Full access until', 'Accès complet jusqu’au')} ${longDate(paidUntil)}`
    : freeUntil
    ? `${L('Free month until', 'Mois gratuit jusqu’au')} ${longDate(freeUntil)}`
    : hadFree
    ? L('Your free month has ended', 'Votre mois gratuit est terminé')
    : L('Payment due', 'Paiement à faire');
  const intro = full
    ? L('Every subject, lesson, practical, 3D model and paper is open on this account.', 'Toutes les matières, leçons, TP, modèles 3D et épreuves sont ouverts sur ce compte.')
    : L('Pay to open every subject, lesson, practical, 3D model and paper, with the tutor and marking. Everything you have done so far is kept.', 'Payez pour ouvrir toutes les matières, leçons, TP, modèles 3D et épreuves, avec le tuteur et la correction. Tout ce que vous avez fait est conservé.');
  const canGoOn = full || !gate || !!paidUntil || !!freeUntil;
  return (
    <Screen
      bg="bg-surface"
      header={<StackHeader close noBack={gate || start} title={L('Platform charges', 'Frais de plateforme')} avatar={false} />}
      footer={
        <V c="px-margin pt-space-sm gap-space-xs" style={{ paddingBottom: 12 }}>
          <ErrorNote error={error} />
          {!full && <Cta variant="dark" icon={null} label={L('Pay now', 'Payer maintenant')} loading={busy} onPress={() => pay(kids.length === 1 ? kids[0] : undefined)} />}
          {canGoOn && (
            <P c="items-center py-space-sm" onPress={enter} hitSlop={8}>
              <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '700' }}>{L('Continue', 'Continuer')}</T>
            </P>
          )}
        </V>
      }
    >
      <V c="pb-space-xl gap-space-lg pt-space-md">
        <V c="gap-space-xs">
          <T c="font-headline-lg text-headline-lg text-on-surface tracking-tight">{title}</T>
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {intro}
          </T>
        </V>
        {!full && (
          <>
            <V c="rounded-xl bg-surface-container-lowest border border-outline-variant">
              {[
                [L('1 month', '1 mois'), plans.month.amount],
                [L('1 year', '1 an'), plans.year.amount],
              ].map(([name, amount], i) => (
                <V key={name} c={`flex-row items-center justify-between p-space-md ${i ? 'border-t border-outline-variant' : ''}`}>
                  <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>{name}</T>
                  <T c="font-headline-sm text-headline-sm text-primary-container" style={{ fontWeight: '800' }}>{fcfa(amount)}</T>
                </V>
              ))}
            </V>
            <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
              {L('Tap Pay now, choose 1 month or 1 year, and pay with MTN MoMo or Orange Money. Then come back here: Klass8 opens by itself.', 'Touchez Payer maintenant, choisissez 1 mois ou 1 an, et payez avec MTN MoMo ou Orange Money. Revenez ensuite ici : Klass8 s’ouvre tout seul.')}
            </T>
            <P c="flex-row items-center gap-space-sm py-space-xs" onPress={() => navigation.navigate('Voucher')} accessibilityRole="button">
              <Ic n="redeem" s={20} c="outline" />
              <T c="flex-1 font-label-md text-label-md text-on-surface-variant">{L('I have a voucher from my school', 'J’ai un code de mon école')}</T>
              <Ic n="chevron_right" s={20} c="outline" />
            </P>
          </>
        )}
        <FreePapers navigation={navigation} L={L} />
        {gate && (
          <V c="flex-row gap-space-md">
            <P c="py-space-xs" onPress={() => navigation.navigate('Settings')} hitSlop={8}>
              <T c="font-label-md text-label-md text-primary-container">{L('Settings', 'Paramètres')}</T>
            </P>
            <P c="py-space-xs" onPress={logout} hitSlop={8}>
              <T c="font-label-md text-label-md text-primary-container">{L('Sign out', 'Se déconnecter')}</T>
            </P>
          </V>
        )}
      </V>
    </Screen>
  );
}

export default function Paywall(props) {
  return STORE_BUILD ? <StoreAccess navigation={props.navigation} gate={!!props.route.params?.gate} start={!!props.route.params?.start} kids={props.route.params?.for} /> : <PlansScreen {...props} />;
}

function PlansScreen({ navigation, route }) {
  const { user, pro, logout } = useApp();
  const gate = !!route.params?.gate;
  const start = !!route.params?.start;
  const L = useL();
  const focused = useIsFocused();
  const [plans, setPlans] = useState(null);
  const [paywall, setPaywall] = useState(true);
  const [open, setOpen] = useState(true);
  const [now] = useState(() => Date.now());
  const { paidUntil, freeUntil, hadFree } = accessState(user, now);
  const [choice, setChoice] = useState(freeUntil ? 'free' : 'year');
  const [licence, setLicence] = useState(false);
  // A parent paying for children: route.params.for may name the children to start with.
  // (a teacher who follows a child pays for them the same way)
  const parent = user?.role === 'parent' || user?.role === 'teacher';
  const [kids, setKids] = useState([]);
  const [picked, setPicked] = useState(() => new Set(route.params?.for || []));
  const [selfOn, setSelfOn] = useState(() => !(route.params?.for || []).length);
  useEffect(() => {
    if (!parent) return;
    get('/v1/parent/children')
      .then((r) => setKids(r.items || []))
      .catch(() => {});
  }, [parent]);
  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const forKids = parent && picked.size > 0;
  const [months, setMonths] = useState(1);
  const count = parent ? picked.size + (selfOn ? 1 : 0) : 1;
  const [toast, showToast] = useToast();

  // Prices and whether payments are open come from the server, asked again
  // each time this screen is shown and when the app comes back to the front.
  const loadPlans = useCallback(() => {
    get('/v1/billing/plans', { auth: false })
      .then((r) => {
        setPlans(r.plans);
        setPaywall(r.paywall !== false);
        setOpen(r.paymentsOpen);
      })
      .catch(() => {});
  }, []);
  useFocusEffect(loadPlans);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && loadPlans());
    return () => sub.remove();
  }, [loadPlans]);

  // On the "payment due" screen, once the account is open (paid on another
  // phone, a voucher, days from an admin), go straight into the app.
  useEffect(() => {
    if (gate && pro && focused) navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
  }, [gate, pro, focused, navigation]);

  const P_ = plans || LOCAL_PLANS;
  const enter = () => (start || gate || !navigation.canGoBack() ? navigation.reset({ index: 0, routes: [{ name: 'Main' }] }) : navigation.goBack());
  const effective = forKids && choice === 'free' ? 'year' : choice;
  const go = () =>
    effective === 'free'
      ? enter()
      : navigation.navigate('Pay', {
          plan: effective,
          months: effective === 'month' ? months : 1,
          ...(forKids ? { for: [...picked], self: selfOn, names: kids.filter((k) => picked.has(k.student.id)).map((k) => k.student.name) } : {}),
        });

  // The founder's and the CTO's preview accounts stay free, but they can still
  // make a real payment here, to test paying exactly as users do.
  const testPay = !!user?.preview && !!paywall;
  const noCharges = (user?.isAdmin && !testPay) || !['student', 'parent', 'teacher'].includes(user?.role) || !paywall;
  const title = gate
    ? hadFree
      ? L('Your free month has ended', 'Votre mois gratuit est terminé')
      : L('Payment due', 'Paiement à faire')
    : start
    ? L('Choose how to start', 'Choisissez comment commencer')
    : L('Choose your plan', 'Choisissez votre formule');
  const intro = testPay
    ? L('This preview account stays free. You can still pay here to test the payment exactly as users do: the money is real and goes to Klass8.', 'Ce compte d’aperçu reste gratuit. Vous pouvez quand même payer ici pour tester le paiement comme les utilisateurs : l’argent est réel et va à Klass8.')
    : user?.isAdmin
    ? L('Admin accounts do not pay platform charges.', 'Les comptes administrateurs ne paient pas de frais de plateforme.')
    : noCharges
    ? L('Everything is open while Klass8 is being tested, so you do not need to pay yet.', 'Tout est ouvert pendant les tests de Klass8, vous n’avez donc pas encore besoin de payer.')
    : paidUntil
    ? `${L('Klass8 is open on your account until', 'Klass8 est ouvert sur votre compte jusqu’au')} ${longDate(paidUntil)}. ${L('Paying again adds the days to this date.', 'Un nouveau paiement ajoute ses jours à cette date.')}`
    : gate
    ? L('Choose a plan to keep using Klass8. Everything you have done so far is kept.', 'Choisissez une formule pour continuer à utiliser Klass8. Tout ce que vous avez fait est conservé.')
    : L('Every subject, lesson, practical, 3D model and paper, with the tutor and marking.', 'Toutes les matières, leçons, TP, modèles 3D et épreuves, avec le tuteur et la correction.');

  const yearEnd = freeUntil ? (user.createdAt || now) + 365 * DAY : null;
  const label =
    effective === 'free'
      ? start
        ? L('Start my free month', 'Commencer mon mois gratuit')
        : L('Continue with my free month', 'Continuer avec mon mois gratuit')
      : count === 0
        ? L('Choose who you are paying for', 'Choisissez pour qui vous payez')
        : `${L('Continue to payment', 'Continuer vers le paiement')}: ${fcfa((P_[effective]?.amount || 0) * count * (effective === 'month' ? months : 1))}${count > 1 ? ` (${count} ${L('accounts', 'comptes')})` : ''}`;

  return (
    <V c="flex-1">
      <Screen
        bg="bg-surface"
        header={<StackHeader close noBack={gate || start} title={L('Platform charges', 'Frais de plateforme')} avatar={false} />}
        footer={
          <V c="px-margin pt-space-sm gap-space-xs" style={{ paddingBottom: 12 }}>
            {noCharges ? (
              <Cta variant="dark" icon={null} label={L('Continue', 'Continuer')} onPress={enter} />
            ) : (
              <>
                {choice !== 'free' && !open && (
                  <T c="font-body-sm text-body-sm text-error">{L('Mobile money payments are not open yet. A school voucher works now.', 'Les paiements mobile money ne sont pas encore ouverts. Un code d’école fonctionne déjà.')}</T>
                )}
                <Cta variant="dark" icon={null} label={label} disabled={effective !== 'free' && count === 0} onPress={go} />
              </>
            )}
          </V>
        }
      >
        <V c="pb-space-xl gap-space-lg pt-space-md">
          <V c="gap-space-xs">
            <T c="font-headline-lg text-headline-lg text-on-surface tracking-tight">{title}</T>
            <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
              {intro}
            </T>
          </V>

          {!noCharges && gate && <FreePapers navigation={navigation} L={L} />}

          {!noCharges && parent && kids.length > 0 && <WhoFor L={L} kids={kids} selfOn={selfOn} setSelfOn={setSelfOn} picked={picked} toggle={toggle} />}

          {!noCharges && (
            <V c="gap-space-sm" accessibilityRole="radiogroup">
              {!!freeUntil && !forKids && (
                <PlanCard
                  free
                  on={choice === 'free'}
                  onPress={() => setChoice('free')}
                  title={L('Free month', 'Mois gratuit')}
                  price={fcfa(0)}
                  badge={L('FREE', 'GRATUIT')}
                  note={`${L('Everything is open until', 'Tout est ouvert jusqu’au')} ${longDate(freeUntil)}. ${L('Nothing to pay now.', 'Rien à payer maintenant.')}`}
                />
              )}
              {!STORE_BUILD && (
                <>
                  <PlanCard
                    on={effective === 'month'}
                    onPress={() => setChoice('month')}
                    title={effective === 'month' && months > 1 ? `${months} ${L('months', 'mois')}` : L('One month', 'Un mois')}
                    price={`${fcfa((P_.month?.amount || 0) * (effective === 'month' ? months : 1))}${count > 1 ? ` × ${count}` : ''}`}
                    note={
                      forKids
                        ? `${30 * months} ${L('days for each account ticked, added to the time they already have. No automatic renewal.', 'jours pour chaque compte coché, ajoutés au temps restant. Pas de renouvellement automatique.')}`
                        : freeUntil
                          ? `${30 * months} ${L('days, starting when your free month ends. No automatic renewal.', 'jours, à partir de la fin de votre mois gratuit. Pas de renouvellement automatique.')}`
                          : `${30 * months} ${L('days. No automatic renewal.', 'jours. Pas de renouvellement automatique.')}`
                    }
                  />
                  {effective === 'month' && <Months L={L} months={months} setMonths={setMonths} />}
                  <PlanCard
                    on={effective === 'year'}
                    onPress={() => setChoice('year')}
                    title={L('One year', 'Un an')}
                    price={`${fcfa(P_.year?.amount || 0)}${count > 1 ? ` × ${count}` : ''}`}
                    badge={L('Best value', 'Meilleur prix')}
                    note={
                      forKids
                        ? L('365 days for each account ticked, added to the time they already have. Two months free compared with paying each month.', '365 jours pour chaque compte coché, ajoutés au temps restant. Deux mois offerts par rapport au paiement mensuel.')
                        : yearEnd
                        ? `${L('Counts from the day you joined, so it runs until', 'Compte depuis votre inscription, donc jusqu’au')} ${longDate(yearEnd)}. ${L('Two months free compared with paying each month.', 'Deux mois offerts par rapport au paiement mensuel.')}`
                        : L('365 days. Two months free compared with paying each month. No automatic renewal.', '365 jours. Deux mois offerts par rapport au paiement mensuel. Pas de renouvellement automatique.')
                    }
                  />
                </>
              )}
            </V>
          )}

          {!noCharges && (
            <V c="gap-space-xs">
              <P c="flex-row items-center justify-between gap-space-sm py-space-xs" onPress={() => navigation.navigate('Voucher')}>
                <V c="flex-row items-center gap-space-sm flex-1">
                  <Ic n="redeem" s={22} c="primary-container" />
                  <T c="font-label-lg text-label-lg text-on-surface flex-1" style={{ fontWeight: '700' }}>
                    {L('I have a voucher from my school', 'J’ai un code de mon école')}
                  </T>
                </V>
                <Ic n="chevron_right" s={20} c="outline" />
              </P>
              <P c="flex-row items-center justify-between gap-space-sm py-space-xs" onPress={() => setLicence(true)}>
                <V c="flex-row items-center gap-space-sm flex-1">
                  <Ic n="school" s={22} c="primary-container" />
                  <T c="font-label-lg text-label-lg text-on-surface flex-1" style={{ fontWeight: '700' }}>
                    {L('For a whole class or school', 'Pour une classe ou une école')}
                  </T>
                </V>
                <Ic n="chevron_right" s={20} c="outline" />
              </P>
            </V>
          )}

          {gate && (
            <V c="flex-row gap-space-md">
              <P c="py-space-xs" onPress={() => navigation.navigate('Settings')} hitSlop={8}>
                <T c="font-label-md text-label-md text-primary-container">{L('Settings', 'Paramètres')}</T>
              </P>
              <P c="py-space-xs" onPress={logout} hitSlop={8}>
                <T c="font-label-md text-label-md text-primary-container">{L('Sign out', 'Se déconnecter')}</T>
              </P>
            </V>
          )}
        </V>
      </Screen>

      {licence && <LicenceSheet onClose={() => setLicence(false)} onSent={() => (setLicence(false), showToast(L('Request sent. We will contact you.', 'Demande envoyée. Nous vous contacterons.')))} L={L} user={user} />}
      {toast}
    </V>
  );
}

function LicenceSheet({ onClose, onSent, L, user }) {
  const [school, setSchool] = useState(user?.schoolName || '');
  const [students, setStudents] = useState('');
  const [contact, setContact] = useState(user?.phone ? `+${user.phone}` : '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await post('/v1/billing/licence-request', { schoolName: school.trim(), students: parseInt(students, 10), contact: contact.trim(), message: message.trim() || undefined });
      onSent();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <V c="flex-1 justify-end" style={{ backgroundColor: 'rgba(15,23,42,0.45)' }}>
        <V c="bg-surface-container-lowest rounded-t-xl p-space-lg gap-space-sm">
          <T c="font-headline-md text-headline-md text-on-surface" style={{ fontWeight: '700' }}>
            {L('School licence request', 'Demande de licence d’école')}
          </T>
          <Input c="h-12 px-3 rounded-lg bg-surface-container-low text-body-md" placeholder={L('School name', 'Nom de l’école')} value={school} onChangeText={setSchool} maxLength={120} />
          <Input c="h-12 px-3 rounded-lg bg-surface-container-low text-body-md" placeholder={L('Number of students', 'Nombre d’élèves')} value={students} onChangeText={(t) => setStudents(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} />
          <Input c="h-12 px-3 rounded-lg bg-surface-container-low text-body-md" placeholder={L('Phone or email to reach you', 'Téléphone ou e-mail')} value={contact} onChangeText={setContact} maxLength={120} />
          <Input c="h-20 px-3 py-2 rounded-lg bg-surface-container-low text-body-md" placeholder={L('Anything else (optional)', 'Autre chose (facultatif)')} value={message} onChangeText={setMessage} multiline maxLength={500} />
          <ErrorNote error={error} />
          <Cta variant="dark" icon={null} label={L('Send request', 'Envoyer la demande')} loading={busy} onPress={send} />
          <P c="items-center py-2" onPress={onClose}>
            <T c="font-label-md text-label-md text-on-surface-variant">{L('Cancel', 'Annuler')}</T>
          </P>
        </V>
      </V>
    </Modal>
  );
}
