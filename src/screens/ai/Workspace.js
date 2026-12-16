// The workspace: the tutor solves a question on the board, step by step, writing
// each step and explaining it aloud the way a teacher does in class. Questions are
// typed or taken from the lesson or topic the student has open, and every step can
// be replayed or questioned.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { piecesOf, speak, stop as stopVoice, voiceSession } from '../../lib/voice';
import { backTo, contextFor as whereWeAre, forget, memoryReady, noteQuestion, placeOf, remember, stepLabels } from '../../lib/explainMemory';
import { shareStudyPdf } from '../../lib/studyPdf';
import { C, Ic, Input, P, T, V } from '../../ui/kit';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { post } from '../../api/client';
import { useApp } from '../../state/store';
import { useL, useLang } from '../../i18n';
import { contextFor, questionsFor } from '../../lib/tutorContext';
import { unitById, unitsShown } from '../../data/units';
import { lessonById } from '../../data/lessons';
import { focusUnit } from '../../state/selectors';
import { subjectName } from '../../data/subjects';
import { NeedsInternet } from '../../ui/Offline';
import { pickAnswerPhoto } from '../../lib/photo';
import { keptSolution } from '../../lib/keptSolutions';

const BOARD = '#fbfaf5';
const INK = '#1f2a37';
const readTime = (t) => Math.min(9000, Math.max(2500, String(t || '').length * 55));

// A step's lines appearing as if written: letter by letter while it is the step
// being explained, complete once it has been written.
function Written({ text, writing, c, style }) {
  const [n, setN] = useState(writing ? 0 : text.length);
  useEffect(() => {
    if (!writing) {
      setN(text.length);
      return undefined;
    }
    setN(0);
    const per = Math.max(1, Math.ceil(text.length / 70));
    const t = setInterval(
      () =>
        setN((x) => {
          if (x + per >= text.length) {
            clearInterval(t);
            return text.length;
          }
          return x + per;
        }),
      28
    );
    return () => clearInterval(t);
  }, [text, writing]);
  return (
    <T c={c} style={style}>
      {text.slice(0, n)}
    </T>
  );
}

function Control({ icon, label, onPress, disabled, strong }) {
  return (
    <P c={`flex-1 h-12 rounded-lg items-center justify-center gap-0.5 ${strong ? 'bg-primary-container' : 'bg-surface-container-low'} ${disabled ? 'opacity-40' : ''}`} onPress={onPress} disabled={disabled} accessibilityLabel={label}>
      <Ic n={icon} s={20} c={strong ? 'on-primary' : 'on-surface'} fill={strong} />
      <T c={`font-label-sm text-label-sm ${strong ? 'text-on-primary' : 'text-on-surface'}`} style={{ fontSize: 11 }}>
        {label}
      </T>
    </P>
  );
}

