// A teacher's test paper, in order:
//   1. The questions: typed (multiple choice with its options and answer, or
//      structured with its marks), and/or photographed or uploaded and read
//      by Klass8. Where the reading is not sure of a word, the teacher is
//      asked, with the likely readings to pick from or their own.
//   2. The paper's details: school, subject, class, term, sequence, duration.
//   3. Check the preview and approve it.
//   4. The PDF (black and white, ready to print), the marking guide, and every
//      question solved and explained on the board.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, Text, View } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { Field } from '../../ui/form';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import * as api from '../../api/client';
import { pickStudyDocuments, pickStudyPhotos } from '../../lib/studyFiles';
import { durationText, guideHtml, savePdf, testHtml } from '../../lib/testPdf';
import { SolutionAnswer } from '../study/messages';
import { PageThumb, QuestionRow } from './PastEditor';

const BASE = '/v1/teacher/past';
const LETTERS = ['A', 'B', 'C', 'D'];
const DURATIONS = [30, 45, 60, 90, 120, 150, 180];
const FIELD = 'px-space-sm py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body-md text-body-md text-on-surface';
const SERIF = Platform.select({ web: '"Times New Roman", Times, serif', default: 'serif' });

function Block({ n, title, done, children }) {
  return (
    <V c="bg-surface-container-lowest rounded-xl p-space-md gap-space-sm border border-surface-container">
      <V c="flex-row items-center gap-space-sm">
        <V c={`w-8 h-8 rounded-full items-center justify-center ${done ? 'bg-secondary' : 'bg-primary-container'}`}>
          {done ? <Ic n="check" s={18} c="on-primary" /> : <T c="font-label-lg text-label-lg" style={{ color: '#ffffff', fontWeight: '800' }}>{String(n)}</T>}
        </V>
        <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
          {title}
        </T>
      </V>
      {children}
    </V>
  );
}

function Chip({ on, label, onPress }) {
  return (
    <P c={`px-3 py-1.5 rounded-full border ${on ? 'bg-primary-container border-primary-container' : 'border-outline-variant bg-surface-container-lowest'}`} onPress={onPress} accessibilityState={{ selected: on }}>
      <T c={`font-label-md text-label-md ${on ? 'text-on-primary' : 'text-on-surface'}`}>{label}</T>
    </P>
  );
}

