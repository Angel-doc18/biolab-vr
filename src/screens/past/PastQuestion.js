// One question of a GCE past paper, as it was printed (with its page photo
// when it uses a figure). Three ways to work with it:
//   Show the answer: the full solution, written out.
//   Solve it on the board: the stored solution played step by step, spoken;
//     nothing is asked of the AI.
//   Answer it: multiple choice marked at once on the phone; a written answer
//     (typed or photographed) marked against the marking guide (one request),
//     or, with no internet, the marking guide to mark it yourself.
import { useNoCapture } from '../../lib/noCapture';
import { useEffect, useMemo, useState } from 'react';
import { askUpgrade, isLocked } from '../../lib/access';
import { Image, Modal, Pressable, useWindowDimensions } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useApp } from '../../state/store';
import { useL } from '../../i18n';
import { post } from '../../api/client';
import { openPaper, optionLetter, optionText, pageImage, questionText } from '../../lib/pastPapers';
import { SolutionAnswer, solutionParts } from '../study/messages';
import { explain, stopTalking } from '../../lib/talk';
import { unlockAudio } from '../../lib/voice';
import { pickAnswerPhoto } from '../../lib/photo';
import { Diagram } from '../../diagrams';

const BODY = 'font-body-md text-body-md text-on-surface';

function Printed({ q, L }) {
  return (
    <V c="gap-space-xs">
      {!!q.text && (
        <T c={BODY} style={{ lineHeight: 23 }}>
          {q.text}
        </T>
      )}
      {(q.parts || []).map((pt, i) => (
        <V key={i} c="flex-row gap-space-xs">
          <T c={BODY} style={{ fontWeight: '700', minWidth: 30 }}>{`(${pt.label})`}</T>
          <T c={`${BODY} flex-1`} style={{ lineHeight: 23 }}>
            {pt.text}
            {pt.marks ? <T c="font-label-md text-label-md text-on-surface-variant">{`  [${pt.marks} ${L(pt.marks === 1 ? 'mark' : 'marks', pt.marks === 1 ? 'point' : 'points')}]`}</T> : null}
          </T>
        </V>
      ))}
    </V>
  );
}

