// On a student's Home: today's study time from the timetable a parent set,
// with its subject, time and questions, and Start. Nothing shows when no
// study time is planned today.
import { Ic, P, T, V } from './kit';
import { useL, useLang } from '../i18n';
import { subjectName } from '../data/subjects';

const ORDER = { now: 0, started: 1, later: 2 };

export default function StudyTimeCard({ today, navigation }) {
  const L = useL();
  const lang = useLang();
  const next = (today || []).filter((s) => s.status in ORDER).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.start.localeCompare(b.start))[0];
  if (!next) return null;
  const go = () => navigation.navigate('StudySession', { slotId: next.id, subject: next.subject, mcq: next.mcq, written: next.written, minutes: next.minutes });
  const questions = [next.mcq ? `${next.mcq} ${L('multiple choice', 'QCM')}` : null, next.written ? `${next.written} ${L('written', 'rédigées')}` : null].filter(Boolean).join(L(' and ', ' et '));
  const live = next.status !== 'later';
  return (
    <P c={`rounded-2xl p-space-md flex-row items-center gap-space-sm ${live ? 'bg-primary' : 'bg-surface-container-low'}`} onPress={go} accessibilityRole="button">
      <V c={`w-11 h-11 rounded-full items-center justify-center ${live ? 'bg-tertiary-container' : 'bg-surface-container'}`}>
        <Ic n="timer" s={22} c={live ? 'on-tertiary-container' : 'primary-container'} />
      </V>
      <V c="flex-1 gap-0.5">
        <T c={`font-label-lg text-label-lg ${live ? 'text-on-primary' : 'text-on-surface'}`} style={{ fontWeight: '700' }}>
          {next.status === 'later' ? `${L('Study time at', 'Étude à')} ${next.start}: ${subjectName(next.subject, lang)}` : next.status === 'started' ? `${L('Carry on', 'Continuer')}: ${subjectName(next.subject, lang)}` : `${L('Study time now', 'Étude maintenant')}: ${subjectName(next.subject, lang)}`}
        </T>
        <T c={`font-body-sm text-body-sm ${live ? 'text-on-primary' : 'text-on-surface-variant'}`} style={{ opacity: live ? 0.9 : 1 }}>
          {next.minutes} min, {questions}
        </T>
      </V>
      <T c={`font-label-lg text-label-lg ${live ? 'text-on-primary' : 'text-primary-container'}`} style={{ fontWeight: '700' }}>
        {next.status === 'started' ? L('Open', 'Ouvrir') : L('Start', 'Commencer')}
      </T>
    </P>
  );
}
