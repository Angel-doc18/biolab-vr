// GCE past papers: every paper this person can see (Klass8's, and their
// teacher's), by subject and year, with what is already on the phone. Opens
// a paper. Teachers can add their own papers from here.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl } from 'react-native';
import { Ic, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { listPapers } from '../../lib/pastPapers';
import { subjectName } from '../../data/subjects';

const PAPER_NAME = { 1: ['Paper 1', 'Épreuve 1'], 2: ['Paper 2', 'Épreuve 2'], 3: ['Paper 3', 'Épreuve 3'] };
const PAPER_KIND = { 1: ['multiple choice', 'QCM'], 2: ['structured questions', 'questions structurées'], 3: ['practical', 'pratique'] };

function PaperCard({ p, L, lang, onPress }) {
  const kind = PAPER_KIND[p.paper] || ['', ''];
  return (
    <P c="bg-surface-container-lowest rounded-xl p-space-md gap-space-xs border border-surface-container shadow-sm" onPress={onPress} scale={0.99} accessibilityRole="button" accessibilityLabel={p.title}>
      <V c="flex-row items-center gap-space-sm">
        <V c="w-12 h-12 rounded-xl items-center justify-center bg-primary-container">
          <T c="font-label-lg text-label-lg" style={{ color: '#ffffff', fontWeight: '800' }}>
            {String(p.year).slice(-2)}
          </T>
        </V>
        <V c="flex-1 gap-0.5">
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {`${(PAPER_NAME[p.paper] || ['Paper', 'Épreuve'])[lang === 'fr' ? 1 : 0]}, ${p.session ? `${p.session} ` : ''}${p.year}`}
          </T>
          <T c="font-body-sm text-body-sm text-on-surface-variant">
            {`${subjectName(p.subject, lang)}, ${kind[lang === 'fr' ? 1 : 0]}, ${p.questions} ${L(p.questions === 1 ? 'question' : 'questions', p.questions === 1 ? 'question' : 'questions')}${p.minutes ? `, ${p.minutes >= 60 ? `${Math.floor(p.minutes / 60)} h${p.minutes % 60 ? ` ${p.minutes % 60}` : ''}` : `${p.minutes} min`}` : ''}`}
          </T>
        </V>
        <Ic n="chevron_right" c="outline" />
      </V>
      <V c="flex-row flex-wrap gap-1.5">
        {p.owner === 'teacher' && <Tag icon="school" text={L('From your teacher', 'De votre enseignant')} />}
        {p.kept && !p.stale && <Tag icon="offline_pin" text={L('On this phone', 'Sur ce téléphone')} ok />}
        {p.stale && <Tag icon="sync" text={L('Updated: open it to refresh', 'Mise à jour : ouvrez-la')} />}
      </V>
    </P>
  );
}

function Tag({ icon, text, ok }) {
  return (
    <V c={`flex-row items-center gap-1 px-2 py-0.5 rounded-full ${ok ? 'bg-secondary-container/40' : 'bg-surface-container'}`}>
      <Ic n={icon} s={14} c={ok ? 'secondary' : 'primary-container'} />
      <T c="font-label-sm text-label-sm text-on-surface">{text}</T>
    </V>
  );
}

export default function PastPapers({ navigation, route }) {
  const { user, prefs } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [subject, setSubject] = useState(route.params?.subject || 'all');

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await listPapers());
    } catch (e) {
      setError(e);
    }
  }, []);
  useEffect(() => {
    load();
    return navigation.addListener('focus', load);
  }, [load, navigation]);

  // the subjects with papers, the person's own subjects first
  const subjects = useMemo(() => {
    const have = [...new Set((data?.papers || []).map((p) => p.subject))];
    const mine = user?.subjects || [];
    return have.sort((a, b) => (mine.includes(b) ? 1 : 0) - (mine.includes(a) ? 1 : 0) || a.localeCompare(b));
  }, [data, user?.subjects]);
  const shown = (data?.papers || []).filter((p) => subject === 'all' || p.subject === subject);
  const years = [...new Set(shown.map((p) => p.year))].sort((a, b) => b - a);

  return (
    <Screen
      header={<StackHeader title={L('GCE past papers', 'Épreuves du GCE')} avatar={false} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} />}
    >
      <V c="gap-space-md pt-space-md pb-space-xl">
        <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
          {L(
            'The questions exactly as they were set, with every answer worked out step by step. Open a paper once and it stays on your phone: it then works without internet.',
            'Les questions exactement comme elles ont été posées, avec chaque réponse résolue pas à pas. Ouvrez une épreuve une fois : elle reste sur votre téléphone et marche ensuite sans internet.'
          )}
        </T>
        {user?.role === 'teacher' && <Cta variant="soft" icon={null} lead="add" h="h-11" label={L('Add a past paper for my classes', 'Ajouter une épreuve pour mes classes')} onPress={() => navigation.navigate('PastEdit', { admin: false })} />}
        {data?.offline && (
          <V c="flex-row items-center gap-space-sm p-space-sm rounded-xl bg-surface-container-low">
            <Ic n="cloud_off" s={20} c="primary-container" />
            <T c="flex-1 font-body-sm text-body-sm text-on-surface">{L('No internet: the papers on this phone still open.', 'Pas d’internet : les épreuves sur ce téléphone s’ouvrent quand même.')}</T>
          </V>
        )}
        {subjects.length > 1 && (
          <V c="flex-row flex-wrap gap-1.5">
            {['all', ...subjects].map((s) => (
              <P key={s} c={`px-3 py-1.5 rounded-full border ${subject === s ? 'bg-primary-container border-primary-container' : 'bg-surface-container-lowest border-outline-variant'}`} onPress={() => setSubject(s)} accessibilityRole="button" accessibilityState={{ selected: subject === s }}>
                <T c="font-label-md text-label-md" style={{ color: subject === s ? '#ffffff' : undefined, fontWeight: '600' }}>
                  {s === 'all' ? L('All subjects', 'Toutes les matières') : subjectName(s, lang)}
                </T>
              </P>
            ))}
          </V>
        )}
        <ErrorNote error={error} />
        {data && !shown.length && (
          <V c="items-center gap-space-sm py-space-xl">
            <Ic n="description" s={40} c="outline" />
            <T c="font-body-md text-body-md text-on-surface-variant text-center" style={{ lineHeight: 22 }}>
              {user?.role === 'teacher'
                ? L('No past paper here yet. Add one for your classes: photograph its pages or send its PDF.', 'Pas encore d’épreuve ici. Ajoutez-en une pour vos classes : photographiez ses pages ou envoyez son PDF.')
                : L('No past paper here yet. Klass8 and your teachers add them; they appear here.', 'Pas encore d’épreuve ici. Klass8 et vos enseignants les ajoutent ; elles apparaissent ici.')}
            </T>
          </V>
        )}
        {years.map((y) => (
          <V key={y} c="gap-space-sm">
            <T c="font-label-sm text-label-sm text-on-surface-variant">{String(y)}</T>
            {shown
              .filter((p) => p.year === y)
              .map((p) => (
                <PaperCard key={p.id} p={p} L={L} lang={lang} onPress={() => navigation.navigate('PastPaper', { id: p.id, version: p.version, title: p.title })} />
              ))}
          </V>
        ))}
      </V>
    </Screen>
  );
}