function Figure({ source, L }) {
  const [big, setBig] = useState(false);
  const [ratio, setRatio] = useState(1.3);
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    Image.getSize(source.uri, (w, h) => h && setRatio(w / h), () => {});
  }, [source.uri]);
  return (
    <>
      <P c="rounded-xl overflow-hidden border border-surface-container bg-surface-container-lowest" onPress={() => setBig(true)} accessibilityRole="imagebutton" accessibilityLabel={L('The page with the figure. Tap to enlarge.', 'La page avec la figure. Touchez pour agrandir.')}>
        <Image source={source} style={{ width: '100%', aspectRatio: ratio, maxWidth: '100%' }} resizeMode="contain" />
        <V c="flex-row items-center gap-1 px-space-sm py-1 bg-surface-container-low">
          <Ic n="zoom_in" s={16} c="primary-container" />
          <T c="font-label-sm text-label-sm text-on-surface-variant">{L('The page as printed. Tap to enlarge.', 'La page telle qu’imprimée. Touchez pour agrandir.')}</T>
        </V>
      </P>
      <Modal visible={big} transparent animationType="fade" onRequestClose={() => setBig(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' }} onPress={() => setBig(false)}>
          <Image source={source} style={{ width, height: height * 0.9 }} resizeMode="contain" />
        </Pressable>
      </Modal>
    </>
  );
}

// The marking guide for /v1/ai/mark (whole marks, at most 12 points).
const schemeOf = (q) =>
  (q.solution?.markingGuide || [])
    .filter((p) => p.point && p.point.length >= 3)
    .slice(0, 12)
    .map((p) => ({ point: p.point.slice(0, 400), marks: Math.max(1, Math.min(10, Math.round(p.marks || 1))) }));

function Marked({ r, L }) {
  return (
    <V c="gap-space-xs p-space-md rounded-xl bg-surface-container-low">
      <T c="font-headline-sm text-headline-sm text-primary-container" style={{ fontWeight: '800' }}>
        {`${r.awarded} / ${r.maxMarks}`}
      </T>
      {!!r.feedback && (
        <T c={BODY} style={{ lineHeight: 22 }}>
          {r.feedback}
        </T>
      )}
      {(r.criteria || []).map((c, i) => (
        <V key={i} c="flex-row gap-space-xs">
          <Ic n={c.awarded >= c.max ? 'check_circle' : c.awarded > 0 ? 'adjust' : 'cancel'} s={18} c={c.awarded >= c.max ? 'secondary' : c.awarded > 0 ? 'tertiary' : 'error'} />
          <T c="flex-1 font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>{`${c.point} (${c.awarded}/${c.max})${c.comment ? `: ${c.comment}` : ''}`}</T>
        </V>
      ))}
      {!!r.modelAnswer && (
        <V c="gap-0.5 pt-space-xs">
          <T c="font-label-sm text-label-sm text-on-surface-variant">{L('A full-marks answer', 'Une réponse qui a tous les points')}</T>
          <T c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>
            {r.modelAnswer}
          </T>
        </V>
      )}
    </V>
  );
}

function Guide({ q, L }) {
  const guide = q.solution?.markingGuide || [];
  if (!guide.length) return null;
  return (
    <V c="gap-1 p-space-md rounded-xl bg-surface-container-low">
      <T c="font-label-sm text-label-sm text-on-surface-variant">{L('Marking guide', 'Barème')}</T>
      {guide.map((p, i) => (
        <V key={i} c="flex-row gap-space-xs">
          <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700', minWidth: 26 }}>{`${p.marks}`}</T>
          <T c="flex-1 font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>
            {p.point}
          </T>
        </V>
      ))}
    </V>
  );
}

export default function PastQuestion({ navigation, route }) {
  useNoCapture();
  const { prefs, user } = useApp();
  const L = useL();
  const lang = prefs.lang;
  const { id, version } = route.params || {};
  const [pack, setPack] = useState(null);
  const [index, setIndex] = useState(route.params?.index || 0);
  const [error, setError] = useState(null);
  const [view, setView] = useState('answer'); // 'answer' | 'board' | 'solution'
  const [chosen, setChosen] = useState(null);
  const [text, setText] = useState('');
  const [marking, setMarking] = useState(false);
  const [marked, setMarked] = useState(null);
  const [selfMark, setSelfMark] = useState(false);
  // "Next question on the board": the next question opens straight on the board
  const [autoBoard, setAutoBoard] = useState(false);

  useEffect(() => {
    openPaper(id, version).then((p) => {
      setPack(p);
      // "Solve the whole paper on the board": the first question opens playing
      if (route.params?.mode === 'board') setAutoBoard(true);
    }, setError);
  }, [id, version]); // eslint-disable-line react-hooks/exhaustive-deps
  // a new question: everything starts again (and the voice stops)
  useEffect(() => {
    stopTalking();
    setChosen(null);
    setText('');
    setMarked(null);
    setSelfMark(false);
    setError(null);
    setView((v) => (v === 'board' ? 'answer' : v));
  }, [index]);
  useEffect(() => () => stopTalking(), []);

  const q = pack?.questions?.[index];
  const boardId = q ? `past-${q.id}` : 'past';
  const solution = useMemo(() => (q?.solution ? { ...q.solution, label: q.label, question: questionText(q) } : null), [q]);
  const figure = q?.page && pack ? pageImage(pack, q.page) : null;

  const playBoard = () => {
    if (!solution) return;
    unlockAudio();
    setView('board');
    setTimeout(() => explain(boardId, solutionParts(solution, lang), { lang, from: 0 }), 50);
  };
  useEffect(() => {
    if (!autoBoard || !q) return;
    setAutoBoard(false);
    if (solution) playBoard();
  }, [autoBoard, q?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const markWritten = async (photo) => {
    setMarking(true);
    setError(null);
    try {
      const scheme = schemeOf(q);
      if (!scheme.length) {
        setSelfMark(true);
        return;
      }
      const max = Math.max(1, Math.min(40, q.marks || scheme.reduce((a, p) => a + p.marks, 0)));
      const r = await post(
        '/v1/ai/mark',
        {
          question: questionText(q).slice(0, 2000),
          maxMarks: max,
          markScheme: scheme,
          subject: pack.subject,
          ...(photo ? { image: { mediaType: photo.mediaType, data: photo.base64 } } : { answerText: text.trim() }),
        },
        { timeout: 120000 }
      );
      setMarked(r.result);
    } catch (e) {
      // no internet, no marking left today, or marking unavailable: mark it
      // yourself with the guide (kept on the phone)
      setSelfMark(true);
      setError(e);
    } finally {
      setMarking(false);
    }
  };

  const total = pack?.questions?.length || 0;
  return (
    <Screen keyboard header={<StackHeader title={pack ? `${pack.year}, ${L('Paper', 'Épreuve')} ${pack.paper}` : L('Question', 'Question')} subtitle={pack?.title} avatar={false} />}>
      <V c="gap-space-md pt-space-md pb-space-xl">
        <ErrorNote error={error && !selfMark ? error : null} />
        {q && (
          <>
            {/* where we are in the paper */}
            <V c="gap-space-xs">
              <V c="flex-row items-center gap-space-sm">
                <P c="w-10 h-10 rounded-full items-center justify-center bg-surface-container-low" onPress={() => setIndex((i) => Math.max(0, i - 1))} disabled={index <= 0} accessibilityRole="button" accessibilityLabel={L('Previous question', 'Question précédente')}>
                  <Ic n="chevron_left" s={24} c={index <= 0 ? 'outline' : 'primary-container'} />
                </P>
                <V c="flex-1 items-center">
                  <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>{`${L('Question', 'Question')} ${q.label}`}</T>
                  <T c="font-label-sm text-label-sm text-on-surface-variant">{`${index + 1} ${L('of', 'sur')} ${total}`}</T>
                </V>
                <P c="w-10 h-10 rounded-full items-center justify-center bg-surface-container-low" onPress={() => setIndex((i) => Math.min(total - 1, i + 1))} disabled={index >= total - 1} accessibilityRole="button" accessibilityLabel={L('Next question', 'Question suivante')}>
                  <Ic n="chevron_right" s={24} c={index >= total - 1 ? 'outline' : 'primary-container'} />
                </P>
              </V>
              <V c="h-1 rounded-full bg-surface-container overflow-hidden">
                <V c="h-1 bg-primary-container" style={{ width: `${Math.round(((index + 1) / Math.max(1, total)) * 100)}%` }} />
              </V>
            </V>

            {/* the question, as printed */}
            <V c="bg-surface-container-lowest rounded-2xl p-space-md gap-space-sm border border-surface-container shadow-sm">
              <V c="flex-row items-center justify-between">
                <T c="font-label-sm text-label-sm text-on-surface-variant">{q.kind === 'mcq' ? L('Multiple choice', 'QCM') : (q.parts || []).length ? `${q.parts.length} ${L('parts', 'parties')}` : L('Structured question', 'Question structurée')}</T>
                {!!q.marks && (
                  <V c="px-2 py-0.5 rounded-full bg-surface-container-low">
                    <T c="font-label-sm text-label-sm text-primary-container" style={{ fontWeight: '700' }}>{`${q.marks} ${L(q.marks === 1 ? 'mark' : 'marks', q.marks === 1 ? 'point' : 'points')}`}</T>
                  </V>
                )}
              </V>
              <Printed q={q} L={L} />
              {q.kind === 'mcq' && (
                <V c="gap-space-xs">
                  {q.options.map((o, i) => {
                    const letter = optionLetter(o, i);
                    const done = Boolean(chosen);
                    const right = done && letter === q.key;
                    const wrong = done && letter === chosen && chosen !== q.key;
                    return (
                      <P
                        key={i}
                        c={`flex-row items-center gap-space-sm p-space-sm rounded-xl border ${right ? 'border-secondary bg-secondary-container/30' : wrong ? 'border-error bg-error-container/30' : 'border-outline-variant bg-surface-container-lowest'}`}
                        onPress={() => {
                          if (isLocked()) return askUpgrade('quiz');
                          if (chosen) return;
                          setView('answer');
                          setChosen(letter);
                        }}
                        disabled={Boolean(chosen)}
                        accessibilityRole="button"
                        accessibilityLabel={`${letter}. ${optionText(o)}`}
                      >
                        <V c={`w-8 h-8 rounded-full items-center justify-center ${right ? 'bg-secondary' : wrong ? 'bg-error' : 'bg-surface-container'}`}>
                          <T c="font-label-lg text-label-lg" style={{ fontWeight: '800', color: right || wrong ? '#ffffff' : undefined }}>
                            {letter}
                          </T>
                        </V>
                        <T c={`${BODY} flex-1`}>{optionText(o)}</T>
                        {right && <Ic n="check_circle" s={20} c="secondary" />}
                        {wrong && <Ic n="cancel" s={20} c="error" />}
                      </P>
                    );
                  })}
                  {chosen && (
                    <T c="font-label-lg text-label-lg" style={{ fontWeight: '800', color: chosen === q.key ? '#0b7a56' : '#b3261e' }}>
                      {chosen === q.key ? L('Correct.', 'Juste.') : `${L('Not quite. The answer is', 'Pas tout à fait. La réponse est')} ${q.key}.`}
                    </T>
                  )}
                </V>
              )}
            </V>

            {!!q.diagram && (
              <V c="rounded-2xl p-space-sm bg-surface-container-lowest border border-surface-container">
                <Diagram id={q.diagram} />
              </V>
            )}
            {figure && <Figure source={figure} L={L} />}
            {q.page && !figure && !pack.document && <T c="font-body-sm text-body-sm text-on-surface-variant">{L('This question uses a figure on the printed page (not kept on the web).', 'Cette question utilise une figure de la page imprimée (non gardée sur le web).')}</T>}
            {pack.document && q.figure && (
              <P c="self-start flex-row items-center gap-1.5 py-1" onPress={() => navigation.navigate('PastRead', { id: pack.id, version: pack.version, doc: true })} accessibilityRole="button">
                <Ic n="image" s={18} c="primary-container" />
                <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{`${L('See the figure on page', 'Voir la figure page')} ${q.page}`}</T>
              </P>
            )}

            {/* the three ways to work on it */}
            <V c="flex-row p-1 rounded-xl bg-surface-container-low">
              {[
                ['answer', 'edit_note', L('Answer', 'Répondre'), () => (stopTalking(), setView('answer'))],
                ['board', 'co_present', L('Board', 'Tableau'), () => (isLocked() ? askUpgrade('solution') : playBoard())],
                ['solution', 'menu_book', L('Solution', 'Solution'), () => (isLocked() ? askUpgrade('solution') : (stopTalking(), setView('solution')))],
              ].map(([k, icon, label, go]) => (
                <P key={k} c={`flex-1 h-11 rounded-lg flex-row items-center justify-center gap-1.5 ${view === k ? 'bg-surface-container-lowest shadow-sm' : ''}`} onPress={go} disabled={k !== 'answer' && !solution} accessibilityRole="tab" accessibilityState={{ selected: view === k }}>
                  <Ic n={icon} s={18} c={view === k ? 'primary-container' : 'on-surface-variant'} />
                  <T c="font-label-md text-label-md" style={{ fontWeight: view === k ? '800' : '600', color: view === k ? '#02287b' : undefined }}>
                    {label}
                  </T>
                </P>
              ))}
            </V>
            {view === 'answer' && q.kind === 'mcq' && !chosen && <T c="font-body-sm text-body-sm text-on-surface-variant text-center">{L('Tap your answer above: it is marked at once.', 'Touchez votre réponse ci-dessus : elle est corrigée tout de suite.')}</T>}

            {(view === 'board' || view === 'solution') && solution && (
              <V c="bg-surface-container-lowest rounded-xl p-space-md border border-surface-container">
                <SolutionAnswer id={boardId} body={solution} L={L} lang={lang} teacher={user?.role === 'teacher'} live={view === 'board'} />
              </V>
            )}
            {view === 'board' && solution && index < total - 1 && (
              <Cta
                variant="dark"
                icon={null}
                lead="skip_next"
                h="h-11"
                label={L('Next question on the board', 'Question suivante au tableau')}
                onPress={() => {
                  stopTalking();
                  setAutoBoard(true);
                  setIndex((i) => i + 1);
                }}
              />
            )}
            {!solution && q.held && (
              <T c="font-body-sm text-body-sm text-on-surface-variant text-center" style={{ lineHeight: 20 }}>
                {L('The answer to this question is still being checked by our examiners. It appears here once it is confirmed.', 'La réponse à cette question est encore vérifiée par nos examinateurs. Elle apparaît ici une fois confirmée.')}
              </T>
            )}

            {view === 'answer' && q.kind !== 'mcq' && (
              <V c="gap-space-sm">
                <Input
                  c="min-h-[150px] p-space-sm rounded-xl bg-surface-container-lowest border border-outline-variant font-body-md text-body-md text-on-surface"
                  value={text}
                  onChangeText={setText}
                  multiline
                  textAlignVertical="top"
                  placeholder={L('Write your answer as in the exam, part by part: (a) ... (b) ...', 'Écrivez votre réponse comme à l’examen, partie par partie : (a) ... (b) ...')}
                  maxLength={4000}
                />
                <V c="flex-row gap-space-xs">
                  <V c="flex-1">
                    <Cta variant="dark" icon={null} lead="grading" h="h-11" label={L('Mark my answer', 'Corriger ma réponse')} loading={marking} disabled={text.trim().length < 3} onPress={() => markWritten(null)} />
                  </V>
                  <V c="flex-1">
                    <Cta
                      variant="soft"
                      icon={null}
                      lead="photo_camera"
                      h="h-11"
                      label={L('Photograph it', 'La photographier')}
                      disabled={marking}
                      onPress={async () => {
                        try {
                          const photo = await pickAnswerPhoto('camera');
                          if (photo) await markWritten(photo);
                        } catch (e) {
                          setError(e);
                        }
                      }}
                    />
                  </V>
                </V>
                {marked && <Marked r={marked} L={L} />}
                {selfMark && (
                  <V c="gap-space-xs">
                    <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                      {error?.status === 402
                        ? L('No marking left today. Mark it yourself with the guide:', 'Plus de corrections aujourd’hui. Corrigez-vous avec le barème :')
                        : !error?.status
                          ? L('No internet: mark your answer yourself with the guide.', 'Pas d’internet : corrigez votre réponse avec le barème.')
                          : L('Marking is not available right now. Mark your answer yourself with the guide:', 'La correction n’est pas disponible pour le moment. Corrigez-vous avec le barème :')}
                    </T>
                    <Guide q={q} L={L} />
                  </V>
                )}
              </V>
            )}

            <V c="flex-row gap-space-xs pt-space-md">
              <V c="flex-1">
                <Cta variant="soft" icon={null} lead="arrow_back" h="h-11" label={L('Previous', 'Précédente')} disabled={index <= 0} onPress={() => setIndex((i) => Math.max(0, i - 1))} />
              </V>
              <V c="flex-1">
                <Cta variant="soft" icon={null} lead="arrow_forward" h="h-11" label={index >= total - 1 ? L('Back to the paper', 'Retour à l’épreuve') : L('Next', 'Suivante')} onPress={() => (index >= total - 1 ? navigation.goBack() : setIndex((i) => i + 1))} />
              </V>
            </V>
          </>
        )}
      </V>
    </Screen>
  );
}
