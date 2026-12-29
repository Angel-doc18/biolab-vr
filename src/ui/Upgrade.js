// The upgrade popup: shown when a student whose free month has ended without
// payment reaches something that needs full access (lib/access.js). It says
// what they were about to get, what full access opens, and how to get it.
//   website: Pay now opens the payment screen (MTN MoMo, Orange Money)
//   Google Play app: Pay now opens the payment page in the browser (lib/payPage)
// A school voucher is a small second line.
import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { Cta, ErrorNote } from './chrome';
import { Ic, P, T, V } from './kit';
import { usePlans } from './ChargesCard';
import { useL } from '../i18n';
import { fcfa } from '../data/plan';
import { STORE_BUILD } from '../lib/payments';
import { usePayPage } from '../lib/payPage';
import { askUpgrade, isLocked, onLockChange, onUpgradeAsk } from '../lib/access';

const QUIET = ['Paywall', 'Pay', 'Voucher', 'Login', 'Register', 'Otp', 'Splash', 'Welcome'];

export default function Upgrade({ navRef }) {
  const L = useL();
  const plans = usePlans();
  const [feature, setFeature] = useState(null);
  const { pay, busy, error } = usePayPage();
  useEffect(
    () =>
      onUpgradeAsk((f) => {
        const route = navRef?.isReady?.() ? navRef.getCurrentRoute()?.name : null;
        if (route && QUIET.includes(route)) return;
        setFeature(f || 'generic');
      }),
    [navRef]
  );
  if (!feature) return null;

  const TEXT = {
    score: [L('See your score and corrections', 'Voir votre note et la correction'), L('Your answers are handed in. Get full access to see your score, which answers were wrong and the worked solution of every question.', 'Vos réponses sont rendues. Prenez l’accès complet pour voir votre note, les réponses fausses et la solution détaillée de chaque question.')],
    quiz: [L('Answer the quizzes', 'Répondre aux quiz'), L('Quizzes mark every answer at once and explain it. Get full access to answer them in every subject.', 'Les quiz corrigent chaque réponse tout de suite et l’expliquent. Prenez l’accès complet pour y répondre dans toutes les matières.')],
    explain: [L('Let the tutor explain it', 'Laissez le tuteur l’expliquer'), L('The tutor explains lessons, diagrams, 3D models and practicals out loud, step by step. Get full access to hear every explanation.', 'Le tuteur explique à voix haute les leçons, schémas, modèles 3D et TP, étape par étape. Prenez l’accès complet pour tout entendre.')],
    ask: [L('Ask the tutor anything', 'Posez toutes vos questions au tuteur'), L('Ask any question, send a photo of your homework, and get it solved and explained. Get full access to talk to the tutor.', 'Posez n’importe quelle question, envoyez une photo de vos devoirs et obtenez la solution expliquée. Prenez l’accès complet pour parler au tuteur.')],
    solution: [L('See the worked solution', 'Voir la solution détaillée'), L('Every question has its full worked solution, solved on the board and explained. Get full access to see them all.', 'Chaque question a sa solution détaillée, résolue au tableau et expliquée. Prenez l’accès complet pour toutes les voir.')],
    mark: [L('Get your answer marked', 'Faites corriger votre réponse'), L('Write or photograph your answer and the tutor marks it against the mark scheme. Get full access to have it marked.', 'Écrivez ou photographiez votre réponse : le tuteur la corrige selon le barème. Prenez l’accès complet pour la faire corriger.')],
    generic: [L('This comes with full access', 'Ceci fait partie de l’accès complet'), L('Your free month has ended. Lessons, diagrams and 3D models stay open; full access adds the tutor, the quizzes, your scores and every solution.', 'Votre mois gratuit est terminé. Les leçons, schémas et modèles 3D restent ouverts ; l’accès complet ajoute le tuteur, les quiz, vos notes et toutes les solutions.')],
  };
  const [title, body] = TEXT[feature] || TEXT.generic;
  const close = () => setFeature(null);
  const open = (screen) => {
    close();
    if (navRef?.isReady?.()) navRef.navigate(screen);
  };
  const go = async () => {
    if (!STORE_BUILD) return open('Paywall');
    if (await pay()) close();
  };
  const perDay = Math.max(1, Math.round((plans.year.amount || 3500) / 365));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <V c="flex-1 justify-end" style={{ backgroundColor: 'rgba(15,23,42,0.5)' }}>
        <V c="bg-surface-container-lowest rounded-t-3xl p-space-lg pb-space-xl gap-space-md" style={{ maxWidth: 560, width: '100%', alignSelf: 'center' }} accessibilityViewIsModal>
          <V c="flex-row items-center gap-space-sm">
            <V c="w-11 h-11 rounded-xl bg-primary-container items-center justify-center">
              <Ic n="lock_open" s={24} c="on-primary" />
            </V>
            <T c="flex-1 font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '800' }}>
              {title}
            </T>
            <P c="w-10 h-10 items-center justify-center" onPress={close} accessibilityLabel={L('Close', 'Fermer')} hitSlop={8}>
              <Ic n="close" s={22} c="on-surface-variant" />
            </P>
          </V>
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {body}
          </T>
          <V c="gap-1.5">
            {[
              ['co_present', L('The tutor explains everything out loud', 'Le tuteur explique tout à voix haute')],
              ['quiz', L('Quizzes, scores and corrections', 'Quiz, notes et corrections')],
              ['fact_check', L('Every worked solution, GCE papers included', 'Toutes les solutions, annales du GCE comprises')],
            ].map(([icon, text]) => (
              <V key={icon} c="flex-row items-center gap-space-sm">
                <Ic n={icon} s={18} c="secondary" />
                <T c="font-body-md text-body-md text-on-surface">{text}</T>
              </V>
            ))}
          </V>
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {`${fcfa(plans.month.amount)} ${L('a month', 'par mois')}, ${L('or', 'ou')} ${fcfa(plans.year.amount)} ${L('a year', 'par an')} (${L('about', 'environ')} ${perDay} FCFA ${L('a day', 'par jour')})`}
          </T>
          <ErrorNote error={error} />
          <Cta label={L('Pay now', 'Payer maintenant')} icon="arrow_forward" loading={busy} onPress={go} />
          <V c="flex-row items-center justify-between">
            <P c="py-1" onPress={() => open('Voucher')} hitSlop={8}>
              <T c="font-label-md text-label-md text-on-surface-variant">{L('I have a school voucher', 'J’ai un code de mon école')}</T>
            </P>
            <P c="py-1" onPress={close} hitSlop={8}>
              <T c="font-label-md text-label-md text-on-surface-variant">{L('Not now', 'Plus tard')}</T>
            </P>
          </V>
        </V>
      </V>
    </Modal>
  );
}

