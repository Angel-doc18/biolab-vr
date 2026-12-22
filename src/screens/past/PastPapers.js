// GCE past papers: every paper this person can see, by level, subject, paper
// and year. Klass8's GCE papers are their printed pages and open straight into
// the reader (one tap). Mock exams (set by regional boards, not the GCE Board)
// have their own tab, apart from the real GCE papers. Practice papers and
// teachers' papers open their own page. Teachers can add their own papers from
// here.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView } from 'react-native';
import { Ic, P, T, V } from '../../ui/kit';
import { ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { SubjectIcon } from '../../ui/hub';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { listPapers } from '../../lib/pastPapers';
import { subjectById, subjectName, userLevel } from '../../data/subjects';

const KIND = { 1: ['Multiple choice', 'QCM'], 2: ['Structured', 'Structurée'], 3: ['Practical', 'Pratique'] };
export const duration = (m) => (m ? (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`) : null);
const isMock = (p) => /mock/i.test(p.session || '');
// the tab a paper belongs to: the real GCE papers, the mock exams or the practice papers
const tabOf = (p) => (p.kind === 'practice' ? 'practice' : isMock(p) ? 'mock' : 'past');
// the note a printed-page paper carries (A Level: "Multiple choice", "Practical, Group 1"), in French where common
const NOTE_FR = { 'Multiple choice': 'QCM', Theory: 'Théorie', Practical: 'Pratique', Literature: 'Littérature' };

function Chip({ on, label, onPress }) {
  return (
    <P c={`h-9 px-3.5 rounded-full items-center justify-center border ${on ? 'bg-primary-container border-primary-container' : 'bg-surface-container-lowest border-outline-variant'}`} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <T c="font-label-md text-label-md" style={{ color: on ? '#ffffff' : undefined, fontWeight: '600' }}>
        {label}
      </T>
    </P>
  );
}

// a row of equal choices (levels, papers)
function Segments({ items, value, onChange }) {
  return (
    <V c="flex-row p-1 rounded-xl bg-surface-container-low">
      {items.map(([k, label, sub]) => (
        <P key={k} c={`flex-1 ${sub ? 'py-2' : 'h-9'} rounded-lg items-center justify-center ${value === k ? 'bg-surface-container-lowest shadow-sm' : ''}`} onPress={() => onChange(k)} accessibilityRole="tab" accessibilityState={{ selected: value === k }}>
          <T c="font-label-md text-label-md text-on-surface" style={{ fontWeight: value === k ? '800' : '600' }}>
            {label}
          </T>
          {!!sub && <T c="font-label-sm text-label-sm text-on-surface-variant">{sub}</T>}
        </P>
      ))}
    </V>
  );
}

function PaperRow({ p, L, lang, first, locked, onPress }) {
  const kind = KIND[p.paper] || KIND[2];
  const practice = p.kind === 'practice';
  const doc = p.format === 'document';
  const facts = [
    isMock(p) ? `${p.session} ${p.year}` : null,
    p.note != null ? (lang === 'fr' && NOTE_FR[p.note]) || p.note : kind[lang === 'fr' ? 1 : 0],
    p.solutions?.ready ? L('answers ready', 'réponses prêtes') : null,
    doc ? `${p.docPages} ${L(p.docPages === 1 ? 'page' : 'pages', p.docPages === 1 ? 'page' : 'pages')}` : `${p.questions} ${L('questions', 'questions')}`,
    duration(p.minutes),
  ];
  return (
    <P c={`flex-row items-center gap-space-sm px-space-md py-space-sm ${first ? '' : 'border-t border-surface-container'}`} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}, ${p.session ? `${p.session} ` : ''}${p.year}`}>
      <SubjectIcon id={p.subject} size={44} />
      <V c="flex-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }} numberOfLines={2}>
          {practice ? `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}, ${L('Set', 'Série')} ${String(p.title).match(/Set (\d+)/)?.[1] || ''}` : `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}`}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={2}>
          {facts.filter(Boolean).join(', ')}
        </T>
        {p.owner === 'teacher' && <T c="font-label-sm text-label-sm text-secondary">{L('From your teacher', 'De votre enseignant')}</T>}
      </V>
      {locked ? <Ic n="lock" s={20} c="outline" /> : p.stale ? <Ic n="sync" s={20} c="tertiary" /> : p.kept ? <Ic n="offline_pin" s={20} c="secondary" fill /> : <Ic n="chevron_right" s={22} c="outline" />}
    </P>
  );
}

