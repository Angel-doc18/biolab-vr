// Step 2 of Exams: everything to practise for one subject, as large cards,
// then where the student stands and the papers they have done.
import { useEffect } from 'react';
import { Ic, P, T, V } from '../../ui/kit';
import { Screen, StackHeader } from '../../ui/chrome';
import { StaticTabBar } from '../../ui/TabBar';
import { StepLine, SUBJECT_LOOK, SubjectIcon } from '../../ui/hub';
import { useApp } from '../../state/store';
import { useL, useLang } from '../../i18n';
import { examSubject } from '../../state/progress';
import { accuracyByUnit, gradeFor, weakestUnit } from '../../state/selectors';
import { paper1Plan, reachesExam, seqPlan, seqsFor, termPlan, termsFor } from '../../lib/exam';
import { paper2Config, paper2Covers } from '../../data/paper2';
import { labsFor } from '../../data/labs';
import { formsLabel, unitsShown } from '../../data/units';
import { examLine, minutesLabel, subjectById, subjectName } from '../../data/subjects';
import { Section } from '../tabs/Home';
import { useLocked } from '../../ui/Upgrade';

// End-of-term class tests: one button per term of the student's class.
function TermTests({ terms, subject, className, tint, onPick, L }) {
  return (
    <V c="bg-surface-container-lowest rounded-xl p-space-md gap-space-sm shadow-sm border border-surface-container">
      <V c="flex-row items-center gap-space-sm">
        <V c="w-12 h-12 rounded-xl items-center justify-center" style={{ backgroundColor: `${tint}1f` }}>
          <Ic n="event_note" s={26} c={tint} fill />
        </V>
        <V c="flex-1 gap-0.5">
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {L(`${className} end-of-term tests`, `Contrôles de fin de trimestre, ${className}`)}
          </T>
          <T c="font-body-sm text-body-sm text-on-surface-variant">
            {L('The topics of that term, marked out of 20.', 'Les thèmes du trimestre, notés sur 20.')}
          </T>
        </V>
      </V>
      <V c="flex-row gap-space-xs">
        {terms.map((t) => {
          const plan = termPlan(subject, className, t);
          return (
            <P key={t} c="flex-1 rounded-lg bg-surface-container-low items-center justify-center py-2" onPress={() => onPick(t)} accessibilityRole="button" accessibilityLabel={`Term ${t} test`}>
              <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '700' }}>
                {L(`Term ${t}`, `Trimestre ${t}`)}
              </T>
              <T c="font-body-sm text-body-sm text-on-surface-variant">
                {plan.count} {L('questions', 'questions')}, {plan.minutes} min
              </T>
            </P>
          );
        })}
      </V>
    </V>
  );
}

// Harmonised sequence tests: one button per sequence of the student's class
// (the sixth, the end-of-year promotion examination, covers the whole year).
function SequenceTests({ seqs, subject, className, tint, onPick, L }) {
  return (
    <V c="bg-surface-container-lowest rounded-xl p-space-md gap-space-sm shadow-sm border border-surface-container">
      <V c="flex-row items-center gap-space-sm">
        <V c="w-12 h-12 rounded-xl items-center justify-center" style={{ backgroundColor: `${tint}1f` }}>
          <Ic n="fact_check" s={26} c={tint} fill />
        </V>
        <V c="flex-1 gap-0.5">
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {L(`${className} sequence tests`, `Évaluations de séquence, ${className}`)}
          </T>
          <T c="font-body-sm text-body-sm text-on-surface-variant">
            {L('The harmonised test of each sequence, marked out of 20.', 'Le test harmonisé de chaque séquence, noté sur 20.')}
          </T>
        </V>
      </V>
      <V c="flex-row flex-wrap gap-space-xs">
        {seqs.map((n) => {
          const plan = seqPlan(subject, className, n);
          return (
            <P key={n} c="rounded-lg bg-surface-container-low items-center justify-center py-2" style={{ flexBasis: '31%', flexGrow: 1 }} onPress={() => onPick(n)} accessibilityRole="button" accessibilityLabel={`Sequence ${n} test`}>
              <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '700' }}>
                {L(`Sequence ${n}`, `Séquence ${n}`)}
              </T>
              <T c="font-body-sm text-body-sm text-on-surface-variant">
                {plan.count} {L('questions', 'questions')}, {plan.minutes} min
              </T>
            </P>
          );
        })}
      </V>
    </V>
  );
}

