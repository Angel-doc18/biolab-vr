// For a teacher: do they also have a child (or a student they look after) to
// follow? Yes adds the parent features to this same account, so nobody needs a
// second account to follow their own child.
import { useState } from 'react';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, Screen } from '../../ui/chrome';
import { useL } from '../../i18n';
import { OnbHeader, StepBar } from './Steps';

export default function FollowChild({ navigation }) {
  const L = useL();
  const [yes, setYes] = useState(null);
  const CHOICES = [
    { id: true, icon: 'family_restroom', name: L('Yes, I want to follow a child', 'Oui, je veux suivre un enfant'), body: L('Your own child, or a student you look after.', 'Votre enfant, ou un élève dont vous vous occupez.') },
    { id: false, icon: 'school', name: L('No, only my classes', 'Non, seulement mes classes'), body: L('You can add a child later from Me.', 'Vous pourrez ajouter un enfant plus tard depuis Moi.') },
  ];
  const go = () => navigation.navigate(yes ? 'LinkChild' : 'SetupDone');
  return (
    <Screen
      header={<OnbHeader onSkip={() => navigation.navigate('SetupDone')} />}
      footer={
        <V c="px-margin pt-space-sm" style={{ paddingBottom: 12 }}>
          <Cta variant="dark" icon={null} label={L('Continue', 'Continuer')} disabled={yes === null} onPress={go} />
        </V>
      }
    >
      <StepBar screen="FollowChild" />
      <V c="gap-space-xs mb-space-lg">
        <T c="font-headline-lg text-headline-lg text-on-surface tracking-tight">{L('Do you also have a child at school?', 'Avez-vous aussi un enfant à l’école ?')}</T>
        <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
          {L(
            'Say yes to add the parent features to this account: your child’s progress and reports, a study timetable, a message if they miss study time, and paying for them. You do not need a second account.',
            'Répondez oui pour ajouter les fonctions parent à ce compte : la progression et les rapports de votre enfant, un emploi du temps d’étude, un message s’il manque l’heure d’étude, et le paiement pour lui. Pas besoin d’un deuxième compte.'
          )}
        </T>
      </V>
      <V c="gap-space-sm" accessibilityRole="radiogroup">
        {CHOICES.map((k) => {
          const on = k.id === yes;
          return (
            <P key={String(k.id)} c={`w-full p-space-md rounded-xl flex-row items-center gap-space-sm ${on ? 'bg-surface-container-low border-2 border-primary-container' : 'bg-surface-container-lowest border border-outline-variant'}`} onPress={() => setYes(k.id)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
              <V c="w-11 h-11 rounded-full bg-surface-container items-center justify-center">
                <Ic n={k.icon} s={22} c="primary-container" />
              </V>
              <V c="flex-1 gap-0.5">
                <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                  {k.name}
                </T>
                <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                  {k.body}
                </T>
              </V>
              <V c={`w-6 h-6 rounded-full items-center justify-center ${on ? 'bg-primary-container' : 'border-2 border-outline-variant'}`}>{on && <Ic n="check" s={16} c="on-primary" />}</V>
            </P>
          );
        })}
      </V>
    </Screen>
  );
}
