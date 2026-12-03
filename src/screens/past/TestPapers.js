// A teacher's test papers: start a new one (type the questions, photograph or
// upload them), or let the Assistant write one from notes. Each test becomes
// a black and white PDF with its marking guide.
import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, Spinner, StackHeader } from '../../ui/chrome';
import { get, post } from '../../api/client';
import { useApp } from '../../state/store';
import { useL, useLang } from '../../i18n';
import { subjectName } from '../../data/subjects';

export default function TestPapers({ navigation }) {
  const { user } = useApp();
  const L = useL();
  const lang = useLang();
  const [tests, setTests] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    get('/v1/teacher/past?kind=test')
      .then((r) => setTests(r.papers || []))
      .catch((e) => (setError(e), setTests((x) => x || [])));
  }, []);
  useFocusEffect(load);
  useEffect(() => {
    get('/v1/classes')
      .then((r) => setSubjects([...new Set([...(r.items || []).map((c) => c.subject).filter(Boolean), ...(user?.subjects || [])])]))
      .catch(() => setSubjects(user?.subjects || []));
  }, [user]);

  const start = async (subject) => {
    setBusy(subject);
    setError(null);
    try {
      const r = await post('/v1/teacher/past', { kind: 'test', subject });
      setChoosing(false);
      navigation.navigate('TestPaper', { id: r.paper.id });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  const list = subjects.length ? subjects : ['biology', 'chemistry', 'physics', 'maths', 'english'];

  return (
    <Screen header={<StackHeader title={L('Test papers', 'Épreuves')} />}>
      <V c="pt-space-md pb-space-xl gap-space-lg">
        <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
          {L(
            'Type your questions, or photograph or upload the ones you wrote. Klass8 lays them out as a clean black and white paper with your school’s header, then makes the marking guide.',
            'Tapez vos questions, ou photographiez ou envoyez celles que vous avez écrites. Klass8 les met en page en noir et blanc avec l’en-tête de votre école, puis fait le guide de correction.'
          )}
        </T>
        {choosing ? (
          <V c="rounded-2xl border border-surface-container p-space-md gap-space-sm">
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
              {L('Which subject?', 'Quelle matière ?')}
            </T>
            <V c="flex-row flex-wrap gap-1.5">
              {list.map((id) => (
                <P key={id} c="px-3 py-2 rounded-full border border-outline-variant bg-surface-container-lowest" onPress={() => start(id)} disabled={!!busy}>
                  <T c="font-label-md text-label-md text-on-surface">{busy === id ? L('Starting...', 'Création...') : subjectName(id, lang)}</T>
                </P>
              ))}
            </V>
          </V>
        ) : (
          <Cta variant="dark" icon={null} lead="add" label={L('New test paper', 'Nouvelle épreuve')} onPress={() => setChoosing(true)} />
        )}
        <P c="flex-row items-center gap-space-sm" onPress={() => navigation.navigate('StudyChat', { intent: 'quiz' })} accessibilityRole="button">
          <Ic n="auto_awesome" s={20} c="primary-container" />
          <T c="font-label-lg text-label-lg text-primary-container flex-1">{L('Or let the Assistant write a test from your notes', 'Ou laissez l’Assistant écrire un devoir à partir de vos notes')}</T>
        </P>
        <ErrorNote error={error} />
        {!tests ? (
          <Spinner />
        ) : tests.length ? (
          <V c="rounded-2xl border border-surface-container overflow-hidden">
            {tests.map((t, i) => (
              <P key={t.id} c={`px-space-md py-space-sm flex-row items-center gap-space-sm ${i ? 'border-t border-surface-container' : ''}`} onPress={() => navigation.navigate('TestPaper', { id: t.id })}>
                <V c="flex-1 gap-0.5">
                  <T c="font-label-lg text-label-lg text-on-surface" numberOfLines={1}>
                    {t.title}
                  </T>
                  <T c="font-body-sm text-body-sm text-on-surface-variant">
                    {[t.approvedAt ? L('Approved', 'Approuvée') : L('Draft', 'Brouillon'), `${t.questions || 0} ${L('questions', 'questions')}`, t.header?.school].filter(Boolean).join(', ')}
                  </T>
                </V>
                <Ic n="chevron_right" s={22} c="outline" />
              </P>
            ))}
          </V>
        ) : null}
      </V>
    </Screen>
  );
}