// A titled group of choices.
function Group({ title, children }) {
  return (
    <V c="gap-space-sm">
      <T c="font-label-lg text-label-lg text-on-surface-variant" accessibilityRole="header">{title}</T>
      {children}
    </V>
  );
}

function Choice({ icon, title, sub, note, tint, onPress }) {
  return (
    <P c="bg-surface-container-lowest rounded-xl p-space-md flex-row items-center gap-space-sm shadow-sm border border-surface-container" onPress={onPress} scale={0.99} accessibilityRole="button" accessibilityLabel={title}>
      <V c="w-12 h-12 rounded-xl items-center justify-center" style={{ backgroundColor: `${tint}1f` }}>
        <Ic n={icon} s={26} c={tint} fill />
      </V>
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
          {title}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant">{sub}</T>
        {!!note && <T c="font-body-sm text-body-sm text-primary-container">{note}</T>}
      </V>
      <Ic n="chevron_right" s={24} c="outline" />
    </P>
  );
}

export default function ExamMenu({ navigation, route }) {
  const { pro, progress, stats, setSubject, user } = useApp();
  const scoresLocked = useLocked();
  const L = useL();
  const lang = useLang();
  const subject = route.params?.subject || 'biology';
  useEffect(() => setSubject(subject), [subject, setSubject]);
  const tint = (SUBJECT_LOOK[subject] || SUBJECT_LOOK.biology).tint;
  const name = subjectName(subject, lang);
  const P1 = paper1Plan(subject, user?.className);
  const scoped = !!P1.unitIds;
  const p2Scoped = scoped && paper2Covers(subject, P1.unitIds);
  const covers = formsLabel(P1.forms, L);
  const P2 = paper2Config(subject);
  const terms = termsFor(subject, user?.className);
  const seqs = seqsFor(subject, user?.className);
  const examClass = subjectById(subject).level === 'A' ? 'Upper Sixth' : 'Form 5';
  // Practicals of the topics the student sees.
  const seen = new Set(unitsShown(subject, user?.className).map((u) => u.id));
  const labs = labsFor(subject).filter((l) => seen.has(l.unit) || l.units?.some((u) => seen.has(u)));
  // practice is open to everyone; without full access only the score waits (ui/Upgrade)
  const usedFree = false;

  const mine = progress.exams.filter((e) => examSubject(e) === subject);
  const p1 = mine.filter((e) => e.kind === 'p1');
  const history = [...mine].sort((a, b) => b.at - a.at);
  const lastThree = p1.slice(-3);
  // scores wait for full access once the free month has ended (ui/Upgrade)
  const recent = !scoresLocked && lastThree.length ? Math.round(lastThree.reduce((a, e) => a + e.pct, 0) / lastThree.length) : null;
  const weak = scoresLocked ? null : weakestUnit(p1, stats.unitPct, subject);
  const acc = weak ? accuracyByUnit(p1)[weak.unit.id] : null;

  return (
    <V c="flex-1">
      <Screen header={<StackHeader title={`${name}: ${L('exams', 'examens')}`} subtitle={examLine(subject, lang)} subtitleColor="on-surface-variant" avatar={false} />}>
        <V c="pt-space-md pb-space-xl gap-space-lg">
          <V c="flex-row items-center gap-space-sm">
            <SubjectIcon id={subject} size={52} />
            <V c="flex-1">
              <StepLine text={L('Choose what to practise', 'Choisissez quoi pratiquer')} />
            </V>
          </V>

          {/* grouped, one short line each, so the menu reads at a glance */}
          <Group title={L('Papers', 'Épreuves')}>
            <Choice
              icon="timer"
              tint={tint}
              title={L('Paper 1: multiple choice', 'Épreuve 1 : QCM')}
              sub={`${P1.count} ${L('questions', 'questions')}, ${minutesLabel(P1.minutes, L)}${scoped ? `, ${L(`${covers} topics`, `thèmes de ${covers}`)}` : ''}. ${L('A new paper each time.', 'Une nouvelle épreuve à chaque fois.')}`}
              note={usedFree ? L('This week’s free paper is used.', 'L’épreuve gratuite de la semaine est utilisée.') : scoped && reachesExam(subject) ? L(`The full exam paper opens in ${examClass}.`, `L’épreuve complète s’ouvre en ${examClass}.`) : null}
              onPress={() => navigation.navigate(usedFree ? 'Paywall' : 'Paper1', usedFree ? { reason: 'mocks' } : { subject })}
            />
            {P2 && (
              <Choice
                icon="edit_note"
                tint={tint}
                title={L('Paper 2: structured questions', 'Épreuve 2 : questions structurées')}
                sub={`${minutesLabel(P2.minutes, L)}. ${L('Marked against the mark scheme.', 'Corrigée selon le barème.')}`}
                note={scoped && !p2Scoped ? L(`The full ${examClass} paper.`, `L’épreuve complète de ${examClass}.`) : null}
                onPress={() => navigation.navigate('Paper2', { subject })}
              />
            )}
            <Choice
              icon="verified"
              tint={tint}
              title={L('Sit a real GCE paper', 'Composer une vraie épreuve du GCE')}
              sub={L('The real questions, timed, marked and scored, with every solution.', 'Les vraies questions, chronométrées, corrigées et notées, avec chaque solution.')}
              onPress={() => navigation.navigate('PastPapers', { subject, sit: true })}
            />
            <Choice
              icon="history_edu"
              tint={tint}
              title={L('Past and practice papers', 'Annales et épreuves d’entraînement')}
              sub={L('Every answer solved step by step; works offline.', 'Chaque réponse résolue pas à pas ; hors ligne.')}
              onPress={() => navigation.navigate('PastPapers', { subject })}
            />
          </Group>

          {(terms.length > 0 || seqs.length > 0) && (
            <Group title={L('Class tests', 'Contrôles de classe')}>
              {terms.length > 0 && <TermTests terms={terms} subject={subject} className={user?.className} tint={tint} L={L} onPick={(t) => navigation.navigate('Paper1', { subject, term: t })} />}
              {seqs.length > 0 && <SequenceTests seqs={seqs} subject={subject} className={user?.className} tint={tint} L={L} onPick={(n) => navigation.navigate('Paper1', { subject, seq: n })} />}
            </Group>
          )}

          <Group title={L('By topic', 'Par thème')}>
            <Choice
              icon="quiz"
              tint={tint}
              title={L('Topic quizzes', 'Quiz par thème')}
              sub={`${unitsShown(subject, user?.className).length} ${L('topics, every answer explained.', 'thèmes, chaque réponse expliquée.')}`}
              onPress={() => navigation.navigate('Topics', { subject, mode: 'quiz' })}
            />
            {labs.length > 0 && (
              <Choice
                icon="experiment"
                tint={tint}
                title={L('Practicals (Paper 3)', 'Travaux pratiques (épreuve 3)')}
                sub={`${labs.length} ${L('practicals with real readings.', 'TP avec de vraies mesures.')}`}
                onPress={() => navigation.navigate('Topics', { subject, mode: 'lab' })}
              />
            )}
          </Group>

          <Group title={L('Get it marked', 'Faire corriger')}>
            <Choice
              icon="photo_camera"
              tint={tint}
              title={L('Mark my working', 'Corriger mon travail')}
              sub={L('Photograph a question and your working.', 'Photographiez une question et votre travail.')}
              onPress={() => navigation.navigate('MarkAny', { subject })}
            />
            {P2 && (
              <Choice
                icon="grading"
                tint={tint}
                title={L('Mark a written answer', 'Corriger une réponse écrite')}
                sub={L('See the marks you got and missed.', 'Voyez les points obtenus et manqués.')}
                onPress={() => navigation.navigate('MarkAnswer', { subject })}
              />
            )}
          </Group>

          {(weak || recent != null) && (
            <Section title={L('Where you stand', 'Où vous en êtes')}>
              <V c="bg-surface-container-lowest rounded-xl shadow-sm p-space-md gap-space-sm">
                {recent != null && (
                  <T c="font-body-md text-body-md text-on-surface">
                    {L('Your last', 'Vos')} {lastThree.length} {L('Paper 1 scores average', 'dernières notes à l’épreuve 1 font en moyenne')} {recent}%, {L('around grade', 'environ la note')} {gradeFor(recent)}.
                  </T>
                )}
                {weak && (
                  <>
                    <T c="font-body-md text-body-md text-on-surface">
                      {L('Weakest topic:', 'Thème le plus faible :')} <T c="font-body-md text-body-md text-on-surface" style={{ fontWeight: '700' }}>{weak.unit.short}</T>
                      {acc != null ? ` (${acc}% ${L('correct in papers', 'de réussite aux épreuves')})` : ` (${weak.pct}% ${L('mastered', 'maîtrisé')})`}.
                    </T>
                    <P c="h-11 rounded-lg bg-surface-container-low items-center justify-center" onPress={() => navigation.navigate('Quiz', { unitId: weak.unit.id })}>
                      <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                        {L('Practise this topic', 'S’entraîner sur ce thème')}
                      </T>
                    </P>
                  </>
                )}
                <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Grades here are practice estimates, not GCE Board results.', 'Ces notes sont des estimations, pas des résultats du GCE Board.')}</T>
              </V>
            </Section>
          )}

          <Section title={L('Your papers', 'Vos épreuves')}>
            {history.length ? (
              <V c="bg-surface-container-lowest rounded-xl shadow-sm">
                {history.slice(0, 8).map((e, i) => (
                  <P key={e.id || i} c={`p-space-md flex-row items-center gap-space-sm ${i ? 'border-t border-surface-container' : ''}`} onPress={() => (e.kind === 'p2' ? navigation.navigate('Paper2', { subject }) : navigation.navigate('Results', { exam: e }))} scale={0.99}>
                    <V c="flex-1 gap-0.5">
                      <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                        {e.kind === 'term' ? L(`Term ${e.term} test`, `Contrôle du trimestre ${e.term}`) : e.kind === 'seq' ? L(`Sequence ${e.seq} test`, `Séquence ${e.seq}`) : e.kind === 'p1' ? L('Paper 1', 'Épreuve 1') : L('Paper 2', 'Épreuve 2')}, {e.score} / {e.total}
                      </T>
                      <T c="font-body-sm text-body-sm text-on-surface-variant">
                        {new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, {scoresLocked ? L('score with full access', 'note avec l’accès complet') : e.kind === 'term' || e.kind === 'seq' ? `${L('mark', 'note')} ${Math.round((e.score / e.total) * 200) / 10}/20` : `${L('grade', 'note')} ${gradeFor(e.pct)}`}
                      </T>
                    </V>
                    <Ic n="chevron_right" s={20} c="outline" />
                  </P>
                ))}
              </V>
            ) : (
              <T c="font-body-md text-body-md text-on-surface-variant">{L('Papers you finish appear here, with your answers and the explanations.', 'Les épreuves terminées apparaissent ici, avec vos réponses et les explications.')}</T>
            )}
          </Section>
        </V>
      </Screen>
      <StaticTabBar active="Exams" />
    </V>
  );
}