export default function Workspace({ navigation, route }) {
  const { user, pro, progress, stats, quota, setQuota, refreshQuota, subject: current } = useApp();
  const L = useL();
  const lang = useLang();
  const p = route.params || {};
  const lesson = p.lessonId ? lessonById(p.lessonId) : null;
  const subject = p.subject || unitById(p.unitId || lesson?.unit)?.subject || current;
  const focus = focusUnit(progress, stats.unitPct, pro, subject, unitsShown(subject, user?.className));
  const unitId = p.unitId || lesson?.unit || focus?.id;
  const ctx = contextFor({ lessonId: p.lessonId, unitId });
  const offered = questionsFor({ lessonId: p.lessonId, unitId });
  const name = subjectName(subject, lang);
  const recentKey = `bs:workspace:${user?.id || 'guest'}:${subject}`;

  const [draft, setDraft] = useState(p.question || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [asked, setAsked] = useState(null);
  const [fromPhoto, setFromPhoto] = useState(false);
  const [reading, setReading] = useState(false);
  const [sol, setSol] = useState(null);
  const [cursor, setCursor] = useState(-1); // step being written; steps.length means the answer is shown
  const [playing, setPlaying] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [recent, setRecent] = useState([]);
  const [askingStep, setAskingStep] = useState(null);
  const [stepDraft, setStepDraft] = useState('');
  const [reply, setReply] = useState(null);
  const [replyBusy, setReplyBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const run = useRef(0);
  const timer = useRef(null);
  const scroller = useRef(null);
  // where the board and each step sit on the page (to keep the step being written in view)
  const where = useRef({ page: 0, board: 0, steps: {} });
  // Where the explanation is: the step and the sentence being said. When a
  // question is asked in the middle, the place is kept (also on the phone,
  // with the questions asked, for this question) and the explanation goes back
  // to it after the answer.
  const spot = useRef(null); // { step, piece, quick }
  const kept = useRef(null);
  const [keptStep, setKeptStep] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const boardKey = (q) => `board:${subject}:${String(q || '').slice(0, 120)}`;
  const keepPlace = (p) => {
    kept.current = p;
    setKeptStep(p ? p.step : null);
    if (asked && p) remember(boardKey(asked), { ...p, title: asked });
  };

  useEffect(() => {
    AsyncStorage.getItem(recentKey)
      .then((raw) => raw && setRecent(JSON.parse(raw)))
      .catch(() => {});
    refreshQuota();
  }, [recentKey, refreshQuota]);
  useEffect(
    () => () => {
      run.current += 1;
      clearTimeout(timer.current);
      stopVoice();
    },
    []
  );

  const halt = useCallback(() => {
    run.current += 1;
    clearTimeout(timer.current);
    stopVoice();
    setPlaying(false);
  }, []);

  // Writes and explains the steps from `from` to the end, one after another, then
  // shows and reads the answer.
  const playFrom = (from, s = sol, voice = voiceOn, at = null) => {
    if (!s) return;
    run.current += 1;
    clearTimeout(timer.current);
    stopVoice();
    keepPlace(null); // carrying on (or starting again): nothing left to go back to
    const mine = run.current;
    const n = s.steps.length;
    // One voice for every step of this walkthrough.
    const session = voiceSession();
    setPlaying(true);
    const later = (fn, ms) => {
      if (mine === run.current) timer.current = setTimeout(fn, ms);
    };
    const go = (i) => {
      if (mine !== run.current) return;
      setCursor(i);
      const first = i === from && at;
      spot.current = { step: i, piece: first ? at.piece || 0 : 0, quick: false };
      if (i >= n) {
        const end = () => {
          if (mine !== run.current) return;
          setPlaying(false);
          if (asked) forget(boardKey(asked)); // explained to the end
        };
        if (voice && s.answer) {
          later(end, Math.max(10000, s.answer.length * 150));
          speak(`${L('So the answer is:', 'Donc la réponse est :')} ${s.answer}`, { lang, session, onDone: end, onError: end, onStopped: end });
        } else end();
        return;
      }
      const say = s.steps[i].say;
      if (voice && say) {
        // Moves on once, when the voice finishes, fails, or (if the phone's speech
        // never reports back) after a generous time for the text.
        let moved = false;
        const move = (ms) => {
          if (moved) return;
          moved = true;
          clearTimeout(watch);
          later(() => go(i + 1), ms);
        };
        const watch = setTimeout(() => mine === run.current && move(0), Math.max(15000, say.length * 120));
        const next = i + 1 < n ? s.steps[i + 1].say : null;
        const quick = first ? !!at.quick : !session.heard;
        spot.current.quick = quick;
        speak(say, {
          lang,
          session,
          quick,
          fromPiece: spot.current.piece,
          onPiece: (k) => mine === run.current && spot.current && (spot.current.piece = k),
          next,
          onDone: () => move(450),
          onError: () => move(readTime(say)),
        });
      } else {
        later(() => go(i + 1), readTime(say || s.steps[i].board));
      }
    };
    go(from);
  };

  const remember = (q, s) =>
    setRecent((list) => {
      const next = [{ q, s, at: Date.now() }, ...list.filter((x) => x.q !== q)].slice(0, 8);
      AsyncStorage.setItem(recentKey, JSON.stringify(next)).catch(() => {});
      return next;
    });

  const solve = async (text = draft) => {
    const q = text.trim();
    if (q.length < 3 || busy) return;
    halt();
    setBusy(true);
    setError(null);
    setReply(null);
    setAskingStep(null);
    setShowAll(false);
    try {
      // solved and checked at night, kept on this phone: no request needed
      const kept = lang === 'en' ? await keptSolution(subject, q.slice(0, 1500)) : null;
      const r = kept ? { solution: kept } : await post('/v1/ai/solve', { subject, lang, question: q.slice(0, 1500), lesson: ctx ? { title: ctx.title, text: ctx.text } : undefined }, { timeout: 120000 });
      if (typeof r.asksLeft === 'number') setQuota((x) => (x ? { ...x, asksLeft: r.asksLeft } : x));
      setAsked(q);
      setFromPhoto(false);
      setSol(r.solution);
      setDraft('');
      remember(q, r.solution);
      scroller.current?.scrollTo?.({ y: 0, animated: true });
      playFrom(0, r.solution);
    } catch (e) {
      setError(e);
      if (e.code === 'quota') refreshQuota();
    } finally {
      setBusy(false);
    }
  };

  // A photo of the question (printed or handwritten): the server reads it,
  // solves it and checks the solution.
  const solvePhoto = async (source) => {
    if (busy) return;
    setError(null);
    let photo;
    try {
      photo = await pickAnswerPhoto(source);
    } catch (e) {
      return setError(e);
    }
    if (!photo) return;
    halt();
    setBusy(true);
    setReading(true);
    setReply(null);
    setAskingStep(null);
    setShowAll(false);
    try {
      const r = await post('/v1/ai/solve', { subject, lang, image: { mediaType: photo.mediaType, data: photo.base64 }, lesson: ctx ? { title: ctx.title, text: ctx.text } : undefined }, { timeout: 180000 });
      setQuota((x) => (x ? { ...x, ...(typeof r.asksLeft === 'number' ? { asksLeft: r.asksLeft } : {}), ...(typeof r.photosLeft === 'number' ? { photosLeft: r.photosLeft } : {}) } : x));
      const q = r.question || '';
      setAsked(q);
      setFromPhoto(true);
      setSol(r.solution);
      remember(q, r.solution);
      scroller.current?.scrollTo?.({ y: 0, animated: true });
      playFrom(0, r.solution);
    } catch (e) {
      setError(e);
      if (e.code === 'quota') refreshQuota();
    } finally {
      setBusy(false);
      setReading(false);
    }
  };

  const reopen = async (x) => {
    halt();
    keepPlace(null);
    setAsked(x.q);
    setSol(x.s);
    setReply(null);
    setAskingStep(null);
    setError(null);
    setCursor(x.s.steps.length);
    scroller.current?.scrollTo?.({ y: 0, animated: true });
    // stopped by a question last time: offered to go back to that step
    await memoryReady();
    const p = placeOf(boardKey(x.q));
    if (p && p.step < x.s.steps.length) {
      kept.current = { step: p.step, piece: p.piece || 0, quick: !!p.quick };
      setKeptStep(p.step);
      setCursor(p.step);
    }
  };

  const clearBoard = () => {
    halt();
    keepPlace(null);
    setSol(null);
    setAsked(null);
    setReply(null);
    setAskingStep(null);
    setCursor(-1);
  };

  const labels = sol ? stepLabels(sol.steps.length, lang) : [];
  // Opens (or closes) the question box of a step; while the board is being
  // explained, the explanation stops and its place is kept.
  const openAsk = (i) => {
    if (askingStep === i) return setAskingStep(null);
    if (playing && spot.current) {
      keepPlace({ ...spot.current });
      halt();
    }
    setAskingStep(i);
    setReply(null);
  };
  // Back to where the explanation stopped, from the sentence it was on.
  const goBack = (sayIt = true) => {
    const k = kept.current;
    if (!k || !sol) return;
    run.current += 1;
    const mine = run.current;
    const s = sol;
    const go = () => mine === run.current && playFrom(k.step, s, voiceOn, k);
    setAskingStep(null);
    if (sayIt && voiceOn) speak(backTo(labels[k.step], lang), { lang, onDone: go, onError: go });
    else go();
  };
  const askStep = async () => {
    const q = stepDraft.trim();
    if (!q || replyBusy || askingStep == null) return;
    const st = sol.steps[askingStep];
    const k = kept.current;
    const sentence = k && k.step === askingStep && st.say ? piecesOf(st.say, { lang, quick: k.quick })[k.piece] || '' : '';
    const where = whereWeAre({
      title: asked,
      parts: [...sol.steps.map((x) => `${x.board}${x.say ? ` (${x.say})` : ''}`), sol.answer ? `Answer: ${sol.answer}` : ''],
      part: askingStep,
      sentence,
      labels,
      asked: placeOf(boardKey(asked))?.asked || [],
      lang,
    });
    setReplyBusy(true);
    try {
      const r = await post(
        '/v1/ai/ask',
        {
          subject,
          question: `I am working through this question on the board: "${asked.slice(0, 600)}". In step ${askingStep + 1} the tutor wrote: "${st.board.slice(0, 400)}" and explained: "${st.say.slice(0, 500)}".\n${where}\nAnswer my question about this step clearly and briefly, building on what was already explained. Do not explain the later steps: the explanation goes on from where it stopped after your answer.\nMy question about this step: ${q.slice(0, 400)}`,
          history: [],
          context: ctx?.short,
          lesson: ctx ? { title: ctx.title, text: ctx.text } : undefined,
        },
        { timeout: 90000 }
      );
      setReply({ step: askingStep, text: r.text });
      setStepDraft('');
      if (k) {
        noteQuestion(boardKey(asked), q, r.text);
        // with the sound on: the answer is read, then back to the board
        if (voiceOn) {
          run.current += 1;
          const mine = run.current;
          const back = () => mine === run.current && goBack();
          speak(r.text.replace(/\*\*|#+/g, ''), { lang, quick: true, onDone: back, onError: back });
        }
      }
      if (typeof r.asksLeft === 'number') setQuota((x) => (x ? { ...x, asksLeft: r.asksLeft } : x));
    } catch (e) {
      setReply({ step: askingStep, error: e });
    } finally {
      setReplyBusy(false);
    }
  };

  // The board as a PDF: the question, each step with its explanation, the
  // answer, and the questions asked about the steps with their answers.
  const boardPdf = async () => {
    if (!sol || pdfBusy) return;
    setPdfBusy(true);
    try {
      const qa = (placeOf(boardKey(asked))?.asked || []).flatMap((x) => [
        { role: 'user', kind: 'text', body: { text: x.q } },
        { role: 'assistant', kind: 'text', body: { text: x.a } },
      ]);
      await shareStudyPdf({ title: String(asked || name).slice(0, 70), messages: [{ role: 'assistant', kind: 'solution', body: { ...sol, question: asked } }, ...qa], who: user?.name, lang });
    } catch (e) {
      setError(e);
    } finally {
      setPdfBusy(false);
    }
  };

  const n = sol?.steps.length || 0;
  const answered = sol && cursor >= n;
  const visible = (i) => showAll || i <= cursor;

  // keep the step being written in view, as the Study board does: on a phone
  // the page follows the tutor down to the last step
  useEffect(() => {
    if (!playing || cursor < 0) return undefined;
    // a new step is measured just after it appears, so look a moment later
    const t = setTimeout(() => {
      const w = where.current;
      if (w.steps[cursor] == null) return;
      scroller.current?.scrollTo?.({ y: Math.max(0, w.page + w.board + w.steps[cursor] - 110), animated: true });
    }, 300);
    return () => clearTimeout(t);
  }, [playing, cursor]);

  return (
    <Screen bg="bg-surface" keyboard scrollRef={scroller} header={<StackHeader title={L('Workspace', 'Espace de travail')} subtitle={ctx?.short || name} subtitleColor="on-surface-variant" avatar={false} />}>
      <V c="pt-space-md pb-space-xl gap-space-md" onLayout={(e) => (where.current.page = e.nativeEvent.layout.y)}>
        {!sol && !busy && (
          <T c="font-body-md text-body-md text-on-surface-variant" style={{ lineHeight: 22 }}>
            {L(
              'Give the tutor a question and watch it solved on the board, one step at a time. Each step is written out and explained aloud, as a teacher does in class. Tap a step to hear it again, or ask about it.',
              'Donnez une question au tuteur et regardez-la résolue au tableau, étape par étape. Chaque étape est écrite et expliquée à voix haute, comme en classe. Touchez une étape pour la réentendre ou posez une question dessus.'
            )}
          </T>
        )}

        {busy && (
          <V c="rounded-xl border border-outline-variant p-space-lg items-center gap-space-sm" style={{ backgroundColor: BOARD }}>
            <ActivityIndicator color={C['primary-container']} />
            <T c="font-body-md text-body-md text-on-surface-variant" style={{ textAlign: 'center' }}>
              {reading ? L('Reading the question from your photo, then solving and checking it...', 'Lecture de la question sur votre photo, puis résolution et vérification...') : L('The tutor is solving it and checking the answer...', 'Le tuteur résout et vérifie la réponse...')}
            </T>
          </V>
        )}

        {sol && !busy && (
          <>
            <V c="rounded-xl border border-outline-variant overflow-hidden" style={{ backgroundColor: BOARD }} onLayout={(e) => (where.current.board = e.nativeEvent.layout.y)}>
              <V c="px-space-md py-space-sm border-b border-outline-variant gap-1">
                <T c="font-label-md text-label-md text-on-surface-variant">{fromPhoto ? L('The question read from your photo', 'La question lue sur votre photo') : L('Question', 'Question')}</T>
                <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
                  {asked}
                </T>
                {fromPhoto && (
                  <P c="self-start pt-1" onPress={() => setDraft(asked)} hitSlop={6}>
                    <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                      {L('Not quite right? Correct it below and solve again', 'Pas tout à fait juste ? Corrigez-la ci-dessous et résolvez à nouveau')}
                    </T>
                  </P>
                )}
              </V>

              {sol.steps.map((st, i) =>
                !visible(i) ? null : (
                  <V key={i} c={`flex-row gap-space-sm px-space-md py-space-sm ${i === cursor && playing ? 'bg-surface-container-low' : ''}`} onLayout={(e) => (where.current.steps[i] = e.nativeEvent.layout.y)}>
                    <P c={`w-8 h-8 rounded-full items-center justify-center ${i === cursor && playing ? 'bg-primary-container' : 'border border-outline-variant'}`} onPress={() => playFrom(i)} accessibilityLabel={`${L('Play step', 'Lire l’étape')} ${i + 1}`} hitSlop={6}>
                      <T c={`font-label-md text-label-md ${i === cursor && playing ? 'text-on-primary' : 'text-on-surface'}`} style={{ fontWeight: '700' }}>
                        {i + 1}
                      </T>
                    </P>
                    <V c="flex-1 gap-1.5">
                      <Written text={st.board} writing={i === cursor && playing} c="font-body-lg text-body-lg" style={{ color: INK, lineHeight: 28, fontWeight: '600' }} />
                      {!!st.say && (
                        <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                          {st.say}
                        </T>
                      )}
                      {(
                        <V c="flex-row gap-space-md">
                          {!(i === cursor && playing) && (
                            <P onPress={() => playFrom(i)} hitSlop={6}>
                              <T c="font-label-md text-label-md text-primary-container">{L('Explain again', 'Réexpliquer')}</T>
                            </P>
                          )}
                          <P onPress={() => openAsk(i)} hitSlop={6}>
                            <T c="font-label-md text-label-md text-primary-container">{askingStep === i ? L('Close', 'Fermer') : L('Ask about this step', 'Question sur cette étape')}</T>
                          </P>
                        </V>
                      )}
                      {askingStep === i && (
                        <V c="gap-space-xs pt-1">
                          <V c="flex-row items-end gap-space-xs">
                            <Input c="flex-1 min-h-[44px] max-h-[110px] bg-surface-container-lowest border border-outline-variant px-3 py-2.5 rounded-xl text-body-md" placeholder={L('What is not clear?', 'Qu’est-ce qui n’est pas clair ?')} value={stepDraft} onChangeText={setStepDraft} multiline maxLength={400} />
                            <P c={`w-11 h-11 rounded-xl items-center justify-center ${stepDraft.trim() && !replyBusy ? 'bg-primary-container' : 'bg-surface-container'}`} onPress={askStep} disabled={!stepDraft.trim() || replyBusy} accessibilityLabel={L('Send', 'Envoyer')}>
                              {replyBusy ? <ActivityIndicator size="small" color={C['on-primary']} /> : <Ic n="arrow_upward" s={20} c={stepDraft.trim() ? 'on-primary' : 'outline'} />}
                            </P>
                          </V>
                          {reply?.step === i && reply.text && (
                            <V c="bg-surface-container-lowest rounded-lg p-space-sm gap-1">
                              <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
                                {reply.text.replace(/\*\*/g, '')}
                              </T>
                              <V c="flex-row gap-space-md flex-wrap">
                                <P c="self-start" onPress={() => speak(reply.text, { lang })} hitSlop={6}>
                                  <T c="font-label-md text-label-md text-primary-container">{L('Listen', 'Écouter')}</T>
                                </P>
                                {keptStep != null && (
                                  <P c="self-start flex-row items-center gap-1" onPress={() => goBack()} hitSlop={6}>
                                    <Ic n="replay" s={16} c="primary-container" />
                                    <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                                      {`${L('Back to', 'Revenir à')} ${labels[keptStep]}`}
                                    </T>
                                  </P>
                                )}
                              </V>
                            </V>
                          )}
                          {reply?.step === i && reply.error && <ErrorNote error={reply.error} />}
                        </V>
                      )}
                    </V>
                  </V>
                )
              )}

              {(answered || showAll) && (
                <V c="mx-space-md mb-space-md mt-space-xs p-space-md rounded-lg border-2 border-primary-container gap-1" style={{ backgroundColor: '#ffffff' }}>
                  <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                    {L('Answer', 'Réponse')}
                  </T>
                  <T c="font-body-lg text-body-lg" style={{ color: INK, lineHeight: 26, fontWeight: '700' }}>
                    {sol.answer}
                  </T>
                  {!!sol.check && (
                    <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>
                      {sol.check}
                    </T>
                  )}
                </V>
              )}
            </V>

            <V c="flex-row gap-space-xs">
              <Control icon="skip_previous" label={L('Back', 'Retour')} disabled={cursor <= 0} onPress={() => (halt(), setShowAll(false), setCursor((c) => Math.max(0, Math.min(c, n) - 1)))} />
              <Control icon={playing ? 'pause' : 'play_arrow'} label={playing ? L('Pause', 'Pause') : answered ? L('Replay', 'Rejouer') : L('Play', 'Lire')} strong onPress={() => (playing ? halt() : keptStep != null ? goBack(false) : playFrom(answered ? 0 : Math.max(0, cursor)))} />
              <Control icon="skip_next" label={L('Next', 'Suivant')} disabled={answered} onPress={() => (halt(), setCursor((c) => Math.min(n, c + 1)))} />
              <Control
                icon={voiceOn ? 'volume_up' : 'volume_off'}
                label={voiceOn ? L('Sound on', 'Son activé') : L('Sound off', 'Son coupé')}
                onPress={() => {
                  const v = !voiceOn;
                  setVoiceOn(v);
                  if (playing) playFrom(Math.max(0, cursor), sol, v);
                }}
              />
              <Control icon="done_all" label={L('All steps', 'Tout voir')} disabled={answered && !playing} onPress={() => (halt(), setShowAll(true), setCursor(n))} />
            </V>

            <P c="self-start flex-row items-center gap-1.5 py-1" onPress={boardPdf} disabled={pdfBusy} accessibilityRole="button" accessibilityLabel={L('Download the solution as PDF', 'Télécharger la solution en PDF')}>
              {pdfBusy ? <ActivityIndicator size="small" color={C['primary-container']} /> : <Ic n="download" s={18} c="primary-container" />}
              <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                {L('Download as PDF', 'Télécharger en PDF')}
              </T>
            </P>

            {answered && !!sol.similar && (
              <V c="bg-surface-container-lowest rounded-xl border border-outline-variant p-space-md gap-space-sm">
                <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                  {L('Now try one yourself', 'À vous maintenant')}
                </T>
                <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
                  {sol.similar}
                </T>
                <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Work it out on paper first, then check it on the board.', 'Faites-le d’abord sur papier, puis vérifiez au tableau.')}</T>
                <V c="flex-row gap-space-sm">
                  <P c="flex-1 h-11 rounded-lg bg-primary-container items-center justify-center" onPress={() => solve(sol.similar)}>
                    <T c="font-label-md text-label-md text-on-primary" style={{ fontWeight: '700' }}>
                      {L('Check on the board', 'Vérifier au tableau')}
                    </T>
                  </P>
                  <P c="flex-1 h-11 rounded-lg bg-surface-container-low items-center justify-center" onPress={clearBoard}>
                    <T c="font-label-md text-label-md text-on-surface" style={{ fontWeight: '700' }}>
                      {L('New question', 'Nouvelle question')}
                    </T>
                  </P>
                </V>
              </V>
            )}
          </>
        )}

        <NeedsInternet what={{ en: 'solve a new question on the board', fr: 'résoudre une nouvelle question au tableau' }} />
        <ErrorNote error={error} />
        {error?.code === 'quota' && (
          <P c="self-start" onPress={() => navigation.navigate('Paywall', { reason: 'ai' })} hitSlop={8}>
            <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
              {L('See prices', 'Voir les prix')}
            </T>
          </P>
        )}

        <V c="gap-space-sm">
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {sol ? L('Another question for the board', 'Une autre question pour le tableau') : L('Your question', 'Votre question')}
          </T>
          <V c="flex-row gap-space-sm">
            <P c="flex-1 h-12 rounded-xl bg-primary-container flex-row items-center justify-center gap-1.5" onPress={() => solvePhoto('camera')} disabled={busy} accessibilityLabel={L('Snap the question', 'Photographier la question')}>
              <Ic n="photo_camera" s={20} c="on-primary" />
              <T c="font-label-lg text-label-lg text-on-primary" style={{ fontWeight: '700' }}>
                {L('Snap it', 'Photographier')}
              </T>
            </P>
            <P c="flex-1 h-12 rounded-xl bg-surface-container-low flex-row items-center justify-center gap-1.5" onPress={() => solvePhoto('library')} disabled={busy} accessibilityLabel={L('Upload a photo of the question', 'Importer une photo de la question')}>
              <Ic n="photo_library" s={20} c="on-surface" />
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {L('Upload', 'Importer')}
              </T>
            </P>
          </V>
          <T c="font-body-sm text-body-sm text-on-surface-variant">{L('Or type it:', 'Ou tapez-la :')}</T>
          <Input
            c="min-h-[96px] max-h-[200px] bg-surface-container-lowest border border-outline-variant px-3 py-3 rounded-xl text-body-md"
            placeholder={L('Type or paste a question, for example a calculation from your exercise book', 'Tapez ou collez une question, par exemple un calcul de votre cahier')}
            value={draft}
            onChangeText={setDraft}
            multiline
            textAlignVertical="top"
            maxLength={1500}
          />
          <Cta label={L('Solve it on the board', 'Résoudre au tableau')} icon="co_present" loading={busy} disabled={draft.trim().length < 3} onPress={() => solve()} />
          <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ fontSize: 11, lineHeight: 16 }}>
            {quota ? `${quota.asksLeft} ${L('questions left today', 'questions restantes aujourd’hui')}${typeof quota.photosLeft === 'number' ? `, ${quota.photosLeft} ${L('by photo', 'par photo')}` : ''}. ` : ''}
            {L('A question already solved for your class opens without using one. Solutions are made by AI; check them against your lessons.', 'Une question déjà résolue pour votre classe s’ouvre sans en utiliser. Les solutions sont faites par IA ; vérifiez-les avec vos leçons.')}
          </T>
        </V>

        {offered.length > 0 && (
          <V c="gap-space-xs">
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
              {lesson ? L('Questions from this lesson', 'Questions de cette leçon') : L('Questions from this topic', 'Questions de ce thème')}
            </T>
            <V c="bg-surface-container-lowest rounded-xl border border-surface-container overflow-hidden">
              {offered.map((x, i) => (
                <P key={x.text} c={`px-space-md py-3 flex-row items-center gap-space-sm ${i ? 'border-t border-surface-container' : ''}`} scale={1} onPress={() => solve(x.text)} disabled={busy}>
                  <V c="flex-1 gap-0.5">
                    <T c="font-label-sm text-label-sm text-on-surface-variant">{x.kind === 'example' ? L('Worked example', 'Exemple corrigé') : x.kind === 'check' ? L('Check yourself', 'Vérifiez-vous') : L('Topic quiz', 'Quiz du thème')}</T>
                    <T c="font-body-sm text-body-sm text-on-surface" numberOfLines={3}>
                      {x.text}
                    </T>
                  </V>
                  <Ic n="co_present" s={20} c="primary-container" />
                </P>
              ))}
            </V>
          </V>
        )}

        {recent.length > 0 && (
          <V c="gap-space-xs">
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
              {L('Solved recently', 'Résolues récemment')}
            </T>
            <V c="bg-surface-container-lowest rounded-xl border border-surface-container overflow-hidden">
              {recent.map((x, i) => (
                <P key={x.at} c={`px-space-md py-3 flex-row items-center gap-space-sm ${i ? 'border-t border-surface-container' : ''}`} scale={1} onPress={() => reopen(x)}>
                  <T c="font-body-sm text-body-sm text-on-surface flex-1" numberOfLines={2}>
                    {x.q}
                  </T>
                  <Ic n="history" s={18} c="on-surface-variant" />
                </P>
              ))}
            </V>
          </V>
        )}
      </V>
    </Screen>
  );
}
