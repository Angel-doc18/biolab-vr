// Home for a student of the francophone subsystem (6e to Terminale). Klass8's
// lessons and papers follow the anglophone programme, so this home brings
// what serves every programme: the AI tutor, the board, marking, reminders.
import { Ic, P, T, V } from '../../ui/kit';
import { Screen, TabHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { firstName, greeting } from '../../state/selectors';
import { classFrLabel, examName } from '../../data/subjects';
import { Section, Shortcut } from './Home';

const daysTo = (year) => (year ? Math.max(0, Math.ceil((new Date(year, 5, 1) - Date.now()) / 86_400_000)) : null);

export default function HomeFr({ navigation }) {
  const { user } = useApp();
  const L = useL();
  const exam = examName(user);
  const days = daysTo(user?.examYear);
  const subject = user?.subjects?.[0] || 'maths';
  return (
    <Screen header={<TabHeader subtitle={`${exam}${user?.examYear ? `, ${L('June', 'juin')} ${user.examYear}` : ''}`} />}>
      <V c="gap-space-lg pt-space-md pb-space-xl">
        <V c="gap-1">
          <T c="font-headline-lg text-headline-lg text-on-surface tracking-tight" numberOfLines={2}>
            {greeting(L)}, {firstName(user?.name)}
          </T>
          <T c="font-body-md text-body-md text-on-surface-variant">
            {classFrLabel(user?.className)}
            {days != null ? `, ${days} ${L('days to the', 'jours avant le')} ${exam}` : ''}
          </T>
        </V>

        <P c="rounded-2xl bg-primary px-space-lg py-space-lg gap-space-sm" onPress={() => navigation.navigate('Study')} accessibilityRole="button" accessibilityLabel={L('Ask the tutor', 'Demander au tuteur')}>
          <V c="flex-row items-center gap-space-sm">
            <V c="w-11 h-11 rounded-full bg-tertiary-container items-center justify-center">
              <Ic n="auto_awesome" s={24} c="on-tertiary-container" />
            </V>
            <T c="font-headline-md text-headline-md text-on-primary flex-1">{L('Ask the tutor', 'Posez votre question au tuteur')}</T>
          </V>
          <T c="font-body-md text-body-md text-on-primary" style={{ opacity: 0.88 }}>
            {L('Type, speak or photograph an exercise: it is solved and explained step by step, for your programme.', 'Tapez, dictez ou photographiez un exercice : il est résolu et expliqué pas à pas, selon votre programme.')}
          </T>
        </P>

        <Section title={L('Work with the AI', 'Travailler avec l’IA')}>
          <V c="flex-row">
            <Shortcut icon="co_present" label={L('Solve on the board', 'Résoudre au tableau')} onPress={() => navigation.navigate('Workspace', { subject })} />
            <Shortcut icon="photo_camera" label={L('Photo of an exercise', 'Photo d’un exercice')} onPress={() => navigation.navigate('StudyChat', { intent: 'solve' })} />
            <Shortcut icon="fact_check" label={L('Mark my work', 'Corriger ma copie')} onPress={() => navigation.navigate('MarkAny', { subject })} />
            <Shortcut icon="description" label={L('My notes', 'Mes notes')} onPress={() => navigation.navigate('StudyChat', { intent: 'notes' })} />
          </V>
        </Section>

        <P c="flex-row items-center gap-space-sm rounded-xl bg-surface-container-low px-space-md py-space-md" onPress={() => navigation.navigate('Notifications')} accessibilityRole="button">
          <Ic n="notifications" s={22} c="primary-container" />
          <T c="font-label-lg text-label-lg text-on-surface flex-1">{L('Reminders and messages', 'Rappels et messages')}</T>
          <Ic n="chevron_right" s={20} c="outline" />
        </P>

        <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
          {L(
            'Lessons and papers for the francophone programme are coming to Klass8. Until then, the tutor answers following your class and your exam.',
            'Les leçons et épreuves du programme francophone arrivent bientôt sur Klass8. En attendant, le tuteur répond selon votre classe et votre examen.'
          )}
        </T>
      </V>
    </Screen>
  );
}
