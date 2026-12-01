// GCE past papers: every paper this person can see (Klass8's, and their
// teacher's), by subject, paper and year, with what is already on the phone.
// Teachers can add their own papers from here.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { Ic, P, T, V } from '../../ui/kit';
import { ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { SubjectIcon } from '../../ui/hub';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { listPapers } from '../../lib/pastPapers';
import { subjectName } from '../../data/subjects';

const KIND = { 1: ['Multiple choice', 'QCM'], 2: ['Structured', 'Structurée'], 3: ['Practical', 'Pratique'] };
export const duration = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`) : null);

function Chip({ on, label, onPress }) {
  return (
    <P c={`h-9 px-3.5 rounded-full items-center justify-center border ${on ? 'bg-primary-container border-primary-container' : 'bg-surface-container-lowest border-outline-variant'}`} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <T c="font-label-md text-label-md" style={{ color: on ? '#ffffff' : undefined, fontWeight: '600' }}>
        {label}
      </T>
    </P>
  );
}

function PaperRow({ p, L, lang, first, locked, onPress }) {
  const kind = KIND[p.paper] || KIND[2];
  const practice = p.kind === 'practice';
  return (
    <P c={`flex-row items-center gap-space-sm px-space-md py-space-sm ${first ? '' : 'border-t border-surface-container'}`} onPress={onPress} accessibilityRole="button" accessibilityLabel={p.title}>
      <SubjectIcon id={p.subject} size={44} />
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }} numberOfLines={1}>
          {practice ? `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}, ${L('Set', 'Série')} ${String(p.title).match(/Set (\d+)/)?.[1] || ''}` : `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}`}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={2}>
          {[practice ? null : `${p.session ? `${p.session} ` : ''}${p.year}`, kind[lang === 'fr' ? 1 : 0], `${p.questions} ${L('questions', 'questions')}`, duration(p.minutes)].filter(Boolean).join(', ')}
        </T>
        {p.owner === 'teacher' && <T c="font-label-sm text-label-sm text-secondary">{L('From your teacher', 'De votre enseignant')}</T>}
      </V>
      {locked ? <Ic n="lock" s={20} c="outline" /> : p.stale ? <Ic n="sync" s={20} c="tertiary" /> : p.kept ? <Ic n="offline_pin" s={20} c="secondary" fill /> : <Ic n="chevron_right" s={22} c="outline" />}
    </P>
  );
}

export default function PastPapers({ navigation, route }) {
  const { user, prefs, pro, subject: current } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [subject, setSubject] = useState(route.params?.subject || current || 'all');
  const [paper, setPaper] = useState(0);
  const [kind, setKind] = useState(route.params?.kind || 'past'); // 'past' (free) | 'practice' (full access)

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
    const have = [...new Set((data?.papers || []).filter((p) => (p.kind || 'past') === kind).map((p) => p.subject))];
    const mine = user?.subjects || [];
    return have.sort((a, b) => (mine.includes(b) ? 1 : 0) - (mine.includes(a) ? 1 : 0) || a.localeCompare(b));
  }, [data, user?.subjects, kind]);
  // a subject with no paper of this kind: show all subjects
  useEffect(() => {
    if (data && subject !== 'all' && !subjects.includes(subject)) setSubject('all');
  }, [data, subject, subjects]);
  const every = data?.papers || [];
  const hasPractice = every.some((p) => p.kind === 'practice');
  const all = every.filter((p) => (p.kind || 'past') === kind);
  const inSubject = all.filter((p) => subject === 'all' || p.subject === subject);
  const kinds = [...new Set(inSubject.map((p) => p.paper))].sort();
  const shown = inSubject.filter((p) => !paper || p.paper === paper);
  const years = [...new Set(shown.map((p) => p.year))].sort((a, b) => b - a);
  const kept = all.filter((p) => p.kept).length;

  return (
    <Screen
      header={<StackHeader title={L('GCE past papers', 'Annales du GCE')} avatar={false} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} />}
    >
      <V c="gap-space-md pt-space-md pb-space-xl">
        <V c="rounded-2xl p-space-md gap-space-xs bg-primary-container">
          <V c="flex-row items-center gap-space-sm">
            <V c="w-11 h-11 rounded-xl items-center justify-center" style={{ backgroundColor: 'rgba(255,255,255,0.14)' }}>
              <Ic n="history_edu" s={24} c="on-primary" />
            </V>
            <V c="flex-1">
              <T c="font-headline-sm text-headline-sm" style={{ color: '#ffffff', fontWeight: '800' }}>
                {data ? `${all.length} ${L(all.length === 1 ? 'paper' : 'papers', all.length === 1 ? 'épreuve' : 'épreuves')}` : L('Past papers', 'Annales')}
              </T>
              <T c="font-body-sm text-body-sm" style={{ color: 'rgba(255,255,255,0.82)' }}>
                {kept ? `${kept} ${L('saved on this phone', 'sur ce téléphone')}` : L('Open one to keep it on this phone', 'Ouvrez-en une pour la garder sur ce téléphone')}
              </T>
            </V>
          </V>
          <T c="font-body-sm text-body-sm" style={{ color: 'rgba(255,255,255,0.9)', lineHeight: 20 }}>
            {L('The questions as they were set, each solved step by step. Saved papers work without internet.', 'Les questions telles qu’elles ont été posées, chacune résolue pas à pas. Les épreuves gardées marchent sans internet.')}
          </T>
        </V>

        {user?.role === 'teacher' && (
          <P c="flex-row items-center gap-space-sm p-space-md rounded-2xl bg-surface-container-lowest border border-dashed border-outline-variant" onPress={() => navigation.navigate('PastEdit', { admin: false })} accessibilityRole="button">
            <Ic n="add_circle" s={24} c="primary-container" />
            <V c="flex-1">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>{L('Add a paper for my classes', 'Ajouter une épreuve pour mes classes')}</T>
              <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Photograph its pages or send its PDF', 'Photographiez ses pages ou envoyez son PDF')}</T>
            </V>
            <Ic n="chevron_right" s={22} c="outline" />
          </P>
        )}

        {hasPractice && (
          <V c="flex-row p-1 rounded-xl bg-surface-container-low">
            {[
              ['past', L('GCE past papers', 'Annales du GCE'), L('Free', 'Gratuites')],
              ['practice', L('Practice papers', 'Épreuves d’entraînement'), L('Full access', 'Accès complet')],
            ].map(([k, label, tag]) => (
              <P key={k} c={`flex-1 py-2 rounded-lg items-center justify-center ${kind === k ? 'bg-surface-container-lowest shadow-sm' : ''}`} onPress={() => (setKind(k), setPaper(0))} accessibilityRole="tab" accessibilityState={{ selected: kind === k }}>
                <T c="font-label-md text-label-md text-on-surface" style={{ fontWeight: kind === k ? '800' : '600' }}>
                  {label}
                </T>
                <T c="font-label-sm text-label-sm text-on-surface-variant">{tag}</T>
              </P>
            ))}
          </V>
        )}
        {kind === 'practice' && (
          <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
            {pro
              ? L('Klass8 practice papers in the GCE format, from Klass8’s own questions, with every answer explained.', 'Des épreuves d’entraînement Klass8 au format du GCE, avec les questions de Klass8 et chaque réponse expliquée.')
              : L('Klass8 practice papers come with full access. GCE past papers stay free.', 'Les épreuves d’entraînement Klass8 sont incluses dans l’accès complet. Les annales du GCE restent gratuites.')}
          </T>
        )}
        {data?.offline && (
          <V c="flex-row items-center gap-space-sm p-space-sm rounded-xl bg-surface-container-low">
            <Ic n="cloud_off" s={20} c="primary-container" />
            <T c="flex-1 font-body-sm text-body-sm text-on-surface">{L('No internet: your saved papers still open.', 'Pas d’internet : vos épreuves gardées s’ouvrent quand même.')}</T>
          </V>
        )}

        {subjects.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip on={subject === 'all'} label={L('All subjects', 'Toutes')} onPress={() => (setSubject('all'), setPaper(0))} />
            {subjects.map((s) => (
              <Chip key={s} on={subject === s} label={subjectName(s, lang)} onPress={() => (setSubject(s), setPaper(0))} />
            ))}
          </ScrollView>
        )}
        {kinds.length > 1 && (
          <V c="flex-row p-1 rounded-xl bg-surface-container-low">
            {[0, ...kinds].map((k) => (
              <P key={k} c={`flex-1 h-9 rounded-lg items-center justify-center ${paper === k ? 'bg-surface-container-lowest shadow-sm' : ''}`} onPress={() => setPaper(k)} accessibilityRole="button" accessibilityState={{ selected: paper === k }}>
                <T c="font-label-md text-label-md text-on-surface" style={{ fontWeight: paper === k ? '700' : '500' }}>
                  {k ? `${L('Paper', 'Épreuve')} ${k}` : L('All', 'Toutes')}
                </T>
              </P>
            ))}
          </V>
        )}

        <ErrorNote error={error} />
        {data && !shown.length && (
          <V c="items-center gap-space-sm py-space-xl px-space-md">
            <V c="w-16 h-16 rounded-2xl bg-surface-container-low items-center justify-center">
              <Ic n="history_edu" s={32} c="outline" />
            </V>
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>{L('No papers here yet', 'Pas encore d’épreuve ici')}</T>
            <T c="font-body-md text-body-md text-on-surface-variant text-center" style={{ lineHeight: 22 }}>
              {user?.role === 'teacher' ? L('Add one for your classes above.', 'Ajoutez-en une pour vos classes ci-dessus.') : L('Klass8 and your teachers add papers; they appear here.', 'Klass8 et vos enseignants ajoutent des épreuves ; elles apparaissent ici.')}
            </T>
          </V>
        )}
        {(kind === 'practice' ? [...new Set(shown.map((p) => p.paper))].sort() : years).map((g) => {
          const group = kind === 'practice' ? shown.filter((p) => p.paper === g).sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title, undefined, { numeric: true })) : shown.filter((p) => p.year === g);
          return (
            <V key={g} c="gap-space-xs">
              <T c="font-label-lg text-label-lg text-on-surface px-1" style={{ fontWeight: '800' }}>
                {kind === 'practice' ? `${L('Paper', 'Épreuve')} ${g}` : String(g)}
              </T>
              <V c="rounded-2xl bg-surface-container-lowest border border-surface-container overflow-hidden">
                {group.map((p, i) => (
                  <PaperRow key={p.id} p={p} L={L} lang={lang} first={i === 0} locked={p.kind === 'practice' && !pro} onPress={() => (p.kind === 'practice' && !pro ? navigation.navigate('Paywall') : navigation.navigate('PastPaper', { id: p.id, version: p.version, title: p.title }))} />
                ))}
              </V>
            </V>
          );
        })}
      </V>
    </Screen>
  );
}
