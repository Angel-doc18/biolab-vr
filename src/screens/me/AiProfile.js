// What the AI knows about you: the facts it reads from your account (class,
// school system, progress; a parent's children; a teacher's classes) and the
// notes it writes from your chats, so it helps you as you are. You can clear
// the notes at any time; the facts follow your account.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { Ic, P, T, V } from '../../ui/kit';
import { ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { del, get } from '../../api/client';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';

function Block({ title, sub, children }) {
  return (
    <V c="bg-surface-container-lowest rounded-xl p-space-md shadow-sm gap-space-sm">
      <V c="gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
          {title}
        </T>
        {!!sub && (
          <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
            {sub}
          </T>
        )}
      </V>
      {children}
    </V>
  );
}

const lines = (text) =>
  String(text || '')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l) => l.trim());

export default function AiProfile() {
  const { user } = useApp();
  const L = useL();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, showToast] = useToast();

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await get('/v1/me/ai-profile'));
    } catch (e) {
      setError(e);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const clear = async () => {
    setBusy(true);
    setError(null);
    try {
      await del('/v1/me/ai-profile');
      setAsking(false);
      showToast(L('The notes are cleared', 'Les notes sont effacées'));
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const how =
    user?.role === 'parent'
      ? L('The AI speaks to you as a parent: about your child, in plain words, with things you can do at home. It does not quiz you.', 'L’IA vous parle en parent : de votre enfant, avec des mots simples et des choses à faire à la maison. Elle ne vous interroge pas.')
      : user?.role === 'teacher'
        ? L('The AI speaks to you as a colleague: marking guides, common errors and ideas for your lessons.', 'L’IA vous parle en collègue : barèmes, erreurs fréquentes et idées pour vos cours.')
        : user?.role === 'partner'
          ? L('The AI speaks to you as an ambassador: plain answers, and help explaining Klass8 to the people you invite.', 'L’IA vous parle en ambassadeur : des réponses simples, et de l’aide pour présenter Klass8 aux personnes que vous invitez.')
          : L('The AI teaches you at your class level, step by step, and goes back over what you find hard.', 'L’IA vous enseigne au niveau de votre classe, pas à pas, et revient sur ce qui vous est difficile.');

  return (
    <V c="flex-1">
      <Screen bg="bg-surface" header={<StackHeader title={L('What the AI knows about you', 'Ce que l’IA sait de vous')} />}>
        <V c="pt-space-md pb-space-xl gap-space-md">
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {how}
          </T>
          <ErrorNote error={error} />
          {!data && !error && <ActivityIndicator style={{ marginTop: 24 }} />}
          {!!data && (
            <>
              <Block title={L('From your account', 'De votre compte')} sub={L('Read each time you ask, so it is always up to date.', 'Lu à chaque question, donc toujours à jour.')}>
                {lines(data.facts).map((l, i) => (
                  <T key={i} c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20, paddingLeft: /^\s/.test(l) ? 12 : 0 }}>
                    {l.trim()}
                  </T>
                ))}
              </Block>
              <Block
                title={L('Notes from your chats', 'Notes tirées de vos conversations')}
                sub={L('Written by the AI from what you ask in Study and the tutor: what you work on, what you find hard, how you like to learn.', 'Écrites par l’IA à partir de vos questions dans Étude et au tuteur : ce que vous travaillez, ce qui vous est difficile, votre façon d’apprendre.')}
              >
                {lines(data.notes).length ? (
                  lines(data.notes).map((l, i) => (
                    <V key={i} c="flex-row gap-2">
                      <T c="font-body-sm text-body-sm text-on-surface-variant">•</T>
                      <T c="flex-1 font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>
                        {l}
                      </T>
                    </V>
                  ))
                ) : (
                  <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                    {L('No notes yet. They appear after a few questions.', 'Pas encore de notes. Elles apparaissent après quelques questions.')}
                  </T>
                )}
                {lines(data.notes).length > 0 &&
                  (asking ? (
                    <V c="gap-space-xs pt-space-xs">
                      <T c="font-body-sm text-body-sm text-on-surface">{L('Clear these notes? The AI starts again from your next questions.', 'Effacer ces notes ? L’IA repart de vos prochaines questions.')}</T>
                      <V c="flex-row gap-space-sm">
                        <P c="flex-1 h-11 rounded-xl bg-error items-center justify-center" onPress={clear} disabled={busy} accessibilityRole="button">
                          {busy ? <ActivityIndicator color="#fff" /> : <T c="font-label-lg text-label-lg text-on-error">{L('Clear the notes', 'Effacer les notes')}</T>}
                        </P>
                        <P c="flex-1 h-11 rounded-xl bg-surface-container items-center justify-center" onPress={() => setAsking(false)} accessibilityRole="button">
                          <T c="font-label-lg text-label-lg text-on-surface">{L('Keep them', 'Les garder')}</T>
                        </P>
                      </V>
                    </V>
                  ) : (
                    <P c="flex-row items-center gap-2 pt-space-xs self-start" onPress={() => setAsking(true)} accessibilityRole="button" hitSlop={8}>
                      <Ic n="delete" s={18} c="error" />
                      <T c="font-label-md text-label-md text-error">{L('Clear the notes', 'Effacer les notes')}</T>
                    </P>
                  ))}
              </Block>
              <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 19 }}>
                {L('Only you and the AI see this. Ask the AI “What do you know about me?” in Study to hear it in its own words.', 'Vous seul et l’IA voyez ceci. Demandez à l’IA « Que sais-tu de moi ? » dans Étude pour l’entendre avec ses mots.')}
              </T>
            </>
          )}
        </V>
      </Screen>
      {toast}
    </V>
  );
}
