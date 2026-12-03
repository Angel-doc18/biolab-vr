// Making one GCE past paper ready, in four steps:
//   1. The pages: photographs (they keep the figures) or a PDF/Word file.
//   2. The questions: Klass8 copies every question exactly as printed; check
//      each one against the paper and correct it if needed.
//   3. Solve: every question solved once, step by step (checked by an
//      examiner); open any solution to check it.
//   4. Publish: Klass8 confirms it has the right to publish the paper; a
//      teacher chooses the classes that see it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, ScrollView } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader, useToast } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import * as userApi from '../../api/client';
import { pickStudyDocuments, pickStudyPhotos } from '../../lib/studyFiles';
import { SolutionAnswer } from '../study/messages';
import { pastApi, statusLine } from './PastEdit';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const FIELD = 'px-space-sm py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body-md text-body-md text-on-surface';

function Step({ n, title, done, children }) {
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

// One question: shown as read, and editable.
export function QuestionRow({ q, L, onSave, onDelete, onSolution, disabled }) {
  const [edit, setEdit] = useState(null);
  const start = () => setEdit({ label: q.label, kind: q.kind, text: q.text, parts: (q.parts || []).map((pt) => ({ ...pt, marks: pt.marks == null ? '' : String(pt.marks) })), options: q.options.length ? [...q.options] : ['A. ', 'B. ', 'C. ', 'D. '], key: q.key, marks: q.marks == null ? '' : String(q.marks) });
  if (!edit) {
    return (
      <V c="gap-1 py-space-xs border-b border-surface-container">
        <V c="flex-row items-start gap-space-sm">
          <T c="font-label-lg text-label-lg text-primary-container" style={{ fontWeight: '800', minWidth: 34 }}>
            {q.label}
          </T>
          <V c="flex-1 gap-0.5">
            {!!q.text && <T c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>{q.text}</T>}
            {(q.parts || []).map((pt, i) => (
              <T key={i} c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>{`(${pt.label}) ${pt.text}${pt.marks ? ` [${pt.marks}]` : ''}`}</T>
            ))}
            {q.kind === 'mcq' && q.options.map((o, i) => <T key={i} c="font-body-sm text-body-sm text-on-surface-variant">{o}</T>)}
            <T c="font-label-sm text-label-sm text-on-surface-variant">
              {[q.kind === 'mcq' ? `${L('Answer', 'Réponse')}: ${q.key || L('not set', 'non définie')}` : null, q.marks ? `${q.marks} ${q.marks === 1 ? L('mark', 'point') : L('marks', 'points')}` : null, q.page ? `${L('page', 'page')} ${q.page}` : null, q.figure ? L('figure', 'figure') : null, q.solved ? L('solved', 'résolue') : L('not solved', 'non résolue')].filter(Boolean).join(', ')}
            </T>
            {q.solved && !!q.answer && <T c="font-body-sm text-body-sm text-secondary" numberOfLines={2}>{`${L('Solution', 'Solution')}: ${q.answer}`}</T>}
          </V>
        </V>
        <V c="flex-row gap-space-sm pl-[42px]">
          <P onPress={start} disabled={disabled} hitSlop={6}>
            <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{L('Correct it', 'Corriger')}</T>
          </P>
          {q.solved && (
            <P onPress={onSolution} hitSlop={6}>
              <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{L('Check the solution', 'Vérifier la solution')}</T>
            </P>
          )}
        </V>
      </V>
    );
  }
  const set = (k, v) => setEdit((e) => ({ ...e, [k]: v }));
  return (
    <V c="gap-space-xs py-space-sm border-b border-surface-container">
      <V c="flex-row gap-space-xs items-center">
        <Input c={`${FIELD} w-20`} value={edit.label} onChangeText={(t) => set('label', t.slice(0, 20))} placeholder="1" />
        {['mcq', 'structured'].map((k) => (
          <P key={k} c={`px-3 h-9 rounded-lg items-center justify-center border ${edit.kind === k ? 'bg-primary-container border-primary-container' : 'border-outline-variant'}`} onPress={() => set('kind', k)}>
            <T c="font-label-md text-label-md" style={{ color: edit.kind === k ? '#ffffff' : undefined }}>
              {k === 'mcq' ? L('Multiple choice', 'QCM') : L('Structured', 'Structurée')}
            </T>
          </P>
        ))}
      </V>
      <Input c={`${FIELD} min-h-[80px]`} value={edit.text} onChangeText={(t) => set('text', t)} multiline textAlignVertical="top" placeholder={L('The question (or its stem) exactly as printed', 'La question (ou son énoncé) telle qu’imprimée')} />
      {edit.kind === 'structured' &&
        edit.parts.map((pt, i) => (
          <V key={i} c="flex-row gap-space-xs items-start">
            <Input c={`${FIELD} w-14`} value={pt.label} onChangeText={(t) => set('parts', edit.parts.map((x, j) => (j === i ? { ...x, label: t.slice(0, 20) } : x)))} />
            <Input c={`${FIELD} flex-1 min-h-[44px]`} value={pt.text} onChangeText={(t) => set('parts', edit.parts.map((x, j) => (j === i ? { ...x, text: t } : x)))} multiline />
            <Input c={`${FIELD} w-14`} value={pt.marks} onChangeText={(t) => set('parts', edit.parts.map((x, j) => (j === i ? { ...x, marks: t.replace(/\D/g, '').slice(0, 2) } : x)))} keyboardType="number-pad" placeholder="m" />
            <P c="h-10 justify-center" onPress={() => set('parts', edit.parts.filter((_, j) => j !== i))} hitSlop={6}>
              <Ic n="close" s={20} c="outline" />
            </P>
          </V>
        ))}
      {edit.kind === 'structured' && (
        <P c="self-start" onPress={() => set('parts', [...edit.parts, { label: String.fromCharCode(97 + edit.parts.length), text: '', marks: '' }])} hitSlop={6}>
          <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{L('Add a part', 'Ajouter une partie')}</T>
        </P>
      )}
      {edit.kind === 'mcq' && (
        <>
          {edit.options.map((o, i) => (
            <Input key={i} c={FIELD} value={o} onChangeText={(t) => set('options', edit.options.map((x, j) => (j === i ? t : x)))} />
          ))}
          <V c="flex-row items-center gap-1.5">
            <T c="font-label-md text-label-md text-on-surface-variant">{L('Correct answer', 'Bonne réponse')}</T>
            {LETTERS.slice(0, edit.options.length).map((l) => (
              <P key={l} c={`w-9 h-9 rounded-full items-center justify-center border ${edit.key === l ? 'bg-secondary border-secondary' : 'border-outline-variant'}`} onPress={() => set('key', l)}>
                <T c="font-label-lg text-label-lg" style={{ fontWeight: '800', color: edit.key === l ? '#ffffff' : undefined }}>
                  {l}
                </T>
              </P>
            ))}
          </V>
        </>
      )}
      <V c="flex-row items-center gap-space-xs">
        <T c="font-label-md text-label-md text-on-surface-variant">{L('Marks', 'Points')}</T>
        <Input c={`${FIELD} w-20`} value={edit.marks} onChangeText={(t) => set('marks', t.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" />
      </V>
      <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Changing the words of the question means it is solved again.', 'Changer le texte de la question la fait résoudre à nouveau.')}</T>
      <V c="flex-row gap-space-xs">
        <V c="flex-1">
          <Cta
            variant="dark"
            icon={null}
            h="h-10"
            label={L('Save', 'Enregistrer')}
            onPress={async () => {
              const ok = await onSave({ label: edit.label, kind: edit.kind, text: edit.text, parts: edit.parts.map((pt) => ({ label: pt.label, text: pt.text, marks: pt.marks === '' ? null : Number(pt.marks) })), options: edit.options.filter((o) => o.replace(/^\s*[A-E][.)]\s*/, '').trim()), key: edit.key, marks: edit.marks === '' ? null : Number(edit.marks) });
              if (ok) setEdit(null);
            }}
          />
        </V>
        <V c="flex-1">
          <Cta variant="soft" icon={null} h="h-10" label={L('Cancel', 'Annuler')} onPress={() => setEdit(null)} />
        </V>
        <P c="h-10 px-space-sm justify-center" onPress={onDelete} hitSlop={6}>
          <Ic n="delete" s={22} c="error" />
        </P>
      </V>
    </V>
  );
}

export function PageThumb({ load, n, onRemove, disabled }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let live = true;
    load(n).then((uri) => live && setSrc(uri), () => {});
    return () => {
      live = false;
    };
  }, [load, n]);
  return (
    <V c="w-[88px] gap-1">
      <V c="w-[88px] h-[120px] rounded-lg overflow-hidden bg-surface-container border border-outline-variant items-center justify-center">
        {src ? <Image source={{ uri: src }} style={{ width: 88, height: 120 }} resizeMode="cover" /> : <Ic n="image" s={24} c="outline" />}
      </V>
      <V c="flex-row items-center justify-between">
        <T c="font-label-sm text-label-sm text-on-surface-variant">{`p. ${n}`}</T>
        {!disabled && (
          <P onPress={onRemove} hitSlop={8}>
            <Ic n="close" s={16} c="outline" />
          </P>
        )}
      </V>
    </V>
  );
}

