// Send an announcement: a message that appears in the Notifications page of
// everyone, or of every student, parent or teacher. Shown as they will see it
// before it goes, and confirmed once more, since it cannot be called back.
import { useState } from 'react';
import { Ic, Input, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { Field, Label, Toggle } from '../../ui/form';
import { useL } from '../../i18n';
import { post } from '../../api/adminClient';
import { Card, Chips, Sheet } from './kit';

const BODY_MAX = 500;

export default function AdminAnnounce({ navigation, route }) {
  const L = useL();
  const update = route.params?.mode === 'update';
  const [version, setVersion] = useState('');
  const [audience, setAudience] = useState('everyone');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [email, setEmail] = useState(true);
  const [error, setError] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, showToast] = useToast();

  const who = {
    everyone: L('everyone on Klass8', 'tout le monde sur Klass8'),
    student: L('every student', 'chaque élève'),
    parent: L('every parent', 'chaque parent'),
    teacher: L('every teacher', 'chaque enseignant'),
    partner: L('every ambassador', 'chaque ambassadeur'),
  }[audience];

  const check = () => {
    setError(null);
    if (title.trim().length < 3) return setError(L('Write a short title.', 'Écrivez un titre court.'));
    if (body.trim().length < (update ? 10 : 3)) return setError(update ? L('Say in a sentence or two what changed.', 'Dites en une ou deux phrases ce qui change.') : L('Write the message.', 'Écrivez le message.'));
    setConfirm(true);
  };
  const send = async () => {
    setSending(true);
    setError(null);
    try {
      const r = update
        ? await post('/v1/admin/updates', { audience, version: version.trim() || undefined, title: title.trim(), body: body.trim(), email })
        : await post('/v1/admin/announce', { audience, title: title.trim(), body: body.trim(), email });
      setConfirm(false);
      showToast(`${L('Sent to', 'Envoyé à')} ${r.sent} ${r.sent === 1 ? L('person', 'personne') : L('people', 'personnes')}${r.emails ? `, ${r.emails} ${L('by email too', 'aussi par e-mail')}` : ''}`);
      setTitle('');
      setBody('');
      setTimeout(() => navigation.goBack(), 1200);
    } catch (e) {
      setError(e);
    } finally {
      setSending(false);
    }
  };

  return (
    <V c="flex-1">
      <Screen header={<StackHeader title={update ? L('Tell everyone about an update', 'Annoncer une mise à jour') : L('Send an announcement', 'Envoyer une annonce')} avatar={false} />} keyboard>
        <V c="gap-space-lg pt-space-md pb-space-xl">
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {update
              ? L('Say in plain words what is new. Phones with Klass8 open show it at once; the others show it when they open the app.', 'Dites simplement ce qui est nouveau. Les téléphones où Klass8 est ouvert l’affichent tout de suite, les autres à l’ouverture de l’application.')
              : L('Phones with Klass8 open show it at once; the others show it when they open the app.', 'Les téléphones où Klass8 est ouvert l’affichent tout de suite, les autres à l’ouverture de l’application.')}
          </T>
          <V c="gap-1.5">
            <Label>{L('Who it is for', 'Pour qui')}</Label>
            <Chips
              value={audience}
              onChange={setAudience}
              items={[
                ['everyone', L('Everyone', 'Tout le monde')],
                ['student', L('Students', 'Élèves')],
                ['parent', L('Parents', 'Parents')],
                ['teacher', L('Teachers', 'Enseignants')],
                ['partner', L('Ambassadors', 'Ambassadeurs')],
              ]}
            />
          </V>
          {update && <Field label={L('Version (optional)', 'Version (facultatif)')} value={version} onChangeText={setVersion} maxLength={20} placeholder="1.0.96" />}
          <Field label={L('Title', 'Titre')} value={title} onChangeText={setTitle} maxLength={120} placeholder={L('e.g. Mock exams start on Monday', 'ex. Les examens blancs commencent lundi')} />
          <V c="gap-1.5">
            <Label right={<T c="font-label-sm text-label-sm text-outline">{`${body.length}/${BODY_MAX}`}</T>}>{L('Message', 'Message')}</Label>
            <Input
              c="min-h-[140px] px-4 py-3 rounded-xl bg-surface-container-low shadow-sm text-body-md font-body-md text-on-surface"
              value={body}
              onChangeText={setBody}
              maxLength={BODY_MAX}
              multiline
              textAlignVertical="top"
              placeholder={L('Say it in a few plain sentences.', 'Dites-le en quelques phrases simples.')}
            />
          </V>

          <V c="flex-row items-center justify-between gap-space-sm">
            <V c="flex-1">
              <T c="font-label-lg text-label-lg text-on-surface">{L('Send it by email too', 'Envoyer aussi par e-mail')}</T>
              <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                {L('Reaches people at once even when Klass8 is closed.', 'Arrive tout de suite, même quand Klass8 est fermé.')}
              </T>
            </V>
            <Toggle on={email} accessibilityLabel={L('Send it by email too', 'Envoyer aussi par e-mail')} onPress={() => setEmail(!email)} />
          </V>

          {(!!title.trim() || !!body.trim()) && (
            <V c="gap-1.5">
              <Label>{L('How it will look', 'Aperçu')}</Label>
              <Card>
                <V c="flex-row gap-space-sm p-space-md">
                  <V c="w-10 h-10 rounded-full bg-surface-container items-center justify-center">
                    <Ic n="campaign" s={21} c="primary-container" />
                  </V>
                  <V c="flex-1 gap-0.5 min-w-0">
                    <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                      {title.trim() || L('Title', 'Titre')}
                    </T>
                    <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                      {body.trim()}
                    </T>
                  </V>
                </V>
              </Card>
            </V>
          )}

          <ErrorNote error={confirm ? null : error} />
          <Cta variant="dark" icon={null} lead="send" label={L('Send', 'Envoyer')} onPress={check} />
        </V>
      </Screen>
      <Sheet
        visible={confirm}
        onClose={() => !sending && setConfirm(false)}
        icon="campaign"
        busy={sending}
        cancel={L('Not yet', 'Pas encore')}
        title={`${L('Send to', 'Envoyer à')} ${who}?`}
        text={L('Once sent, it cannot be called back.', 'Une fois envoyée, elle ne peut pas être retirée.')}
        action={L('Send now', 'Envoyer maintenant')}
        onAction={send}
      >
        <ErrorNote error={confirm ? error : null} />
      </Sheet>
      {toast}
    </V>
  );
}