// A question typed by the teacher.
function NewQuestion({ L, onAdd, onCancel }) {
  const [kind, setKind] = useState('mcq');
  const [text, setText] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [key, setKey] = useState(null);
  const [marks, setMarks] = useState('');
  const [parts, setParts] = useState([]);
  const [busy, setBusy] = useState(false);
  const mcq = kind === 'mcq';
  const ready = mcq ? text.trim() && options.filter((o) => o.trim()).length >= 2 && key : (text.trim() || parts.some((p) => p.text.trim())) && (marks || parts.some((p) => p.marks));
  const add = async () => {
    setBusy(true);
    const ok = await onAdd(
      mcq
        ? { kind, text: text.trim(), options: options.map((o, i) => o.trim() && `${LETTERS[i]}. ${o.trim().replace(/^[A-D][.)]\s*/i, '')}`).filter(Boolean), key, marks: 1 }
        : { kind, text: text.trim(), parts: parts.filter((p) => p.text.trim()).map((p) => ({ label: p.label, text: p.text.trim(), marks: p.marks ? Number(p.marks) : null })), marks: marks ? Number(marks) : null }
    );
    setBusy(false);
    if (ok) {
      setText('');
      setOptions(['', '', '', '']);
      setKey(null);
      setMarks('');
      setParts([]);
    }
  };
  return (
    <V c="gap-space-xs p-space-sm rounded-xl bg-surface-container-low">
      <V c="flex-row gap-space-xs">
        <Chip on={mcq} label={L('Multiple choice', 'QCM')} onPress={() => setKind('mcq')} />
        <Chip on={!mcq} label={L('Structured', 'Structurée')} onPress={() => setKind('structured')} />
      </V>
      <Input c={`${FIELD} min-h-[72px]`} value={text} onChangeText={setText} multiline textAlignVertical="top" placeholder={L('Type the question', 'Tapez la question')} />
      {mcq ? (
        <>
          {options.map((o, i) => (
            <V key={i} c="flex-row items-center gap-space-xs">
              <P c={`w-9 h-9 rounded-full items-center justify-center border ${key === LETTERS[i] ? 'bg-secondary border-secondary' : 'border-outline-variant'}`} onPress={() => setKey(LETTERS[i])} accessibilityLabel={L(`${LETTERS[i]} is the answer`, `${LETTERS[i]} est la réponse`)}>
                <T c="font-label-lg text-label-lg" style={{ fontWeight: '800', color: key === LETTERS[i] ? '#ffffff' : undefined }}>
                  {LETTERS[i]}
                </T>
              </P>
              <Input c={`${FIELD} flex-1`} value={o} onChangeText={(t) => setOptions((x) => x.map((y, j) => (j === i ? t : y)))} placeholder={`${L('Option', 'Option')} ${LETTERS[i]}`} />
            </V>
          ))}
          <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Tap the letter of the right answer.', 'Touchez la lettre de la bonne réponse.')}</T>
        </>
      ) : (
        <>
          {parts.map((pt, i) => (
            <V key={i} c="flex-row gap-space-xs items-start">
              <T c="font-label-lg text-label-lg text-on-surface pt-2.5 w-7">({pt.label})</T>
              <Input c={`${FIELD} flex-1 min-h-[44px]`} value={pt.text} onChangeText={(t) => setParts((x) => x.map((y, j) => (j === i ? { ...y, text: t } : y)))} multiline placeholder={L('The part', 'La partie')} />
              <Input c={`${FIELD} w-16`} value={pt.marks} onChangeText={(t) => setParts((x) => x.map((y, j) => (j === i ? { ...y, marks: t.replace(/\D/g, '').slice(0, 2) } : y)))} keyboardType="number-pad" placeholder={L('Marks', 'Pts')} />
            </V>
          ))}
          <V c="flex-row items-center gap-space-sm">
            <P onPress={() => setParts((x) => [...x, { label: String.fromCharCode(97 + x.length), text: '', marks: '' }])} hitSlop={6}>
              <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{L('Add a part (a), (b)...', 'Ajouter une partie (a), (b)...')}</T>
            </P>
            {!parts.length && (
              <V c="flex-row items-center gap-space-xs ml-auto">
                <T c="font-label-md text-label-md text-on-surface-variant">{L('Marks', 'Points')}</T>
                <Input c={`${FIELD} w-16`} value={marks} onChangeText={(t) => setMarks(t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
              </V>
            )}
          </V>
        </>
      )}
      <V c="flex-row gap-space-xs">
        <V c="flex-1">
          <Cta variant="dark" icon={null} h="h-10" label={L('Add the question', 'Ajouter la question')} disabled={!ready} loading={busy} onPress={add} />
        </V>
        <V c="flex-1">
          <Cta variant="soft" icon={null} h="h-10" label={L('Close', 'Fermer')} onPress={onCancel} />
        </V>
      </V>
    </V>
  );
}

// What Klass8 could not read for sure: pick a likely reading or type it.
function Doubt({ q, d, L, onAnswer }) {
  const [own, setOwn] = useState('');
  return (
    <V c="gap-1.5 py-space-xs border-b border-surface-container">
      <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
        {`${L('Question', 'Question')} ${q.label}${d.where ? `, ${d.where}` : ''}: ${L('it read', 'lu')} “${d.read}”. ${L('Is it:', 'Est-ce :')}`}
      </T>
      <V c="flex-row flex-wrap gap-1.5">
        {[...new Set([d.read, ...d.choices])].slice(0, 4).map((c) => (
          <Chip key={c} label={c} onPress={() => onAnswer(c)} />
        ))}
      </V>
      <V c="flex-row items-center gap-space-xs">
        <Input c={`${FIELD} flex-1`} value={own} onChangeText={setOwn} placeholder={L('None of these: type it', 'Aucun : tapez-le')} />
        <V c="w-20">
          <Cta variant="soft" icon={null} h="h-10" label="OK" disabled={!own.trim()} onPress={() => onAnswer(own.trim())} />
        </V>
      </V>
    </V>
  );
}

// The paper as it will print: black on white, in Times (plain Text, so the
// app's own font does not apply).
function Preview({ paper, L, fr }) {
  const h = paper.header || {};
  const S = (extra) => ({ fontFamily: SERIF, color: '#000000', fontSize: 14, lineHeight: 20, ...extra });
  return (
    <View style={{ backgroundColor: '#ffffff', padding: 18, gap: 10 }}>
      <View style={{ borderWidth: 1.5, borderColor: '#000000', padding: 10, gap: 2 }}>
        <Text style={S({ fontSize: 17, lineHeight: 22, fontWeight: '700', textTransform: 'uppercase', textAlign: 'center' })}>{h.school || L('School name', 'Nom de l’école')}</Text>
        <Text style={S({ fontWeight: '700', textTransform: 'uppercase', textAlign: 'center' })}>{h.sequence ? `${L('Sequence', 'Séquence')} ${h.sequence} ${L('test', 'évaluation')}` : L('Test', 'Évaluation')}</Text>
        <View style={{ borderTopWidth: 0.75, borderColor: '#000000', marginTop: 6, paddingTop: 4, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 2 }}>
          <Text style={S({ fontSize: 13 })}>{`${L('Subject', 'Matière')}: ${h.subjectName || ''}`}</Text>
          <Text style={S({ fontSize: 13 })}>{`${L('Class', 'Classe')}: ${h.className || ''}`}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Text style={S({ fontSize: 13 })}>{`${L('Term', 'Trimestre')}: ${h.term || ''}${h.sequence ? `, ${L('Sequence', 'Séquence')} ${h.sequence}` : ''}`}</Text>
          <Text style={S({ fontSize: 13 })}>{`${L('Duration', 'Durée')}: ${durationText(h.minutes, fr)}`}</Text>
        </View>
      </View>
      <Text style={S({ fontSize: 13 })}>{`${L('Instructions', 'Consignes')}: ${h.instructions || ''}`}</Text>
      {paper.questions.map((q, i) => (
        <View key={q.id} style={{ gap: 2 }}>
          <Text style={S()}>
            <Text style={S({ fontWeight: '700' })}>{`${i + 1}. `}</Text>
            {q.text}
            {q.kind === 'structured' && q.marks ? <Text style={S({ fontWeight: '700' })}>{`  [${q.marks}]`}</Text> : null}
          </Text>
          {(q.kind === 'mcq' ? q.options : []).map((o) => (
            <Text key={o} style={S({ paddingLeft: 18 })}>
              {o}
            </Text>
          ))}
          {(q.parts || []).map((pt) => (
            <Text key={pt.label} style={S({ paddingLeft: 18 })}>
              {`(${pt.label}) ${pt.text}${pt.marks ? `  [${pt.marks}]` : ''}`}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export default function TestPaper({ route }) {
  const id = route.params?.id;
  const { user, prefs } = useApp();
  const L = useL();
  const fr = prefs.lang === 'fr';
  const [paper, setPaper] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [typing, setTyping] = useState(false);
  const [header, setHeader] = useState(null);
  const [preview, setPreview] = useState(false);
  const [board, setBoard] = useState(null);
  const [wantGuide, setWantGuide] = useState(false);
  const [toast, showToast] = useToast();
  const pages = useRef(new Map());

  const load = useCallback(async () => {
    const r = await api.get(`${BASE}/${id}`);
    setPaper(r.paper);
    setHeader((h) => h || r.paper.header);
    return r.paper;
  }, [id]);
  useEffect(() => {
    load().catch(setError);
  }, [load]);
  const running = Boolean(paper?.job?.running);
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [running, load]);

  const loadPage = useCallback(async (n) => {
    if (pages.current.has(n)) return pages.current.get(n);
    const r = await api.get(`${BASE}/${id}/pages/${n}`);
    const uri = `data:${r.mime};base64,${r.data}`;
    pages.current.set(n, uri);
    return uri;
  }, [id]);

  const act = async (what, fn) => {
    setBusy(what);
    setError(null);
    try {
      const r = await fn();
      if (r?.paper) {
        setPaper(r.paper);
        if (what === 'header') setHeader(r.paper.header);
      } else await load();
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      setBusy(null);
    }
  };
  const addFiles = (how) =>
    act('files', async () => {
      const picked = how === 'doc' ? await pickStudyDocuments() : await pickStudyPhotos(how);
      for (const f of picked) await api.post(`${BASE}/${id}/files`, { name: f.name, mime: f.mime, base64: f.base64 }, { timeout: 120000 });
      if (picked.length) showToast(L(`${picked.length} added. Press Read the questions.`, `${picked.length} ajouté(s). Appuyez sur Lire les questions.`));
    });

  // the full paper with every solution (for the marking guide)
  const makeGuide = useCallback(async () => {
    const r = await api.get(`${BASE}/${id}?solutions=1`);
    await savePdf(guideHtml(r.paper, L, fr), `${r.paper.title} - ${L('marking guide', 'guide de correction')}`);
  }, [id, L, fr]);
  useEffect(() => {
    if (!wantGuide || !paper || running) return;
    if (paper.counts.questions && paper.counts.solved >= paper.counts.questions) {
      setWantGuide(false);
      makeGuide().catch(setError);
    }
  }, [wantGuide, paper, running, makeGuide]);

  if (!paper) {
    return (
      <Screen header={<StackHeader title={L('Test paper', 'Épreuve')} avatar={false} />}>
        <V c="pt-space-md">
          <ErrorNote error={error} />
        </V>
      </Screen>
    );
  }
  const c = paper.counts;
  const job = paper.job;
  const approved = Boolean(paper.approvedAt);
  const allSolved = c.questions > 0 && c.solved >= c.questions;
  const unread = paper.pages.length + paper.sources.length > 0 && !paper.questions.some((q) => q.source === 'read');
  const h = header || {};
  const setH = (k, v) => setHeader((x) => ({ ...(x || {}), [k]: v }));
  const headerReady = h.school && h.subjectName && h.minutes;
  const headerSaved = JSON.stringify(h) === JSON.stringify(paper.header || {});

  const answerDoubt = (q, i, value) => {
    const d = q.doubts[i];
    const swap = (s) => (typeof s === 'string' && s.includes(d.read) ? s.replace(d.read, value) : s);
    let placed = false;
    const one = (s) => {
      if (placed || typeof s !== 'string' || !s.includes(d.read)) return s;
      placed = true;
      return swap(s);
    };
    const text = one(q.text);
    const options = q.options.map(one);
    const parts = (q.parts || []).map((p) => ({ ...p, text: one(p.text) }));
    const doubts = q.doubts.filter((_, k) => k !== i);
    if (!placed && value !== d.read) showToast(L(`Check question ${q.label} by hand (Correct it).`, `Vérifiez la question ${q.label} à la main (Corriger).`));
    return act('doubt', () => api.patch(`${BASE}/${id}/questions/${q.id}`, { label: q.label, kind: q.kind, text, options, parts, marks: q.marks, key: q.key, doubts }));
  };

  return (
    <V c="flex-1">
      <Screen keyboard header={<StackHeader title={paper.title} subtitle={approved ? L('Approved', 'Approuvée') : `${c.questions} ${L('questions', 'questions')}`} avatar={false} />}>
        <V c="gap-space-md pt-space-md pb-space-xl">
          <ErrorNote error={error} />
          {job?.error && !job.running && (
            <V c="flex-row gap-space-sm p-space-sm rounded-xl bg-surface-container-low">
              <Ic n="info" s={20} c="tertiary" />
              <T c="flex-1 font-body-sm text-body-sm text-on-surface">{job.error}</T>
            </V>
          )}

          <Block n={1} title={L('The questions', 'Les questions')} done={c.questions > 0}>
            {paper.questions.map((q) => (
              <QuestionRow
                key={q.id}
                q={q}
                L={L}
                disabled={running}
                onSave={(b) => act('q', () => api.patch(`${BASE}/${id}/questions/${q.id}`, b))}
                onDelete={() => act('q', () => api.del(`${BASE}/${id}/questions/${q.id}`))}
                onSolution={async () => {
                  try {
                    const r = await api.get(`${BASE}/${id}/questions/${q.id}`);
                    setBoard(r.question);
                  } catch (e) {
                    setError(e);
                  }
                }}
              />
            ))}
            {typing ? (
              <NewQuestion L={L} onCancel={() => setTyping(false)} onAdd={(b) => act('add', () => api.post(`${BASE}/${id}/questions`, b))} />
            ) : (
              <Cta variant={c.questions ? 'soft' : 'dark'} icon={null} lead="keyboard" h="h-11" label={L('Type a question', 'Taper une question')} disabled={running} onPress={() => setTyping(true)} />
            )}
            {paper.pages.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {paper.pages.map((n) => (
                  <PageThumb key={n} n={n} load={loadPage} disabled={running} onRemove={() => act('page', () => api.del(`${BASE}/${id}/pages/${n}`))} />
                ))}
              </ScrollView>
            )}
            {paper.sources.map((s) => (
              <V key={s.id} c="flex-row items-center gap-space-sm">
                <Ic n="description" s={20} c="primary-container" />
                <T c="flex-1 font-body-sm text-body-sm text-on-surface">{s.name}</T>
              </V>
            ))}
            <V c="flex-row flex-wrap gap-space-xs">
              <V c="flex-1 min-w-[110px]">
                <Cta variant="soft" icon={null} lead="photo_camera" h="h-10" label={L('Take photos', 'Photographier')} loading={busy === 'files'} disabled={running} onPress={() => addFiles('camera')} />
              </V>
              <V c="flex-1 min-w-[110px]">
                <Cta variant="soft" icon={null} lead="photo_library" h="h-10" label={L('Choose photos', 'Choisir des photos')} disabled={running || busy === 'files'} onPress={() => addFiles('library')} />
              </V>
              <V c="flex-1 min-w-[110px]">
                <Cta variant="soft" icon={null} lead="upload_file" h="h-10" label={L('PDF or Word', 'PDF ou Word')} disabled={running || busy === 'files'} onPress={() => addFiles('doc')} />
              </V>
            </V>
            {job?.running && job.kind === 'extract' ? (
              <T c="font-body-md text-body-md text-on-surface">{`${L('Reading the questions', 'Lecture des questions')} ${job.done}/${job.total}...`}</T>
            ) : (
              paper.pages.length + paper.sources.length > 0 && (
                <Cta variant={unread ? 'dark' : 'soft'} icon={null} lead="document_scanner" h="h-11" label={unread ? L('Read the questions', 'Lire les questions') : L('Read the pages again', 'Relire les pages')} loading={busy === 'extract'} disabled={running} onPress={() => act('extract', () => api.post(`${BASE}/${id}/extract`, {}))} />
              )
            )}
          </Block>

          {c.doubts > 0 && (
            <V c="rounded-xl p-space-md gap-space-xs border-2 border-tertiary-container bg-surface-container-lowest">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {L(`Klass8 is not sure of ${c.doubts} word${c.doubts > 1 ? 's' : ''}`, `Klass8 n’est pas sûr de ${c.doubts} mot${c.doubts > 1 ? 's' : ''}`)}
              </T>
              {paper.questions.flatMap((q) => (q.doubts || []).map((d, i) => <Doubt key={`${q.id}-${i}-${d.read}`} q={q} d={d} L={L} onAnswer={(v) => answerDoubt(q, i, v)} />))}
            </V>
          )}

          {c.questions > 0 && (
            <Block n={2} title={L('The paper’s details', 'Les informations de l’épreuve')} done={headerReady && headerSaved}>
              <Field label={L('School', 'École')} value={h.school || ''} onChangeText={(t) => setH('school', t)} maxLength={120} />
              <Field label={L('Subject', 'Matière')} value={h.subjectName || ''} onChangeText={(t) => setH('subjectName', t)} maxLength={60} />
              <Field label={L('Class', 'Classe')} value={h.className || ''} onChangeText={(t) => setH('className', t)} maxLength={40} placeholder={L('For example Form 3', 'Par exemple Form 3')} />
              <T c="font-label-md text-label-md text-on-surface-variant">{L('Term', 'Trimestre')}</T>
              <V c="flex-row gap-1.5">{[1, 2, 3].map((n) => <Chip key={n} on={h.term === n} label={String(n)} onPress={() => setH('term', n)} />)}</V>
              <T c="font-label-md text-label-md text-on-surface-variant">{L('Sequence', 'Séquence')}</T>
              <V c="flex-row flex-wrap gap-1.5">{[1, 2, 3, 4, 5, 6].map((n) => <Chip key={n} on={h.sequence === n} label={String(n)} onPress={() => setH('sequence', h.sequence === n ? null : n)} />)}</V>
              <T c="font-label-md text-label-md text-on-surface-variant">{L('Duration', 'Durée')}</T>
              <V c="flex-row flex-wrap gap-1.5">{DURATIONS.map((m) => <Chip key={m} on={h.minutes === m} label={durationText(m, fr)} onPress={() => setH('minutes', m)} />)}</V>
              <Field label={L('Instructions', 'Consignes')} value={h.instructions || ''} onChangeText={(t) => setH('instructions', t)} maxLength={600} />
              {!headerSaved && <Cta variant="dark" icon={null} h="h-11" label={L('Save the details', 'Enregistrer')} loading={busy === 'header'} disabled={!headerReady} onPress={() => act('header', () => api.patch(`${BASE}/${id}`, { header: h }))} />}
            </Block>
          )}

          {c.questions > 0 && (
            <Block n={3} title={approved ? L('Approved', 'Approuvée') : L('Check and approve', 'Vérifier et approuver')} done={approved}>
              <Cta variant="soft" icon={null} lead="visibility" h="h-11" label={L('See the paper', 'Voir l’épreuve')} onPress={() => setPreview(true)} />
              {!approved && (
                <>
                  <Cta variant="dark" icon={null} lead="task_alt" h="h-11" label={L('Approve the paper', 'Approuver l’épreuve')} loading={busy === 'approve'} disabled={running || c.doubts > 0 || c.mcqWithoutKey > 0 || !headerReady || !headerSaved} onPress={() => act('approve', () => api.patch(`${BASE}/${id}`, { approved: true }))} />
                  {c.mcqWithoutKey > 0 && <T c="font-body-sm text-body-sm text-error">{L(`Give the right letter of ${c.mcqWithoutKey} multiple choice question(s) (Correct it).`, `Donnez la bonne lettre de ${c.mcqWithoutKey} QCM (Corriger).`)}</T>}
                  {(!headerReady || !headerSaved) && <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Fill in and save the details first.', 'Remplissez et enregistrez d’abord les informations.')}</T>}
                </>
              )}
            </Block>
          )}

          {approved && (
            <Block n={4} title={L('Your paper', 'Votre épreuve')} done={allSolved}>
              <Cta variant="dark" icon={null} lead="picture_as_pdf" h="h-11" label={L('Download the PDF', 'Télécharger le PDF')} loading={busy === 'pdf'} onPress={() => act('pdf', () => savePdf(testHtml(paper, L, fr), paper.title))} />
              <Cta
                variant="soft"
                icon={null}
                lead="checklist"
                h="h-11"
                label={wantGuide ? `${L('Preparing the marking guide', 'Préparation du guide')} ${job?.done ?? 0}/${job?.total ?? c.questions}...` : L('Marking guide (PDF)', 'Guide de correction (PDF)')}
                disabled={wantGuide}
                loading={busy === 'guide'}
                onPress={() => (allSolved ? act('guide', makeGuide) : (setWantGuide(true), act('solve', () => api.post(`${BASE}/${id}/solve`, {}))))}
              />
              {job?.running && job.kind === 'solve' ? (
                <T c="font-body-md text-body-md text-on-surface">{`${L('Solving', 'Résolution')} ${job.done}/${job.total}...`}</T>
              ) : allSolved ? (
                <T c="font-body-sm text-body-sm text-secondary" style={{ lineHeight: 20 }}>
                  {L('Every question is solved. Tap Check the solution under a question to see it worked on the board.', 'Toutes les questions sont résolues. Touchez Vérifier la solution sous une question pour la voir au tableau.')}
                </T>
              ) : (
                <Cta variant="soft" icon={null} lead="co_present" h="h-11" label={L('Solve all and explain on the board', 'Tout résoudre et expliquer au tableau')} loading={busy === 'solve'} disabled={running} onPress={() => act('solve', () => api.post(`${BASE}/${id}/solve`, {}))} />
              )}
            </Block>
          )}
        </V>
      </Screen>

      <Modal visible={preview} animationType="slide" onRequestClose={() => setPreview(false)}>
        <V c="flex-1 bg-surface">
          <V c="flex-row items-center gap-space-sm px-space-md pt-space-lg pb-space-sm border-b border-surface-container">
            <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>{L('The paper as it will print', 'L’épreuve telle qu’imprimée')}</T>
            <P onPress={() => setPreview(false)} hitSlop={10}>
              <Ic n="close" s={24} c="on-surface" />
            </P>
          </V>
          <ScrollView contentContainerStyle={{ padding: 12 }}>
            <Preview paper={{ ...paper, header: h }} L={L} fr={fr} />
          </ScrollView>
        </V>
      </Modal>
      <Modal visible={Boolean(board)} animationType="slide" onRequestClose={() => setBoard(null)}>
        <V c="flex-1 bg-surface">
          <V c="flex-row items-center gap-space-sm px-space-md pt-space-lg pb-space-sm border-b border-surface-container">
            <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>{`${L('Question', 'Question')} ${board?.label || ''}`}</T>
            <P onPress={() => setBoard(null)} hitSlop={10}>
              <Ic n="close" s={24} c="on-surface" />
            </P>
          </V>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            {board?.solution && <SolutionAnswer id={`test-${board.id}`} body={{ ...board.solution, label: board.label }} L={L} lang={prefs.lang} teacher={user?.role === 'teacher'} />}
          </ScrollView>
        </V>
      </Modal>
      {toast}
    </V>
  );
}