// A paper handed in without full access: how many were answered, but not the
// score or the corrections; one button opens the popup.
export function LockedResult({ title, answered, total, onAgain }) {
  const L = useL();
  useEffect(() => {
    const t = setTimeout(() => askScore(), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <V c="gap-space-md pt-space-md pb-space-xl">
      <V c="items-center gap-space-sm p-space-lg rounded-2xl bg-primary-container">
        <Ic n="lock" s={30} c="on-primary" />
        <T style={{ color: '#ffffff', fontWeight: '800', fontSize: 40, lineHeight: 46 }}>{`? / ${total}`}</T>
        <T c="font-body-md text-body-md text-center" style={{ color: '#dbe4ff', lineHeight: 22 }}>
          {`${title}: ${L('handed in', 'rendue')}. ${L('You answered', 'Vous avez répondu à')} ${answered} ${L('of', 'sur')} ${total} ${L('questions', 'questions')}.`}
        </T>
      </V>
      <T c="font-body-md text-body-md text-on-surface-variant text-center" style={{ lineHeight: 22 }}>
        {L('Your score, the questions you got wrong and the worked solution of each one are ready. Get full access to see them.', 'Votre note, les questions ratées et la solution détaillée de chacune sont prêtes. Prenez l’accès complet pour les voir.')}
      </T>
      <Cta label={L('See my score', 'Voir ma note')} icon="lock_open" onPress={askScore} />
      {!!onAgain && <Cta variant="soft" icon={null} lead="replay" h="h-11" label={L('Practise again', 'Recommencer')} onPress={onAgain} />}
    </V>
  );
}
const askScore = () => askUpgrade('score');

// true while the student's access is locked, and re-renders when it changes
export function useLocked() {
  const [on, setOn] = useState(isLocked());
  useEffect(() => onLockChange(setOn), []);
  return on;
}
