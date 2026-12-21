// Sitting the multiple-choice part of a GCE past paper, timed as in the
// examination, then marked on the phone (no internet, no AI) with every
// correction: the right letter, and the worked solution of each question.
import { useNoCapture } from '../../lib/noCapture';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LockedResult, useLocked } from '../../ui/Upgrade';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { markChoices, openPaper, optionLetter, optionText } from '../../lib/pastPapers';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function PastSit({ navigation, route }) {
  useNoCapture();
  const { prefs } = useApp();
  const L = useL();
  const { id, version } = route.params || {};
  const [pack, setPack] = useState(null);
  const [error, setError] = useState(null);
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState({});
  const [left, setLeft] = useState(null);
  const [result, setResult] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    openPaper(id, version).then((p) => {
      setPack(p);
      const n = p.questions.filter((q) => q.kind === 'mcq').length;
      setLeft(Math.round((p.paper === 1 && p.minutes ? p.minutes : Math.max(10, n * 1.2)) * 60));
    }, setError);
  }, [id, version]);
  const qs = useMemo(() => (pack ? pack.questions.filter((q) => q.kind === 'mcq' && q.key) : []), [pack]);

  const finish = () => {
    clearInterval(timer.current);
    setResult(markChoices(pack, answers));
  };
  useEffect(() => {
    if (left == null || result) return undefined;
    timer.current = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(timer.current);
  }, [left == null, result]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (left === 0 && !result && pack) finish();
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = qs[at];
  const answered = Object.keys(answers).length;
  const locked = useLocked();

  // free month ended without payment: handed in, but no score or corrections
  if (result && locked) {
    return (
      <Screen header={<StackHeader title={L('Handed in', 'Rendue')} subtitle={pack.title} avatar={false} />}>
        <LockedResult title={pack.title} answered={answered} total={qs.length} />
      </Screen>
    );
  }
  if (result) {
    const pct = result.total ? Math.round((result.score / result.total) * 100) : 0;
    return (
      <Screen header={<StackHeader title={L('Your result', 'Votre résultat')} subtitle={pack.title} avatar={false} />}>
        <V c="gap-space-md pt-space-md pb-space-xl">
          <V c="items-center gap-1 p-space-lg rounded-xl bg-primary-container">
            <T style={{ color: '#ffffff', fontWeight: '800', fontSize: 40, lineHeight: 46 }}>{`${result.score} / ${result.total}`}</T>
            <T c="font-label-lg text-label-lg" style={{ color: '#fbac02', fontWeight: '700' }}>{`${pct}%`}</T>
          </V>
          <T c="font-label-sm text-label-sm text-on-surface-variant">{L('Corrections: tap a question for its worked solution', 'Corrections : touchez une question pour sa solution')}</T>
          {qs.map((x) => {
            const r = result.results[x.id];
            return (
              <P key={x.id} c="flex-row items-center gap-space-sm p-space-sm rounded-xl bg-surface-container-lowest border border-surface-container" onPress={() => navigation.navigate('PastQuestion', { id: pack.id, version: pack.version, index: pack.questions.indexOf(x) })}>
                <Ic n={r?.right ? 'check_circle' : 'cancel'} s={22} c={r?.right ? 'secondary' : 'error'} />
                <V c="flex-1">
                  <T c="font-body-md text-body-md text-on-surface" numberOfLines={1}>{`${x.label}. ${String(x.text).replace(/\s+/g, ' ')}`}</T>
                  <T c="font-label-sm text-label-sm text-on-surface-variant">{r?.chosen ? `${L('You chose', 'Votre choix')} ${r.chosen}, ${L('answer', 'réponse')} ${r.key}` : `${L('Not answered, answer', 'Sans réponse, réponse')} ${r?.key}`}</T>
                </V>
                <Ic n="chevron_right" c="outline" />
              </P>
            );
          })}
          <Cta label={L('Sit it again', 'Recommencer')} icon="replay" onPress={() => (setAnswers({}), setAt(0), setResult(null), setLeft(Math.round((pack.paper === 1 && pack.minutes ? pack.minutes : Math.max(10, qs.length * 1.2)) * 60)))} />
        </V>
      </Screen>
    );
  }

  return (
    <Screen header={<StackHeader title={pack?.title || L('Past paper', 'Épreuve')} subtitle={left != null ? `${clock(left)} ${L('left', 'restant')}, ${answered}/${qs.length} ${L('answered', 'répondues')}` : null} avatar={false} />}>
      <V c="gap-space-md pt-space-md pb-space-xl">
        <ErrorNote error={error} />
        {q && (
          <>
            <V c="bg-surface-container-lowest rounded-xl p-space-md gap-space-sm border border-surface-container">
              <T c="font-label-sm text-label-sm text-on-surface-variant">{`${L('Question', 'Question')} ${q.label} ${L('of', 'sur')} ${qs.length}`}</T>
              <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 23 }}>
                {q.text}
              </T>
              {q.page && !pack.document && <T c="font-body-sm text-body-sm text-on-surface-variant">{L('This question has a figure: open it from the paper to see the page.', 'Cette question a une figure : ouvrez-la depuis l’épreuve pour voir la page.')}</T>}
              {pack.document && q.figure && (
                <P c="self-start flex-row items-center gap-1.5 py-1" onPress={() => navigation.navigate('PastRead', { id: pack.id, version: pack.version, doc: true })} accessibilityRole="button">
                  <Ic n="image" s={18} c="primary-container" />
                  <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{`${L('See the figure on page', 'Voir la figure page')} ${q.page}`}</T>
                </P>
              )}
              <V c="gap-space-xs">
                {q.options.map((o, i) => {
                  const letter = optionLetter(o, i);
                  const on = answers[q.id] === letter;
                  return (
                    <P key={i} c={`flex-row items-center gap-space-sm p-space-sm rounded-xl border ${on ? 'border-primary-container bg-primary-container/10' : 'border-outline-variant bg-surface-container-lowest'}`} onPress={() => setAnswers((a) => ({ ...a, [q.id]: letter }))} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                      <V c={`w-8 h-8 rounded-full items-center justify-center ${on ? 'bg-primary-container' : 'bg-surface-container'}`}>
                        <T c="font-label-lg text-label-lg" style={{ fontWeight: '800', color: on ? '#ffffff' : undefined }}>
                          {letter}
                        </T>
                      </V>
                      <T c="flex-1 font-body-md text-body-md text-on-surface">{optionText(o)}</T>
                    </P>
                  );
                })}
              </V>
            </V>
            <V c="flex-row gap-space-xs">
              <V c="flex-1">
                <Cta variant="soft" icon={null} lead="arrow_back" h="h-11" label={L('Previous', 'Précédente')} disabled={at === 0} onPress={() => setAt((i) => i - 1)} />
              </V>
              <V c="flex-1">
                {at < qs.length - 1 ? <Cta variant="soft" icon={null} lead="arrow_forward" h="h-11" label={L('Next', 'Suivante')} onPress={() => setAt((i) => i + 1)} /> : <Cta variant="dark" icon={null} lead="done_all" h="h-11" label={L('Hand it in', 'Rendre la copie')} onPress={finish} />}
              </V>
            </V>
            {/* jump to any question */}
            <V c="flex-row flex-wrap gap-1.5">
              {qs.map((x, i) => (
                <P key={x.id} c={`w-10 h-10 rounded-lg items-center justify-center border ${i === at ? 'border-primary-container' : 'border-outline-variant'} ${answers[x.id] ? 'bg-secondary-container/40' : 'bg-surface-container-lowest'}`} onPress={() => setAt(i)}>
                  <T c="font-label-md text-label-md text-on-surface" style={{ fontWeight: i === at ? '800' : '500' }}>
                    {x.label}
                  </T>
                </P>
              ))}
            </V>
            {at < qs.length - 1 && <Cta variant="dark" icon={null} lead="done_all" h="h-11" label={`${L('Hand it in now', 'Rendre maintenant')} (${answered}/${qs.length})`} onPress={finish} />}
          </>
        )}
      </V>
    </Screen>
  );
}