function Group({ title, note, children }) {
  return (
    <V c="gap-space-xs">
      <V c="px-1 gap-0.5">
        <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>
          {title}
        </T>
        {!!note && <T c="font-body-sm text-body-sm text-on-surface-variant">{note}</T>}
      </V>
      <V c="rounded-2xl bg-surface-container-lowest border border-surface-container overflow-hidden">{children}</V>
    </V>
  );
}

export default function PastPapers({ navigation, route }) {
  const { user, prefs, pro, subject: current } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  // chosen in the Exams tab: only that subject's papers, never the others
  const fixed = route.params?.subject || null;
  const [subject, setSubject] = useState(fixed || current || 'all');
  const [paper, setPaper] = useState(0);
  const [kind, setKind] = useState(route.params?.kind || 'past'); // 'past' (GCE, free) | 'mock' (free) | 'practice' (full access)
  // from the Exams tab: the GCE papers whose answers are ready, to sit them
  const sitting = !!route.params?.sit;
  const [level, setLevel] = useState((fixed && subjectById(fixed)?.level) || userLevel(user));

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

  const every = (data?.papers || []).filter((p) => !fixed || p.subject === fixed);
  const tabs = ['past', 'mock', 'practice'].filter((k) => every.some((p) => tabOf(p) === k));
  // the chosen subject may have no paper of this kind: show the kind it has
  const tabKey = tabs.join();
  useEffect(() => {
    if (tabs.length && !tabs.includes(kind)) setKind(tabs[0]);
  }, [tabKey, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // sitting: only papers whose answers are all prepared (a paper half done could only be partly marked)
  const ofKind = every.filter((p) => tabOf(p) === kind && (!sitting || (p.solutions?.done && p.solutions?.ready)));
  const levels = ['O', 'A'].filter((l) => ofKind.some((p) => p.level === l));
  const lv = levels.includes(level) ? level : levels[0] || level;
  const all = ofKind.filter((p) => p.level === lv);

  // the subjects with papers, the person's own subjects first
  const subjects = useMemo(() => {
    const have = [...new Set(all.map((p) => p.subject))];
    const mine = user?.subjects || [];
    return have.sort((a, b) => (mine.includes(b) ? 1 : 0) - (mine.includes(a) ? 1 : 0) || subjectName(a, lang).localeCompare(subjectName(b, lang)));
  }, [all, user?.subjects, lang]);
  const sub = subject !== 'all' && subjects.includes(subject) ? subject : 'all';
  const inSubject = all.filter((p) => sub === 'all' || p.subject === sub);
  const kinds = [...new Set(inSubject.map((p) => p.paper))].sort();
  const shown = inSubject.filter((p) => !paper || p.paper === paper);
  const years = [...new Set(shown.map((p) => p.year))].sort((a, b) => b - a);
  const kept = all.filter((p) => p.kept).length;
  const span = all.length ? [Math.min(...all.map((p) => p.year)), Math.max(...all.map((p) => p.year))] : null;

  const open = (p) => {
    if (p.kind === 'practice' && !pro) return navigation.navigate('Paywall');
    if (sitting && p.format === 'document') return pro ? navigation.navigate('PastPaper', { id: p.id, version: p.version, title: `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}`, doc: true }) : navigation.navigate('Paywall');
    if (p.format === 'document') return navigation.navigate('PastRead', { id: p.id, doc: true, title: `${subjectName(p.subject, lang)} ${L('Paper', 'Épreuve')} ${p.paper}` });
    return navigation.navigate('PastPaper', { id: p.id, version: p.version, title: p.title });
  };
  const bySubject = (a, b) => subjectName(a.subject, lang).localeCompare(subjectName(b.subject, lang)) || a.paper - b.paper;
  const rows = (list) => list.map((p, i) => <PaperRow key={p.id} p={p} L={L} lang={lang} first={i === 0} locked={p.kind === 'practice' && !pro} onPress={() => open(p)} />);

  return (
    <Screen
      header={<StackHeader title={sitting ? L('Sit a real GCE paper', 'Composer une épreuve du GCE') : L('GCE past papers', 'Annales du GCE')} subtitle={fixed ? subjectName(fixed, lang) : undefined} subtitleColor="on-surface-variant" avatar={false} />}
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
                {kind !== 'practice'
                  ? [lv === 'A' ? L('Advanced Level', 'Advanced Level') : L('Ordinary Level', 'Ordinary Level'), span ? (span[0] === span[1] ? String(span[0]) : `${span[0]} ${L('to', 'à')} ${span[1]}`) : null].filter(Boolean).join(', ')
                  : kept
                    ? `${kept} ${L('saved on this phone', 'sur ce téléphone')}`
                    : L('Open one to keep it on this phone', 'Ouvrez-en une pour la garder sur ce téléphone')}
              </T>
            </V>
          </V>
          <T c="font-body-sm text-body-sm" style={{ color: 'rgba(255,255,255,0.9)', lineHeight: 20 }}>
            {sitting
              ? L('Real GCE papers whose answers are ready. Tap one to sit it: timed, marked and scored, then every solution on the board.', 'Les vraies épreuves du GCE dont les réponses sont prêtes. Touchez-en une pour la composer : chronométrée, corrigée et notée, puis chaque solution au tableau.')
              : kind === 'past'
              ? L('Every paper exactly as it was printed, page by page. Tap a paper to read it.', 'Chaque épreuve telle qu’elle a été imprimée, page par page. Touchez une épreuve pour la lire.')
              : kind === 'mock'
                ? L('Mock exams set by regional boards to prepare for the GCE, not by the GCE Board. Each one exactly as it was printed.', 'Des examens blancs préparés par les régions pour le GCE, pas par l’Office du GCE. Chacun tel qu’il a été imprimé.')
                : L('The questions, each solved step by step. Saved papers work without internet.', 'Les questions, chacune résolue pas à pas. Les épreuves gardées marchent sans internet.')}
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

        {tabs.length > 1 && (
          <Segments
            value={kind}
            onChange={(k) => (setKind(k), setPaper(0))}
            items={[
              ['past', L('GCE papers', 'Annales GCE'), L('Free', 'Gratuites')],
              ['mock', L('Mock exams', 'Examens blancs'), L('Free', 'Gratuits')],
              ['practice', L('Practice', 'Entraînement'), L('Full access', 'Accès complet')],
            ].filter(([k]) => tabs.includes(k))}
          />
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
            <T c="flex-1 font-body-sm text-body-sm text-on-surface">{L('No internet: GCE papers open again when you are back online.', 'Pas d’internet : les annales s’ouvrent à nouveau une fois en ligne.')}</T>
          </V>
        )}

        {levels.length > 1 && (
          <Segments
            value={lv}
            onChange={(l) => (setLevel(l), setSubject('all'), setPaper(0))}
            items={[
              ['O', L('Ordinary Level', 'Ordinary Level')],
              ['A', L('Advanced Level', 'Advanced Level')],
            ]}
          />
        )}
        {subjects.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <Chip on={sub === 'all'} label={L('All subjects', 'Toutes')} onPress={() => (setSubject('all'), setPaper(0))} />
            {subjects.map((s) => (
              <Chip key={s} on={sub === s} label={subjectName(s, lang)} onPress={() => (setSubject(s), setPaper(0))} />
            ))}
          </ScrollView>
        )}
        {kinds.length > 1 && <Segments value={kinds.includes(paper) ? paper : 0} onChange={setPaper} items={[[0, L('All', 'Toutes')], ...kinds.map((k) => [k, `${L('Paper', 'Épreuve')} ${k}`])]} />}

        <ErrorNote error={error} />
        {!data && !error && (
          <V c="items-center py-space-xl">
            <ActivityIndicator />
          </V>
        )}
        {data && !shown.length && (
          <V c="items-center gap-space-sm py-space-xl px-space-md">
            <V c="w-16 h-16 rounded-2xl bg-surface-container-low items-center justify-center">
              <Ic n="history_edu" s={32} c="outline" />
            </V>
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>{fixed ? L(`No ${subjectName(fixed, 'en')} papers here yet`, `Pas encore d’épreuve de ${subjectName(fixed, 'fr')} ici`) : L('No papers here yet', 'Pas encore d’épreuve ici')}</T>
            <T c="font-body-md text-body-md text-on-surface-variant text-center" style={{ lineHeight: 22 }}>
              {sitting ? L('The answers of the GCE papers are being prepared and checked. Each paper appears here as soon as its answers are ready.', 'Les réponses des épreuves du GCE sont en préparation et en vérification. Chaque épreuve apparaît ici dès que ses réponses sont prêtes.') : user?.role === 'teacher' ? L('Add one for your classes above.', 'Ajoutez-en une pour vos classes ci-dessus.') : L('Klass8 and your teachers add papers; they appear here.', 'Klass8 et vos enseignants ajoutent des épreuves ; elles apparaissent ici.')}
            </T>
          </V>
        )}
        {kind === 'practice'
          ? [...new Set(shown.map((p) => p.paper))].sort().map((g) => (
              <Group key={g} title={`${L('Paper', 'Épreuve')} ${g}`}>
                {rows(shown.filter((p) => p.paper === g).sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title, undefined, { numeric: true })))}
              </Group>
            ))
          : years.map((y) => (
              <Group key={y} title={String(y)}>
                {rows(shown.filter((p) => p.year === y).sort(bySubject))}
              </Group>
            ))}
      </V>
    </Screen>
  );
}
