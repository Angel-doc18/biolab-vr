import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, AppState, Linking, Modal, Platform } from 'react-native';
import { C, Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { get, post } from '../../api/client';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { PLANS as LOCAL_PLANS, fcfa } from '../../data/plan';
import { NeedsInternet } from '../../ui/Offline';
import { Toggle } from '../../ui/form';
import { loadPartner } from '../../ui/InviteCard';
import { PROVIDERS, operatorFor } from '../../lib/payments';

// Paying for the plan chosen on the platform charges screen (route.params.plan).
// With Direct Pay ('prompt') the student enters a mobile money number here and
// approves the request on the phone; otherwise ('link') Fapshi's payment page
// opens. Either way this screen waits for Fapshi to confirm.
export default function Pay({ navigation, route }) {
  const { user, refreshMe, refreshQuota } = useApp();
  const L = useL();
  const plan = route.params?.plan === 'month' ? 'month' : route.params?.plan === 'papers' ? 'papers' : 'year';
  const months = plan === 'month' ? Math.min(11, Math.max(1, route.params?.months || 1)) : 1;
  // past papers to download: how many (credits), and the paper unlocked once paid
  const papers = plan === 'papers' ? [1, 2, 5, 10].find((n) => n === route.params?.papers) || 2 : 0;
  const paperId = plan === 'papers' ? route.params?.paperId : null;
  // A parent paying for children: their ids and names, and whether the parent is included.
  const forIds = plan === 'papers' ? [] : route.params?.for || [];
  const self = forIds.length ? !!route.params?.self : true;
  const count = forIds.length + (self ? 1 : 0);
  const whoFor = [...(self && forIds.length ? [L('you', 'vous')] : []), ...(route.params?.names || [])].join(', ');
  const [plans, setPlans] = useState(null);
  const [checkout, setCheckout] = useState('prompt');
  const [open, setOpen] = useState(true);
  const [provider, setProvider] = useState(() => operatorFor((user?.phone || '').replace(/^237/, '')) || 'mobile money');
  const [phone, setPhone] = useState(user?.phone ? user.phone.replace(/^237/, '') : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [payment, setPayment] = useState(null); // { id, status, amount, link }
  // Partner earnings that can pay all or part of this.
  const [earnings, setEarnings] = useState(0);
  const [useEarnings, setUseEarnings] = useState(true);
  useEffect(() => {
    loadPartner(true)
      .then((r) => setEarnings(r?.balance?.available || 0))
      .catch(() => {});
  }, []);
  const poll = useRef(null);

  const loadPlans = useCallback(() => {
    get('/v1/billing/plans', { auth: false })
      .then((r) => {
        setPlans(r.plans);
        setOpen(r.paymentsOpen);
        setCheckout(r.checkout === 'prompt' ? 'prompt' : 'link');
      })
      .catch(() => {});
  }, []);
  useFocusEffect(loadPlans);
  useEffect(() => () => clearTimeout(poll.current), []);

  const unit = plan === 'papers' ? 50 : (plans || LOCAL_PLANS)[plan]?.amount;
  const amount = plan === 'papers' ? 50 * papers : unit ? unit * count * months : unit;
  // The same sums as the server: earnings first, at least 100 FCFA by mobile money.
  let credit = useEarnings && amount ? Math.min(earnings, amount) : 0;
  if (credit < (amount || 0) && (amount || 0) - credit < 100) credit = Math.max(0, (amount || 0) - 100);
  const cash = (amount || 0) - credit;
  const prov = PROVIDERS.find((p) => p.id === provider);
  const planName = plan === 'papers' ? `${papers} ${L('past papers to download', 'épreuves à télécharger')}` : plan === 'year' ? L('One year', 'Un an') : months > 1 ? `${months} ${L('months', 'mois')}` : L('One month', 'Un mois');

  const check = async (id, tries = 0) => {
    try {
      const r = await get(`/v1/billing/payments/${id}`);
      setPayment((p) => ({ ...p, status: r.payment.status }));
      if (r.payment.status === 'SUCCESSFUL') {
        await refreshMe();
        refreshQuota();
        return;
      }
      if (['FAILED', 'EXPIRED', 'REVIEW'].includes(r.payment.status)) return;
    } catch (e) {
      if (e.code !== 'rate_limited' && e.code !== 'offline') {
        setPayment((p) => ({ ...p, error: e.message }));
        return;
      }
    }
    // About 4 minutes for a request on the phone, 15 on the payment page.
    if (tries < (checkout === 'link' ? 150 : 40)) poll.current = setTimeout(() => check(id, tries + 1), 6000);
    else setPayment((p) => ({ ...p, status: 'TIMEOUT' }));
  };

  // Back from Fapshi's payment page (or from approving on the phone): look at
  // once instead of waiting for the next check.
  const pendingId = payment?.status === 'PENDING' ? payment.id : null;
  const latestCheck = useRef(check);
  useEffect(() => {
    latestCheck.current = check;
  });
  useEffect(() => {
    if (!pendingId) return undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      clearTimeout(poll.current);
      latestCheck.current(pendingId);
    });
    return () => sub.remove();
  }, [pendingId]);

  const openPage = (link) => Linking.openURL(link).catch(() => setError(L('The payment page could not be opened. Try again.', 'La page de paiement n’a pas pu s’ouvrir. Réessayez.')));

  const pay = async () => {
    const d = phone.replace(/\D/g, '');
    if (checkout === 'prompt' && cash > 0) {
      if (!/^6\d{8}$/.test(d)) return setError(L('Enter your 9 digit mobile money number.', 'Entrez votre numéro mobile money (9 chiffres).'));
      const op = operatorFor(d);
      if (op && op !== provider) return setError(L('This number belongs to the other network. Choose the matching one.', 'Ce numéro appartient à l’autre réseau. Choisissez le bon.'));
    }
    setBusy(true);
    setError(null);
    try {
      const who = forIds.length ? { for: forIds, self } : {};
      const extra = plan === 'papers' ? { papers, paperId, useEarnings: credit > 0 } : { months, useEarnings: credit > 0, ...who };
      const body = checkout === 'prompt' && cash > 0 ? { plan, phone: `237${d}`, medium: provider, ...extra } : { plan, ...extra };
      const r = await post('/v1/billing/pay', body);
      // Paid in full from earnings: open now, nothing to wait for.
      if (r.payment.status === 'SUCCESSFUL') {
        setPayment({ id: r.payment.id, status: 'SUCCESSFUL', amount: r.payment.amount });
        await refreshMe();
        refreshQuota();
        return;
      }
      const link = r.payment.link || null;
      // The server may move a phone prompt to Fapshi's page (Direct Pay refused).
      if (link) setCheckout('link');
      setPayment({ id: r.payment.id, status: 'PENDING', amount: r.payment.amount, link });
      // A browser only opens a new tab straight from a tap, so on the web the
      // student taps "Open the payment page" in the next sheet.
      if (link && Platform.OS !== 'web') openPage(link);
      poll.current = setTimeout(() => check(r.payment.id), 8000);
    } catch (e) {
      setError(
        e.code === 'payment_timeout'
          ? L('The payment service did not answer. If a payment request appears on your phone, approve it: the course opens by itself once it is confirmed.', 'Le service de paiement n’a pas répondu. Si une demande apparaît sur votre téléphone, validez-la : le cours s’ouvrira dès sa confirmation.')
          : e
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <V c="flex-1">
      <Screen
        bg="bg-surface"
        keyboard
        header={<StackHeader title={L('Payment', 'Paiement')} avatar={false} />}
        footer={
          <V c="px-margin pt-space-sm gap-space-xs" style={{ paddingBottom: 12 }}>
            <NeedsInternet what={{ en: 'pay', fr: 'payer' }} />
            <ErrorNote error={error} />
            <Cta
              variant="dark"
              icon={null}
              label={cash === 0 && amount ? L('Pay with my earnings', 'Payer avec mes gains') : `${L('Pay', 'Payer')} ${amount ? fcfa(cash) : ''}${credit ? ` ${L('by mobile money', 'par mobile money')}` : ''}`}
              loading={busy}
              disabled={!open && cash > 0}
              onPress={pay}
            />
          </V>
        }
      >
        <V c="pb-space-xl gap-space-lg pt-space-md">
          <V c="flex-row items-center gap-space-sm p-space-md rounded-xl bg-surface-container-lowest border border-outline-variant">
            <V c="flex-1 gap-0.5">
              <T c="font-label-md text-label-md text-on-surface-variant">{L('Your plan', 'Votre formule')}</T>
              <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                {planName}: {amount ? fcfa(amount) : '-'}
              </T>
              {forIds.length > 0 && (
                <T c="font-body-sm text-body-sm text-on-surface-variant">
                  {L('For', 'Pour')} {whoFor} ({count} × {unit ? fcfa(unit) : '-'})
                </T>
              )}
            </V>
            <P onPress={() => navigation.goBack()} hitSlop={8}>
              <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '700' }}>
                {L('Change', 'Modifier')}
              </T>
            </P>
          </V>

          {earnings > 0 && (
            <V c="p-space-md rounded-xl gap-space-xs" style={{ backgroundColor: '#fff3d6' }}>
              <P c="flex-row items-center gap-space-sm" onPress={() => setUseEarnings((v) => !v)} accessibilityRole="switch" accessibilityState={{ checked: useEarnings }}>
                <Ic n="redeem" s={22} c="tertiary" />
                <V c="flex-1 gap-0.5">
                  <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                    {L('Use my earnings', 'Utiliser mes gains')}
                  </T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant">
                    {fcfa(earnings)} {L('from Invite and earn', 'de Inviter et gagner')}
                  </T>
                </V>
                <Toggle on={useEarnings} onPress={() => setUseEarnings((v) => !v)} accessibilityLabel={L('Use my earnings', 'Utiliser mes gains')} />
              </P>
              {credit > 0 && (
                <T c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 19 }}>
                  {cash === 0
                    ? `${L('Your earnings pay all of it', 'Vos gains paient tout')} (${fcfa(credit)}). ${L('Nothing to pay by mobile money.', 'Rien à payer par mobile money.')}`
                    : `${fcfa(credit)} ${L('from your earnings, and', 'de vos gains, et')} ${fcfa(cash)} ${L('by mobile money.', 'par mobile money.')}`}
                </T>
              )}
            </V>
          )}

          {!open && cash > 0 && <T c="font-body-sm text-body-sm text-error">{L('Mobile money payments are not open yet. A school voucher works now.', 'Les paiements mobile money ne sont pas encore ouverts. Un code d’école fonctionne déjà.')}</T>}

          {cash === 0 && amount ? null : checkout === 'link' ? (
            <V c="gap-space-xs">
              <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                {L('Pay with mobile money', 'Payer par mobile money')}
              </T>
              <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
                {L('You pay on the payment page of Fapshi, Klass8’s payment service, with MTN MoMo or Orange Money. Approve the payment on your phone with your PIN; never type your PIN in this app.', 'Vous payez sur la page de paiement de Fapshi, le service de paiement de Klass8, avec MTN MoMo ou Orange Money. Validez le paiement sur votre téléphone avec votre code PIN ; ne tapez jamais votre PIN dans l’application.')}
              </T>
            </V>
          ) : (
            <>
              <V c="gap-space-sm">
                <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                  {L('Your network', 'Votre réseau')}
                </T>
                <V c="flex-row gap-space-xs" accessibilityRole="radiogroup">
                  {PROVIDERS.map((p) => {
                    const on = provider === p.id;
                    return (
                      <P key={p.id} c={`flex-1 h-14 items-center justify-center rounded-xl ${on ? 'bg-surface-container-low border-2 border-primary-container' : 'bg-surface-container-lowest border border-outline-variant'}`} onPress={() => setProvider(p.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: on ? '700' : '500' }}>
                          {p.name}
                        </T>
                      </P>
                    );
                  })}
                </V>
              </V>
              <V c="gap-space-sm">
                <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                  {L('Mobile money number', 'Numéro mobile money')}
                </T>
                <V c="flex-row items-center h-14 rounded-xl bg-surface-container-lowest border border-outline-variant overflow-hidden">
                  <V c="h-full px-3.5 justify-center bg-surface-container">
                    <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                      +237
                    </T>
                  </V>
                  <Input
                    c="flex-1 h-full px-3.5 text-body-lg"
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={(t) => {
                      const d = t.replace(/\D/g, '').replace(/^237/, '').slice(0, 9);
                      setPhone(d);
                      const op = operatorFor(d);
                      if (op) setProvider(op);
                    }}
                    placeholder={provider === 'orange money' ? '690 12 34 56' : '670 12 34 56'}
                    maxLength={9}
                    accessibilityLabel={L('Mobile money number', 'Numéro mobile money')}
                  />
                </V>
                <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                  {L('A payment request appears on this phone. Approve it there with your PIN; never type your PIN in this app. Payments are handled by Fapshi.', 'Une demande de paiement apparaît sur ce téléphone. Validez-la avec votre code PIN ; ne tapez jamais votre PIN dans l’application. Paiements traités par Fapshi.')}
                </T>
              </V>
            </>
          )}
        </V>
      </Screen>

      <Modal visible={!!payment} transparent animationType="slide" onRequestClose={() => (payment?.status !== 'PENDING' || payment?.link) && setPayment(null)}>
        <V c="flex-1 justify-end" style={{ backgroundColor: 'rgba(15,23,42,0.45)' }}>
          <V c="bg-surface-container-lowest rounded-t-xl p-space-lg gap-space-md">
            {payment?.status === 'SUCCESSFUL' ? (
              <>
                <T c="font-headline-md text-headline-md text-on-surface" style={{ fontWeight: '700' }}>
                  {L('Payment received', 'Paiement reçu')}
                </T>
                {plan === 'papers' ? (
                  <T c="font-body-md text-body-md text-on-surface-variant">{paperId ? L('The paper is unlocked: download it with its solutions. Your other credits unlock a paper from its page.', 'L’épreuve est débloquée : téléchargez-la avec ses solutions. Vos autres crédits débloquent une épreuve depuis sa page.') : L('Your paper credits are ready: unlock a paper from its page.', 'Vos crédits sont prêts : débloquez une épreuve depuis sa page.')}</T>
                ) : (
                  <T c="font-body-md text-body-md text-on-surface-variant">{L('Klass8 is now open on your account, on any phone you log in to.', 'Klass8 est maintenant ouvert sur votre compte, sur tout téléphone où vous vous connectez.')}</T>
                )}
                <Cta variant="dark" icon={null} label={L('Continue', 'Continuer')} onPress={() => (setPayment(null), plan === 'papers' ? navigation.goBack() : navigation.reset({ index: 0, routes: [{ name: 'Main' }] }))} />
              </>
            ) : payment?.status === 'PENDING' && payment.link ? (
              <>
                <ActivityIndicator size="large" color={C['primary-container']} />
                <T c="font-headline-md text-headline-md text-on-surface" style={{ fontWeight: '700' }}>
                  {L('Pay on the Fapshi page', 'Payez sur la page Fapshi')}
                </T>
                <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
                  {L('Choose MTN MoMo or Orange Money there, enter your number and approve the request for', 'Choisissez MTN MoMo ou Orange Money, entrez votre numéro et validez la demande de')} {fcfa(payment.amount)} {L('on your phone. Then come back here: this screen updates by itself.', 'sur votre téléphone. Revenez ensuite ici : cet écran se met à jour seul.')}
                </T>
                <Cta variant="dark" icon={null} label={L('Open the payment page', 'Ouvrir la page de paiement')} onPress={() => openPage(payment.link)} />
                <Cta variant="soft" icon={null} label={L('Close: the course opens by itself once paid', 'Fermer : le cours s’ouvre seul une fois payé')} onPress={() => (clearTimeout(poll.current), setPayment(null))} />
              </>
            ) : payment?.status === 'PENDING' ? (
              <>
                <ActivityIndicator size="large" color={C['primary-container']} />
                <T c="font-headline-md text-headline-md text-on-surface" style={{ fontWeight: '700' }}>
                  {L('Approve the payment on your phone', 'Validez le paiement sur votre téléphone')}
                </T>
                <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
                  {L('A request for', 'Une demande de')} {fcfa(payment.amount)} {L('was sent to', 'a été envoyée au')} +237 {phone}. {L('If it does not appear, dial', 'Si elle n’apparaît pas, composez le')} {prov.ussd} {L('to see pending approvals. This screen updates by itself.', 'pour voir les validations en attente. Cet écran se met à jour seul.')}
                </T>
              </>
            ) : (
              <>
                <T c="font-headline-md text-headline-md text-on-surface" style={{ fontWeight: '700' }}>
                  {payment?.status === 'REVIEW' ? L('Payment under review', 'Paiement en vérification') : payment?.status === 'TIMEOUT' ? L('Still waiting for confirmation', 'Toujours en attente de confirmation') : L('Payment not completed', 'Paiement non abouti')}
                </T>
                <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
                  {payment?.error ||
                    (payment?.status === 'TIMEOUT'
                      ? L('If you approved it, the course opens by itself once the confirmation arrives.', 'Si vous l’avez validé, le cours s’ouvrira dès réception de la confirmation.')
                      : payment?.status === 'REVIEW'
                      ? L('The amount received did not match. Contact support with your payment reference.', 'Le montant reçu ne correspond pas. Contactez le support avec votre référence.')
                      : L('It was declined or expired, and no money was taken. You can try again.', 'Il a été refusé ou a expiré, et aucun argent n’a été pris. Vous pouvez réessayer.'))}
                </T>
                <Cta variant="soft" icon={null} label={L('Close', 'Fermer')} onPress={() => setPayment(null)} />
              </>
            )}
          </V>
        </V>
      </Modal>
    </V>
  );
}
