// A study session from the timetable a parent set (or opened again from a
// report). The student answers within the time; multiple choice is marked at
// once and written answers by the AI. The report (score, topics to work on,
// what went well) goes to the parents.
import { useEffect, useRef, useState } from 'react';
import { Ic, Input, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, Spinner, StackHeader } from '../../ui/chrome';
import { get, post } from '../../api/client';
import { useApp } from '../../state/store';
import { useL, useLang } from '../../i18n';
import { subjectName } from '../../data/subjects';
import { sessionQuestions } from '../../lib/studySession';
import { Choices, Written } from '../exams/ClassTest';

const fmt = (x) => (Number.isInteger(x) ? String(x) : Number(x).toFixed(1));

export default function StudySession({ route, navigation }) {
  const { user } = useApp();
  const L = useL();
  const lang = useLang();
  const { slotId, sessionId, subject: subj, mcq, written, minutes } = route.params || {};
  const [session, setSession] = useState(null);
  const [result, setResult] = useState(null);
  const [answers, setAnswers] = useState({});
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [left, setLeft] = useState(null);
  const timer = useRef(null);
  const viewer = user?.role !== 'student'; // a parent reading the report

  useEffect(() => {
    (async () => {
      try {
        if (sessionId) {
          const r = await get(`/v1/me/study-sessions/${sessionId}`);
          setSession(r.session);
          setResult(r.result);
          return;
        }
        const questions = sessionQuestions(user, subj, { mcq, written });
        if (!questions.length) throw new Error(L('There are no questions for this subject in your class yet.', 'Il n’y a pas encore de questions pour cette matière dans votre classe.'));
        const r = await post('/v1/me/study-sessions', { slotId, subject: subj, questions });
        setSession(r.session);
      } catch (e) {
        setError(e);
      }
    })();
  }, [sessionId, slotId, subj, mcq, written, user, L]);

  // the time left, from when the session started
  useEffect(() => {
    if (!session || result || viewer || !minutes) return undefined;
    const end = session.startedAt + minutes * 60000;
    const tick = () => setLeft(Math.max(0, Math.round((end - Date.now()) / 60000)));
    tick();
    timer.current = setInterval(tick, 20000);
    return () => clearInterval(timer.current);
  }, [session, result, viewer, minutes]);

  const subject = session?.subject || subj;
  const header = <StackHeader title={subjectName(subject, lang)} subtitle={result ? L('Study report', 'Rapport d’étude') : left != null ? `${left} ${L('min left', 'min restantes')}` : L('Study time', 'Heure d’étude')} />;
  if (!session) {
    return (
      <Screen header={header}>
        <V c="pt-space-md">{error ? <ErrorNote error={error} /> : <Spinner />}</V>
      </Screen>
    );
  }

  const questions = session.questions;
  const pick = (n, v) => setAnswers((a) => ({ ...a, [n]: v }));
  const answered = questions.filter((q) => String(answers[q.n] || '').trim()).length;
  const hasWritten = questions.some((q) => q.type === 'structured' && String(answers[q.n] || '').trim());
  const handIn = async () => {
    setSending(true);
    setError(null);
    try {
      const r = await post(`/v1/me/study-sessions/${session.id}/finish`, { answers }, { timeout: 175000 });
      setResult(r.result);
      setConfirm(false);
    } catch (e) {
      setError(e);
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen header={header} keyboard>
      <V c="pt-space-md pb-space-xl gap-space-lg">
        {result ? (
          <Report result={result} L={L} viewer={viewer} />
        ) : (
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {L('Answer every question, then hand in. Your parent sees your score and the topics to work on.', 'Répondez à chaque question, puis rendez. Votre parent voit votre note et les thèmes à retravailler.')}
          </T>
        )}

        {questions.map((q) => {
          const mark = result?.marks.find((m) => m.n === q.n);
          return (
            <V key={q.n} c="gap-space-xs">
              <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22, fontWeight: '600' }}>
                {q.n}. {q.text}
                {q.type === 'structured' ? <T c="font-body-sm text-body-sm text-on-surface-variant"> ({q.marks} {L('marks', 'points')})</T> : null}
              </T>
              {q.type === 'mcq' ? (
                <Choices q={q} chosen={result ? result.answers[q.n] : answers[q.n]} done={!!result} onPick={(l) => pick(q.n, l)} L={L} />
              ) : result ? (
                <Written q={q} answer={result.answers[q.n]} mark={mark} L={L} />
              ) : (
                <Input
                  c="min-h-[110px] px-3 py-2 rounded-xl bg-surface-container-low text-body-md"
                  placeholder={L('Write your answer here', 'Écrivez votre réponse ici')}
                  value={answers[q.n] || ''}
                  onChangeText={(t) => pick(q.n, t)}
                  multiline
                  textAlignVertical="top"
                  maxLength={6000}
                />
              )}
            </V>
          );
        })}

        <ErrorNote error={error} />
        {!result &&
          !viewer &&
          (confirm ? (
            <V c="rounded-2xl border border-surface-container p-space-md gap-space-sm">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {L('Hand in your answers?', 'Rendre vos réponses ?')}
              </T>
              <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
                {L(`You answered ${answered} of ${questions.length} questions.`, `Vous avez répondu à ${answered} questions sur ${questions.length}.`)}
              </T>
              <Cta variant="dark" icon={null} label={sending ? (hasWritten ? L('Marking your answers...', 'Correction de vos réponses...') : L('Handing in...', 'Envoi...')) : L('Hand in', 'Rendre')} disabled={sending} onPress={handIn} />
              {!sending && <Cta variant="soft" icon={null} label={L('Go back to my answers', 'Revenir à mes réponses')} onPress={() => setConfirm(false)} />}
            </V>
          ) : (
            <Cta variant="dark" icon={null} label={L('Hand in', 'Rendre')} disabled={!answered} onPress={() => setConfirm(true)} />
          ))}
        {result && !viewer && <Cta variant="soft" icon={null} label={L('Done', 'Terminé')} onPress={() => navigation.goBack()} />}
      </V>
    </Screen>
  );
}

