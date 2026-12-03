// The night engine in the console: how many of the app's questions are
// solved, checked and kept; each night's work; the switch; and the multiple
// choice answers that did not match the bank, for a person to decide.
import { useState } from 'react';
import { Bar, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { useL } from '../../i18n';
import { currentAdmin, post, put } from '../../api/adminClient';
import { Card, Loading, Pill, Row, Section, date, useAdminLoad } from './kit';

const num = (n) => Number(n || 0).toLocaleString('en-GB');

export default function AdminNight() {
  const L = useL();
  const owner = Boolean(currentAdmin()?.can?.owner);
  const { data: d, error, busy, setData } = useAdminLoad('/v1/admin/night');
  const [working, setWorking] = useState(null);
  const [err, setErr] = useState(null);
  const [toast, showToast] = useToast();
  const act = async (what, fn, done) => {
    setWorking(what);
    setErr(null);
    try {
      const r = await fn();
      setData(() => r);
      if (done) showToast(done);
    } catch (e) {
      setErr(e);
    } finally {
      setWorking(null);
    }
  };
  if (!d) {
    return (
      <Screen header={<StackHeader title={L('Night engine', 'Moteur de nuit')} avatar={false} />}>
        <V c="pt-space-md">{error ? <ErrorNote error={error} /> : busy ? <Loading /> : null}</V>
      </Screen>
    );
  }
  const kept = (d.done.verified || 0) + (d.done.checked || 0) + (d.done.bank_wrong || 0);
  const pct = d.catalog.total ? kept / d.catalog.total : 0;
  const tonight = d.runs[0];
  return (
    <Screen header={<StackHeader title={L('Night engine', 'Moteur de nuit')} subtitle={d.on ? L('On, 23:00 to 05:00', 'Actif, 23 h à 5 h') : L('Off', 'Arrêté')} avatar={false} />}>
      {toast}
      <V c="gap-space-lg pt-space-md pb-space-xl">
        <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
          {L(
            'Every night, with the free AI keys only, it solves the app’s questions on the board, has a second pass check each one and keeps it. Students then get these solutions at once, with no AI request, and offline once downloaded. It stops when the keys are used up and carries on the next night.',
            'Chaque nuit, avec les clés IA gratuites seulement, il résout les questions de l’application au tableau, les fait vérifier par une seconde passe et les garde. Les élèves les reçoivent alors tout de suite, sans requête IA, et hors ligne une fois téléchargées. Il s’arrête quand les clés sont épuisées et reprend la nuit suivante.'
          )}
        </T>
        <ErrorNote error={err} />
        <Card c="p-space-md gap-space-sm">
          <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '800' }}>
            {`${num(kept)} / ${num(d.catalog.total)} ${L('questions kept', 'questions gardées')}`}
          </T>
          <Bar pct={pct * 100} />
          <T c="font-body-sm text-body-sm text-on-surface-variant">
            {[`${num(d.catalog.byKind.example)} ${L('worked examples', 'exemples')}`, `${num(d.catalog.byKind.check)} ${L('lesson checks', 'vérifications')}`, `${num(d.catalog.byKind.quiz)} ${L('quiz questions', 'questions de quiz')}`].join(', ')}
          </T>
          <V c="flex-row flex-wrap gap-1.5">
            <Pill text={`${num(d.done.verified)} ${L("verified", "vérifiées")}`} tone="ok" />
            {!!d.done.checked && <Pill text={`${num(d.done.checked)} ${L('kept with notes', 'gardées avec notes')}`} />}
            {!!d.done.disagree && <Pill text={`${num(d.done.disagree)} ${L('to decide', 'à trancher')}`} tone="warn" />}
            {!!d.done.failed && <Pill text={`${num(d.done.failed)} ${L('to retry', 'à refaire')}`} />}
          </V>
        </Card>

        {owner && (
          <V c="flex-row gap-space-xs">
            <V c="flex-1">
              <Cta variant={d.on ? 'soft' : 'dark'} icon={null} h="h-11" label={d.on ? L('Turn off', 'Arrêter') : L('Turn on', 'Activer')} loading={working === 'switch'} onPress={() => act('switch', () => put('/v1/admin/night', { on: !d.on }))} />
            </V>
            <V c="flex-1">
              <Cta variant="soft" icon={null} h="h-11" label={L('Do 3 now', 'En faire 3')} loading={working === 'run'} onPress={() => act('run', () => post('/v1/admin/night/run', {}), L('Done. See the counts above.', 'Fait. Voir les chiffres ci-dessus.'))} />
            </V>
          </V>
        )}

        <Section title={L('Nights', 'Nuits')}>
          <Card>
            {d.runs.length ? (
              d.runs.map((r, i) => (
                <Row
                  key={r.day}
                  first={i === 0}
                  icon="bedtime"
                  title={`${date(new Date(`${r.day}T12:00:00Z`).getTime())}: ${num(r.done)} ${L('questions', 'questions')}`}
                  sub={[`${num(r.verified)} ${L('kept', 'gardées')}`, r.disagree ? `${r.disagree} ${L('to decide', 'à trancher')}` : null, r.failed ? `${r.failed} ${L('failed', 'échouées')}` : null, r.stopped || null].filter(Boolean).join(', ')}
                />
              ))
            ) : (
              <Row first icon="bedtime" title={L('No night yet', 'Pas encore de nuit')} sub={L('It starts at 23:00, Cameroon time.', 'Il commence à 23 h, heure du Cameroun.')} />
            )}
          </Card>
          {tonight?.stopped && <T c="font-body-sm text-body-sm text-on-surface-variant">{tonight.stopped}</T>}
        </Section>

        {d.disagree.length > 0 && (
          <Section title={L('Answers to decide', 'Réponses à trancher')}>
            <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
              {L('The AI reached a different option from the app’s answer. Students do not see these solutions until you decide.', 'L’IA a trouvé une autre option que la réponse de l’application. Les élèves ne voient pas ces solutions avant votre décision.')}
            </T>
            {d.disagree.map((x) => (
              <Card key={x.id} c="p-space-md gap-space-xs">
                <T c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>
                  {x.question}
                </T>
                <T c="font-label-md text-label-md text-on-surface">{`${L('App’s answer', 'Réponse de l’application')}: ${x.key}, ${L('AI', 'IA')}: ${x.ai_key || '?'}`}</T>
                {!!x.why && <T c="font-body-sm text-body-sm text-on-surface-variant">{x.why}</T>}
                {!!x.note && <T c="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={4}>{x.note}</T>}
                {owner && (
                  <V c="flex-row gap-space-xs">
                    <P c="px-3 py-1.5 rounded-full border border-primary-container" onPress={() => act(`b-${x.id}`, () => post(`/v1/admin/night/items/${x.id}`, { right: 'bank' }), L('Kept with the app’s answer.', 'Gardée avec la réponse de l’application.'))}>
                      <T c="font-label-md text-label-md text-primary-container">{working === `b-${x.id}` ? '...' : L('The app is right', 'L’application a raison')}</T>
                    </P>
                    <P c="px-3 py-1.5 rounded-full border border-outline-variant" onPress={() => act(`a-${x.id}`, () => post(`/v1/admin/night/items/${x.id}`, { right: 'ai' }), L('Kept; the app’s answer is marked to correct.', 'Gardée ; la réponse de l’application est à corriger.'))}>
                      <T c="font-label-md text-label-md text-on-surface">{working === `a-${x.id}` ? '...' : L('The AI is right', 'L’IA a raison')}</T>
                    </P>
                  </V>
                )}
              </Card>
            ))}
          </Section>
        )}
      </V>
    </Screen>
  );
}