export default function PastEditor({ navigation, route }) {
  const admin = Boolean(route.params?.admin);
  const id = route.params?.id;
  const { api, base } = pastApi(admin);
  const { prefs, user } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const [paper, setPaper] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [rights, setRights] = useState(false);
  const [classes, setClasses] = useState(null);
  const [chosen, setChosen] = useState([]);
  const [solutionOf, setSolutionOf] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [toast, showToast] = useToast();
  const pages = useRef(new Map());

  const load = useCallback(async () => {
    const r = await api.get(`${base}/${id}`);
    setPaper(r.paper);
    return r.paper;
  }, [api, base, id]);
  useEffect(() => {
    load().then((p) => setChosen(p.classIds || []), setError);
    if (!admin) userApi.get('/v1/classes').then((r) => setClasses(r.items || []), () => setClasses([]));
  }, [load, admin]);
  // while Klass8 reads or solves, the progress is shown
  const running = Boolean(paper?.job?.running);
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [running, load]);

  const loadPage = useCallback(
    async (n) => {
      if (pages.current.has(n)) return pages.current.get(n);
      const r = await api.get(`${base}/${id}/pages/${n}`);
      const uri = `data:${r.mime};base64,${r.data}`;
      pages.current.set(n, uri);
      return uri;
    },
    [api, base, id]
  );

  const act = async (what, fn) => {
    setBusy(what);
    setError(null);
    try {
      const r = await fn();
      if (r?.paper) setPaper(r.paper);
      else await load();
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
      for (const f of picked) await api.post(`${base}/${id}/files`, { name: f.name, mime: f.mime, base64: f.base64 }, { timeout: 120000 });
      if (picked.length) showToast(L(`${picked.length} added`, `${picked.length} ajouté(s)`));
    });

  if (!paper) {
    return (
      <Screen header={<StackHeader title={L('Past paper', 'Épreuve')} avatar={false} />}>
        <V c="pt-space-md">
          <ErrorNote error={error} />
        </V>
      </Screen>
    );
  }
  const c = paper.counts;
  const published = paper.status === 'published';
  const job = paper.job;
  const allSolved = c.questions > 0 && c.solved >= c.questions;
  return (
    <V c="flex-1">
      <Screen keyboard header={<StackHeader title={paper.title} subtitle={statusLine({ ...paper, questions: c.questions, solved: c.solved }, L)} avatar={false} />}>
        <V c="gap-space-md pt-space-md pb-space-xl">
          <ErrorNote error={error} />
          {job?.error && !job.running && (
            <V c="flex-row gap-space-sm p-space-sm rounded-xl bg-surface-container-low">
              <Ic n="info" s={20} c="tertiary" />
              <T c="flex-1 font-body-sm text-body-sm text-on-surface">{job.error}</T>
            </V>
          )}

          <Step n={1} title={L('The pages of the paper', 'Les pages de l’épreuve')} done={paper.pages.length > 0 || paper.sources.length > 0}>
            <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
              {L('Photograph each page flat, in good light, in order (they keep the figures). Or send the PDF or Word file of the paper.', 'Photographiez chaque page à plat, bien éclairée, dans l’ordre (les figures sont gardées). Ou envoyez le PDF ou le fichier Word de l’épreuve.')}
            </T>
            {paper.pages.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {paper.pages.map((n) => (
                  <PageThumb key={n} n={n} load={loadPage} disabled={running || published} onRemove={() => act('page', () => api.del(`${base}/${id}/pages/${n}`))} />
                ))}
              </ScrollView>
            )}
            {paper.sources.map((s) => (
              <V key={s.id} c="flex-row items-center gap-space-sm">
                <Ic n="description" s={20} c="primary-container" />
                <T c="flex-1 font-body-sm text-body-sm text-on-surface">{s.name}</T>
                {!running && !published && (
                  <P onPress={() => act('source', () => api.del(`${base}/${id}/sources/${s.id}`))} hitSlop={8}>
                    <Ic n="close" s={18} c="outline" />
                  </P>
                )}
              </V>
            ))}
            {!published && (
              <V c="flex-row flex-wrap gap-space-xs">
                <V c="flex-1 min-w-[120px]">
                  <Cta variant="soft" icon={null} lead="photo_camera" h="h-10" label={L('Take a photo', 'Prendre une photo')} loading={busy === 'files'} disabled={running} onPress={() => addFiles('camera')} />
                </V>
                <V c="flex-1 min-w-[120px]">
                  <Cta variant="soft" icon={null} lead="photo_library" h="h-10" label={L('Choose photos', 'Choisir des photos')} disabled={running || busy === 'files'} onPress={() => addFiles('library')} />
                </V>
                <V c="flex-1 min-w-[120px]">
                  <Cta variant="soft" icon={null} lead="upload_file" h="h-10" label={L('PDF or Word', 'PDF ou Word')} disabled={running || busy === 'files'} onPress={() => addFiles('doc')} />
                </V>
              </V>
            )}
          </Step>

          <Step n={2} title={L('The questions, exactly as printed', 'Les questions, telles qu’imprimées')} done={c.questions > 0}>
            {job?.running && job.kind === 'extract' ? (
              <T c="font-body-md text-body-md text-on-surface">{`${L('Reading the pages', 'Lecture des pages')} ${job.done}/${job.total}...`}</T>
            ) : (
              !published && (
                <Cta
                  variant={c.questions ? 'soft' : 'dark'}
                  icon={null}
                  lead="document_scanner"
                  h="h-11"
                  label={c.questions ? L('Read the pages again', 'Relire les pages') : L('Find the questions', 'Trouver les questions')}
                  loading={busy === 'extract'}
                  disabled={running || (!paper.pages.length && !paper.sources.length)}
                  onPress={() => act('extract', () => api.post(`${base}/${id}/extract`, {}))}
                />
              )
            )}
            {c.questions > 0 && (
              <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                {L('Check each question against the paper. Correct any word, number or option that is not exactly as printed, and set the answer letter where it is missing.', 'Vérifiez chaque question avec l’épreuve. Corrigez tout mot, nombre ou option qui n’est pas exactement comme imprimé, et donnez la lettre de la réponse si elle manque.')}
              </T>
            )}
            {paper.questions.map((q) => (
              <QuestionRow
                key={q.id}
                q={q}
                L={L}
                disabled={running || published}
                onSave={(b) => act('q', () => api.patch(`${base}/${id}/questions/${q.id}`, b))}
                onDelete={() => act('q', () => api.del(`${base}/${id}/questions/${q.id}`))}
                onSolution={async () => {
                  try {
                    const r = await api.get(`${base}/${id}/questions/${q.id}`);
                    setSolutionOf(r.question);
                  } catch (e) {
                    setError(e);
                  }
                }}
              />
            ))}
            {!published && c.questions > 0 && (
              <P c="self-start py-1" onPress={() => act('q', () => api.post(`${base}/${id}/questions`, { kind: paper.paper === 1 ? 'mcq' : 'structured', text: '...', options: paper.paper === 1 ? ['A. ...', 'B. ...', 'C. ...', 'D. ...'] : [] }))} hitSlop={6}>
                <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{L('Add a missing question', 'Ajouter une question manquante')}</T>
              </P>
            )}
          </Step>

          <Step n={3} title={L('Solve every question', 'Résoudre chaque question')} done={allSolved}>
            <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
              {L('Each question is solved once, step by step, and checked by a second examiner pass. Students then get the solutions offline, with no AI request.', 'Chaque question est résolue une fois, pas à pas, et vérifiée par un second correcteur. Les élèves reçoivent ensuite les solutions hors ligne, sans requête IA.')}
            </T>
            {job?.running && job.kind === 'solve' ? (
              <T c="font-body-md text-body-md text-on-surface">{`${L('Solving', 'Résolution')} ${job.done}/${job.total}...`}</T>
            ) : (
              !published &&
              c.questions > 0 &&
              !allSolved && <Cta variant="dark" icon={null} lead="auto_awesome" h="h-11" label={`${L('Solve all', 'Tout résoudre')} (${c.questions - c.solved})`} loading={busy === 'solve'} disabled={running} onPress={() => act('solve', () => api.post(`${base}/${id}/solve`, {}))} />
            )}
            {allSolved && <T c="font-body-sm text-body-sm text-secondary">{L('Every question is solved. Open a few solutions to check them.', 'Toutes les questions sont résolues. Ouvrez quelques solutions pour les vérifier.')}</T>}
          </Step>

          <Step n={4} title={published ? L('Published', 'Publiée') : L('Publish', 'Publier')} done={published}>
            {published ? (
              <>
                <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                  {admin ? L('Everyone can open it in GCE past papers.', 'Tout le monde peut l’ouvrir dans les épreuves du GCE.') : L('The students of the classes you chose can open it.', 'Les élèves des classes choisies peuvent l’ouvrir.')}
                </T>
                <Cta variant="soft" icon={null} lead="unpublished" h="h-10" label={L('Unpublish to change it', 'Dépublier pour la modifier')} loading={busy === 'status'} onPress={() => act('status', () => api.patch(`${base}/${id}`, { status: 'draft' }))} />
              </>
            ) : (
              <>
                {admin ? (
                  <P c="flex-row items-start gap-space-sm" onPress={() => setRights((r) => !r)} accessibilityRole="checkbox" accessibilityState={{ checked: rights }}>
                    <Ic n={rights ? 'check_box' : 'check_box_outline_blank'} s={24} c="primary-container" />
                    <T c="flex-1 font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>
                      {L('Klass8 has permission to publish this paper to everyone (from the Cameroon GCE Board or its author), or wrote it.', 'Klass8 a la permission de publier cette épreuve pour tous (de l’Office du GCE du Cameroun ou de son auteur), ou l’a écrite.')}
                    </T>
                  </P>
                ) : (
                  <V c="gap-space-xs">
                    <T c="font-body-sm text-body-sm text-on-surface-variant">{L('The classes that will see it:', 'Les classes qui la verront :')}</T>
                    <V c="flex-row flex-wrap gap-1.5">
                      {(classes || []).map((cl) => {
                        const on = chosen.includes(cl.id);
                        return (
                          <P key={cl.id} c={`px-3 py-1.5 rounded-full border ${on ? 'bg-primary-container border-primary-container' : 'border-outline-variant'}`} onPress={() => setChosen((x) => (on ? x.filter((y) => y !== cl.id) : [...x, cl.id]))}>
                            <T c="font-label-md text-label-md" style={{ color: on ? '#ffffff' : undefined }}>
                              {cl.name}
                            </T>
                          </P>
                        );
                      })}
                      {classes && !classes.length && <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Create a class first (Classes tab).', 'Créez d’abord une classe (onglet Classes).')}</T>}
                    </V>
                  </V>
                )}
                <Cta
                  variant="dark"
                  icon={null}
                  lead="public"
                  h="h-11"
                  label={L('Publish', 'Publier')}
                  loading={busy === 'status'}
                  disabled={running || !allSolved || c.mcqWithoutKey > 0 || (admin ? !rights : !chosen.length)}
                  onPress={async () => {
                    if (await act('status', () => api.patch(`${base}/${id}`, admin ? { status: 'published', rightsConfirmed: true } : { status: 'published', classIds: chosen }))) showToast(L('Published', 'Publiée'));
                  }}
                />
                {c.mcqWithoutKey > 0 && <T c="font-body-sm text-body-sm text-error">{L(`Set the answer letter of ${c.mcqWithoutKey} multiple-choice question(s) (Correct it).`, `Donnez la lettre de la réponse de ${c.mcqWithoutKey} QCM (Corriger).`)}</T>}
              </>
            )}
          </Step>

          {!confirmDelete ? (
            <P c="self-center py-space-xs" onPress={() => setConfirmDelete(true)} disabled={running}>
              <T c="font-label-md text-label-md text-error">{L('Delete this paper', 'Supprimer cette épreuve')}</T>
            </P>
          ) : (
            <V c="flex-row gap-space-xs">
              <V c="flex-1">
                <Cta variant="dark" icon={null} h="h-10" label={L('Delete it for good', 'La supprimer définitivement')} onPress={async () => (await act('delete', () => api.del(`${base}/${id}`).then(() => ({ paper }))), navigation.goBack())} />
              </V>
              <V c="flex-1">
                <Cta variant="soft" icon={null} h="h-10" label={L('Keep it', 'La garder')} onPress={() => setConfirmDelete(false)} />
              </V>
            </V>
          )}
        </V>
      </Screen>
      <Modal visible={Boolean(solutionOf)} animationType="slide" onRequestClose={() => setSolutionOf(null)}>
        <V c="flex-1 bg-surface">
          <V c="flex-row items-center gap-space-sm px-space-md pt-space-lg pb-space-sm border-b border-surface-container">
            <T c="flex-1 font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>{`${L('Question', 'Question')} ${solutionOf?.label || ''}`}</T>
            <P onPress={() => setSolutionOf(null)} hitSlop={10}>
              <Ic n="close" s={24} c="on-surface" />
            </P>
          </V>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            {solutionOf?.solution && <SolutionAnswer id={`check-${solutionOf.id}`} body={{ ...solutionOf.solution, label: solutionOf.label }} L={L} lang={lang} teacher={user?.role === 'teacher' || admin} live={false} />}
          </ScrollView>
        </V>
      </Modal>
      {toast}
    </V>
  );
}