// The score, then the topics to work on and the ones done well.
export function Report({ result, L, viewer }) {
  const got = result.marks.reduce((a, m) => a + m.awarded, 0);
  const total = result.marks.reduce((a, m) => a + m.total, 0);
  const rep = result.report || {};
  return (
    <V c="gap-space-sm">
      <V c="rounded-2xl bg-surface-container-low p-space-md flex-row items-center gap-space-md">
        <T c="font-headline-lg text-headline-lg text-primary-container" style={{ fontWeight: '800' }}>
          {result.score}%
        </T>
        <V c="flex-1 gap-0.5">
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {fmt(got)} {L('of', 'sur')} {fmt(total)} {L('marks', 'points')}
          </T>
          <T c="font-body-sm text-body-sm text-on-surface-variant">{viewer ? L('The answers and marks are below.', 'Les réponses et les notes sont ci-dessous.') : L('Your parent has this report.', 'Votre parent a ce rapport.')}</T>
        </V>
      </V>
      {!!rep.weak?.length && <Line icon="trending_down" title={L('To work on', 'À retravailler')} text={rep.weak.join(', ')} warn />}
      {!!rep.strong?.length && <Line icon="trending_up" title={L('Done well', 'Bien maîtrisé')} text={rep.strong.join(', ')} />}
      {(rep.advice || []).map((a, i) => (
        <T key={i} c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
          {a}
        </T>
      ))}
    </V>
  );
}

function Line({ icon, title, text, warn }) {
  return (
    <V c="flex-row items-start gap-2">
      <Ic n={icon} s={18} c={warn ? 'error' : 'secondary'} />
      <T c="font-body-md text-body-md text-on-surface flex-1" style={{ lineHeight: 22 }}>
        <T c="font-body-md text-body-md text-on-surface" style={{ fontWeight: '700' }}>
          {title}:{' '}
        </T>
        {text}
      </T>
    </V>
  );
}
