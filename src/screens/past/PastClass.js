// A GCE paper solved on the board the way a teacher solves it in class. The
// board says which paper it is ("Let's solve GCE Biology 2020, Paper 1"),
// then for each question it reads the question and its options, explains it
// step by step, gives the answer, says why each other option is wrong and
// goes straight on to the next question.
// Pause stops where it is and carries on from there; Back and Next move one
// question. Nothing is asked of the AI: the solutions are the ones kept with
// the paper, so it works offline. A student can stop the teacher to ask
// something (Ask): the AI answers, then the teacher says "Good. Now, back to
// question 7" and carries on from the sentence it stopped on.
import { useNoCapture } from '../../lib/noCapture';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Image } from 'react-native';
import { Ic, Input, P, T, V } from '../../ui/kit';
import { WorkedText, isLong } from '../../ui/WorkedText';
import { Cta, ErrorNote, Screen, StackHeader } from '../../ui/chrome';
import { useLang } from '../../i18n';
import { openPaper, optionLetter, optionText, pageImage } from '../../lib/pastPapers';
import { explain, interrupt, reply, setSound, stopTalking, subscribe } from '../../lib/talk';
import { post } from '../../api/client';
import { unlockAudio } from '../../lib/voice';
import { subjectName } from '../../data/subjects';
import { Diagram } from '../../diagrams';

const INK = '#1f2a37';
const BOARD = '#fbfaf5';
const RIGHT = '#0b7a56';
const GAP = 900; // the short pause between one question and the next

const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// What the teacher says for one question, part by part, and what each part is.
function lessonOf(q, L) {
  const parts = [];
  const kinds = [];
  const add = (kind, text) => {
    if (!flat(text)) return;
    parts.push(flat(text));
    kinds.push(kind);
  };
  const asked = [q.text, ...(q.parts || []).map((pt) => `(${pt.label}) ${pt.text}`)].filter(Boolean).join(' ');
  add('question', `${L('Question', 'Question')} ${q.label}. ${asked}`);
  if (q.kind === 'mcq' && q.options?.length) add('options', q.options.map((o, i) => `${optionLetter(o, i)}: ${optionText(o)}.`).join(' '));
  if (q.held || !q.solution) {
    add('held', L('The answer to this question is still being checked by our examiners, so we move on.', 'La réponse à cette question est encore vérifiée par nos examinateurs, alors nous continuons.'));
    return { parts, kinds };
  }
  (q.solution.steps || []).forEach((s) => add('step', [s.say || s.board, s.why].filter(Boolean).join(' ')));
  const answer = q.kind === 'mcq' && q.key ? `${q.key}: ${optionText(q.solution.answer || '')}` : q.solution.answer;
  add('answer', `${L('So the answer is', 'Donc la réponse est')} ${answer}`);
  // then why each of the other options is wrong
  (q.solution.others || []).forEach((w) => add('why', `${L('Why not', 'Pourquoi pas')} ${w.letter}, ${optionText(w.option)}? ${w.why}`));
  return { parts, kinds };
}

function Control({ icon, label, onPress, disabled, strong }) {
  return (
    <P c={`flex-1 h-14 rounded-xl items-center justify-center gap-0.5 ${strong ? 'bg-primary-container' : 'bg-surface-container-low'} ${disabled ? 'opacity-40' : ''}`} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}>
      <Ic n={icon} s={strong ? 26 : 22} c={strong ? 'on-primary' : 'on-surface'} fill={strong} />
      <T c={`font-label-sm text-label-sm ${strong ? 'text-on-primary' : 'text-on-surface'}`} style={{ fontSize: 11, fontWeight: '700' }}>
        {label}
      </T>
    </P>
  );
}

export default function PastClass({ navigation, route }) {
  useNoCapture();
  const lang = useLang();
  // the same function while the language stays the same (the lesson is not rebuilt on every render)
  const L = useMemo(() => (en, fr) => (lang === 'fr' && fr ? fr : en), [lang]);
  const { id, version } = route.params || {};
  const [pack, setPack] = useState(null);
  const [error, setError] = useState(null);
  const [qi, setQi] = useState(0);
  const [stage, setStage] = useState('load'); // 'intro' | 'lesson' | 'end'
  const [part, setPart] = useState(-1); // the part of the question being said
  const [snap, setSnap] = useState({ id: null, playing: false, sound: true });
  const timer = useRef(null);
  const ended = useRef(false); // the current question has been explained to the end
  const scroll = useRef(null);
  const placeKey = `k8:class:${id}`;
  // a question asked in the middle: where the class was when it was asked
  const [asking, setAsking] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [askError, setAskError] = useState(null);
  const [qa, setQa] = useState([]); // { qi, q, a }
  const askedAt = useRef(null); // { was, stage, qi, part }

  const total = pack?.questions?.length || 0;
  const q = pack?.questions?.[qi];
  const lesson = useMemo(() => (q ? lessonOf(q, L) : { parts: [], kinds: [] }), [q, L]);
  const talkId = q ? `class-${pack.id}-${q.id}` : null;
  const name = pack ? `${pack.session ? pack.session : 'GCE'} ${subjectName(pack.subject, 'en')} ${pack.year}, ${L('Paper', 'Épreuve')} ${pack.paper}` : '';

  useEffect(() => subscribe((s) => setSnap(s)), []);
  // the part being said (kept as it was when the voice stops)
  useEffect(() => {
    if (talkId && snap.id === talkId && snap.index >= 0) setPart(snap.index);
  }, [snap, talkId]);

  const halt = useCallback(() => {
    clearTimeout(timer.current);
    stopTalking();
  }, []);

  // one question, from a part of it; then on to the next by itself
  const teach = useCallback(
    (p, i, from = 0) => {
      const quest = p.questions[i];
      if (!quest) return;
      clearTimeout(timer.current);
      ended.current = false;
      setStage('lesson');
      setQi(i);
      setPart(from);
      AsyncStorage.setItem(placeKey, String(i)).catch(() => {});
      const { parts } = lessonOf(quest, L);
      explain(`class-${p.id}-${quest.id}`, parts, {
        lang,
        from,
        labels: parts.map(() => L(`question ${quest.label}`, `la question ${quest.label}`)),
        onEnd: () => onward(p, i), // eslint-disable-line no-use-before-define
      });
    },
    [L, lang, placeKey] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // the question has been explained to the end: the next one after a short pause
  const onward = (p, i) => {
    ended.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => (i + 1 < p.questions.length ? teach(p, i + 1) : finish(p)), GAP); // eslint-disable-line no-use-before-define
  };

  const finish = useCallback(
    (p) => {
      clearTimeout(timer.current);
      setStage('end');
      AsyncStorage.removeItem(placeKey).catch(() => {});
      const title = `${p.session ? p.session : 'GCE'} ${subjectName(p.subject, lang)} ${p.year}, ${L('Paper', 'Épreuve')} ${p.paper}`;
      explain(`class-${p.id}-end`, [L(`That is the end of ${title}. Well done for following to the end.`, `C’est la fin de l’épreuve : ${title}. Bravo d’avoir suivi jusqu’au bout.`)], { lang });
    },
    [L, lang, placeKey]
  );

  // the opening words, then the first question
  const open = useCallback(
    (p, start) => {
      clearTimeout(timer.current);
      ended.current = false;
      setStage('intro');
      setQi(start);
      setPart(-1);
      const title = `${p.session ? p.session : 'GCE'} ${subjectName(p.subject, lang)} ${p.year}, ${L('Paper', 'Épreuve')} ${p.paper}`;
      const first = p.questions[start]?.label || '1';
      const words = start > 0 ? L(`Let's continue ${title}, from question ${first}.`, `Continuons l’épreuve : ${title}, à partir de la question ${first}.`) : L(`Let's solve ${title}. We start with question ${first}.`, `Résolvons l’épreuve : ${title}. Nous commençons par la question ${first}.`);
      explain(`class-${p.id}-intro`, [words], { lang, onEnd: () => (timer.current = setTimeout(() => teach(p, start), 400)) });
    },
    [L, lang, teach]
  );

  useEffect(() => {
    let live = true;
    openPaper(id, version).then(
      async (p) => {
        if (!live) return;
        setPack(p);
        let start = 0;
        try {
          const kept = Number(await AsyncStorage.getItem(placeKey));
          if (kept > 0 && kept < p.questions.length) start = kept;
        } catch {}
        if (live) open(p, start);
      },
      (e) => live && setError(e)
    );
    return () => {
      live = false;
    };
  }, [id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  // leaving the screen (or looking at a figure) stops the voice; it carries on with Play
  useFocusEffect(useCallback(() => () => halt(), [halt]));
  useEffect(() => () => halt(), [halt]);

  // a new question starts at the top of the board; a new step is brought into view
  useEffect(() => {
    scroll.current?.scrollTo?.({ y: 0, animated: true });
  }, [qi, stage]);
  useEffect(() => {
    const k = lesson.kinds[part];
    if (k === 'step' || k === 'answer' || k === 'held' || k === 'why') setTimeout(() => scroll.current?.scrollToEnd?.({ animated: true }), 120);
  }, [part, lesson]);

  const answering = snap.playing && snap.id === 'reply';
  const talking = (snap.playing && !!snap.id && String(snap.id).startsWith(`class-${pack?.id}-`)) || answering;
  const play = () => {
    unlockAudio();
    if (!pack) return;
    if (stage === 'end') return open(pack, 0);
    if (stage === 'intro') return open(pack, qi);
    if (ended.current) return qi + 1 < total ? teach(pack, qi + 1) : finish(pack);
    teach(pack, qi, Math.max(0, part));
  };
  const pause = () => halt();

  // Ask: the teacher stops (the place is kept), the question is answered aloud,
  // then the class goes on from where it stopped. Asked while paused, it stays
  // paused after the answer.
  const ask = () => {
    unlockAudio();
    const was = talking && !answering;
    askedAt.current = { was, stage, qi, part };
    clearTimeout(timer.current);
    if (was) interrupt();
    else if (answering) stopTalking();
    setAskError(null);
    setAsking(true);
    setTimeout(() => scroll.current?.scrollToEnd?.({ animated: true }), 150);
  };
  const afterAnswer = (a) => (a.stage === 'intro' ? () => teach(pack, a.qi) : a.stage === 'lesson' ? () => onward(pack, a.qi) : undefined);
  const cancelAsk = () => {
    setAsking(false);
    setDraft('');
    const a = askedAt.current;
    askedAt.current = null;
    if (a?.was) {
      if (a.stage === 'intro') open(pack, a.qi);
      else teach(pack, a.qi, Math.max(0, a.part));
    }
  };
  const sendAsk = async () => {
    const t = draft.trim();
    const a = askedAt.current || { was: false, stage, qi, part };
    const quest = pack.questions[a.qi];
    if (t.length < 2 || !quest) return;
    setSending(true);
    setAskError(null);
    try {
      const sol = quest.solution || {};
      const board = [
        `Question ${quest.label}: ${quest.text || ''}`,
        ...(quest.options || []),
        ...(sol.steps || []).map((x) => x.board),
        quest.key ? `Answer: ${quest.key}` : sol.answer ? `Answer: ${sol.answer}` : '',
        ...(sol.others || []).map((w) => `Why not ${w.letter}: ${w.why}`),
      ].filter(Boolean).join('\n');
      const said = a.stage === 'lesson' ? lessonOf(quest, L).parts[Math.max(0, a.part)] || '' : '';
      const question = `${t}\n\n(I asked this while my teacher was solving ${name} on the board, at question ${quest.label}.${said ? ` The teacher had just said: "${said.slice(0, 300)}".` : ''} Answer clearly and briefly, building on what was explained; the class goes on after.)`;
      const history = qa.filter((x) => x.qi === a.qi).slice(-3).flatMap((x) => [{ role: 'user', content: x.q }, { role: 'assistant', content: x.a }]);
      const r = await post('/v1/ai/ask', { question, history, subject: pack.subject, lesson: { title: `${name}, question ${quest.label}`, text: board } }, { timeout: 90000 });
      setQa((list) => [...list, { qi: a.qi, q: t, a: r.text }]);
      setAsking(false);
      setDraft('');
      askedAt.current = null;
      setTimeout(() => scroll.current?.scrollToEnd?.({ animated: true }), 150);
      // the answer aloud, then back to the class (said only when it was going)
      reply(r.text, { lang, question: t, back: a.was, onEnd: a.was ? afterAnswer(a) : undefined });
    } catch (e) {
      setAskError(e);
    } finally {
      setSending(false);
    }
  };
  const move = (to) => {
    unlockAudio();
    halt();
    if (!pack) return;
    if (to >= total) return finish(pack);
    teach(pack, Math.max(0, to));
  };

  const answerAt = lesson.kinds.indexOf('answer');
  const answered = stage === 'lesson' && answerAt >= 0 && part >= answerAt;
  const figure = q?.page && pack && !pack.document ? pageImage(pack, q.page) : null;
  const steps = q?.solution?.steps || [];
  // the part in which step k is said
  const stepParts = lesson.kinds.map((k, j) => (k === 'step' ? j : -1)).filter((j) => j >= 0);
  const stepAt = (k) => stepParts[k] ?? -1;
  const whyParts = lesson.kinds.map((k, j) => (k === 'why' ? j : -1)).filter((j) => j >= 0);
  const whyAt = (k) => whyParts[k] ?? -1;

  return (
    <Screen
      keyboard
      scrollRef={scroll}
      header={
        <StackHeader
          title={pack ? `${subjectName(pack.subject, lang)} ${pack.year}, ${L('Paper', 'Épreuve')} ${pack.paper}` : L('Solving the paper', 'Résolution de l’épreuve')}
          subtitle={L('Solved on the board', 'Résolue au tableau')}
          subtitleColor="on-surface-variant"
          avatar={false}
          right={
            <P c="w-10 h-10 rounded-full items-center justify-center bg-surface-container-low" onPress={() => setSound(!snap.sound)} accessibilityRole="button" accessibilityLabel={snap.sound ? L('Sound on', 'Son activé') : L('Sound off', 'Son coupé')}>
              <Ic n={snap.sound ? 'volume_up' : 'volume_off'} s={22} c="primary-container" />
            </P>
          }
        />
      }
      footer={
        pack && (
          <V c="flex-row gap-space-xs px-margin pt-space-sm pb-space-sm border-t border-surface-container">
            <Control icon="skip_previous" label={L('Back', 'Retour')} disabled={stage === 'intro' || (stage === 'lesson' && qi <= 0)} onPress={() => move(stage === 'end' ? total - 1 : qi - 1)} />
            <Control icon={talking ? 'pause' : stage === 'end' ? 'replay' : 'play_arrow'} label={talking ? L('Pause', 'Pause') : stage === 'end' ? L('Again', 'Recommencer') : L('Play', 'Lire')} strong onPress={() => (talking ? pause() : play())} />
            <Control icon="skip_next" label={L('Next', 'Suivant')} disabled={stage === 'end'} onPress={() => move(stage === 'intro' ? qi : qi + 1)} />
            <Control icon="front_hand" label={L('Ask', 'Question')} disabled={stage === 'end' || asking} onPress={ask} />
          </V>
        )
      }
    >
      <V c="gap-space-md pt-space-md pb-space-lg">
        <ErrorNote error={error?.status === 402 ? null : error} />
        {error?.status === 402 && (
          <V c="items-center gap-space-sm p-space-lg rounded-2xl bg-surface-container-lowest border border-surface-container">
            <Ic n="lock" s={32} c="primary-container" />
            <T c="font-label-lg text-label-lg text-on-surface text-center" style={{ fontWeight: '700' }}>{L('Solving on the board comes with full access', 'La résolution au tableau est dans l’accès complet')}</T>
            <Cta label={L('See access', 'Voir l’accès')} icon="arrow_forward" onPress={() => navigation.navigate('Paywall')} />
          </V>
        )}
        {!pack && !error && (
          <V c="items-center gap-space-sm py-space-xl">
            <ActivityIndicator />
            <T c="font-body-md text-body-md text-on-surface-variant">{L('Opening the paper...', 'Ouverture de l’épreuve...')}</T>
          </V>
        )}

        {pack && (
          <>
            {/* where the class is in the paper */}
            <V c="gap-space-xs">
              <V c="flex-row items-center justify-between">
                <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>
                  {stage === 'end' ? L('Paper finished', 'Épreuve terminée') : `${L('Question', 'Question')} ${q?.label || ''}`}
                </T>
                <T c="font-label-md text-label-md text-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{`${stage === 'end' ? total : qi + 1} / ${total}`}</T>
              </V>
              <V c="h-1.5 rounded-full bg-surface-container overflow-hidden">
                <V c="h-1.5 bg-primary-container" style={{ width: `${Math.round(((stage === 'end' ? total : qi + (answered ? 1 : 0.5)) / Math.max(1, total)) * 100)}%` }} />
              </V>
            </V>

            {/* the board */}
            <V style={{ backgroundColor: BOARD, borderRadius: 18, borderWidth: 1, borderColor: '#e6e1d3', padding: 18, gap: 14, minHeight: 260 }}>
              {stage === 'intro' && (
                <V c="items-center justify-center gap-space-sm py-space-xl">
                  <Ic n="co_present" s={40} c="primary-container" />
                  <T style={{ color: INK, fontSize: 22, fontWeight: '800', textAlign: 'center', lineHeight: 30 }}>{`${L("Let's solve", 'Résolvons')} ${name}`}</T>
                  <T style={{ color: '#5b6472', fontSize: 15, textAlign: 'center' }}>{`${total} ${L('questions, one after the other', 'questions, l’une après l’autre')}`}</T>
                </V>
              )}

              {stage === 'end' && (
                <V c="items-center justify-center gap-space-sm py-space-lg">
                  <Ic n="task_alt" s={44} c="secondary" />
                  <T style={{ color: INK, fontSize: 20, fontWeight: '800', textAlign: 'center', lineHeight: 28 }}>{L(`That is the end of ${name}.`, `C’est la fin de l’épreuve : ${name}.`)}</T>
                  <T style={{ color: '#5b6472', fontSize: 15, textAlign: 'center', lineHeight: 22 }}>{L('Every question has been explained. Sit the paper now to see how many you get right.', 'Chaque question a été expliquée. Composez l’épreuve maintenant pour voir combien vous en réussissez.')}</T>
                  <V c="w-full gap-space-xs pt-space-sm">
                    <Cta label={L('Sit the paper', 'Composer l’épreuve')} icon="timer" onPress={() => navigation.navigate('PastSit', { id: pack.id, version: pack.version })} />
                    <Cta variant="soft" icon={null} lead="arrow_back" h="h-11" label={L('Back to the paper', 'Retour à l’épreuve')} onPress={() => navigation.goBack()} />
                  </V>
                </V>
              )}

              {stage === 'lesson' && q && (
                <>
                  <V c="gap-space-xs">
                    <T style={{ color: '#02287b', fontSize: 15, fontWeight: '800' }}>{`${L('Question', 'Question')} ${q.label}`}</T>
                    {!!q.text && <T style={{ color: INK, fontSize: 17, lineHeight: 26 }}>{q.text}</T>}
                    {(q.parts || []).map((pt, i) => (
                      <V key={i} c="flex-row gap-space-xs">
                        <T style={{ color: INK, fontSize: 16, fontWeight: '700', minWidth: 30 }}>{`(${pt.label})`}</T>
                        <T style={{ color: INK, fontSize: 16, lineHeight: 24, flex: 1 }}>{pt.text}</T>
                      </V>
                    ))}
                  </V>

                  {!!q.diagram && <Diagram id={q.diagram} />}
                  {figure && <Image source={figure} style={{ width: '100%', aspectRatio: 1.4, maxWidth: '100%', borderRadius: 10 }} resizeMode="contain" />}
                  {pack.document && q.figure && (
                    <P c="self-start flex-row items-center gap-1.5 py-1" onPress={() => (halt(), navigation.navigate('PastRead', { id: pack.id, version: pack.version, doc: true }))} accessibilityRole="button">
                      <Ic n="image" s={18} c="primary-container" />
                      <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{`${L('See the figure on page', 'Voir la figure page')} ${q.page}`}</T>
                    </P>
                  )}

                  {q.kind === 'mcq' && (
                    <V c="gap-1.5">
                      {q.options.map((o, i) => {
                        const letter = optionLetter(o, i);
                        const right = answered && letter === q.key;
                        return (
                          <V key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: right ? RIGHT : '#e6e1d3', backgroundColor: right ? '#e3f4ec' : 'transparent' }}>
                            <V style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: right ? RIGHT : '#ece8dc' }}>
                              <T style={{ fontWeight: '800', color: right ? '#ffffff' : INK }}>{letter}</T>
                            </V>
                            <T style={{ color: INK, fontSize: 16, lineHeight: 22, flex: 1 }}>{optionText(o)}</T>
                            {right && <Ic n="check_circle" s={20} c="secondary" />}
                          </V>
                        );
                      })}
                    </V>
                  )}

                  {/* the working, written as it is said */}
                  {steps.map((s, k) => {
                    const at = stepAt(k);
                    if (at < 0 || part < at) return null;
                    const now = part === at && talking;
                    return (
                      <V key={k} style={{ flexDirection: 'row', gap: 10, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: now ? '#FBAC02' : '#d9d3c3' }}>
                        <V style={{ flex: 1 }}>{isLong(s.board) ? <WorkedText text={s.board} color={INK} /> : <T style={{ color: INK, fontSize: 16, lineHeight: 24 }}>{s.board}</T>}</V>
                      </V>
                    );
                  })}

                  {lesson.kinds.includes('held') && part >= lesson.kinds.indexOf('held') && (
                    <T style={{ color: '#5b6472', fontSize: 15, lineHeight: 22 }}>{L('The answer to this question is still being checked by our examiners.', 'La réponse à cette question est encore vérifiée par nos examinateurs.')}</T>
                  )}

                  {answered && (
                    <V style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 4 }}>
                      <Ic n="check_circle" s={22} c="secondary" fill />
                      <T style={{ color: RIGHT, fontSize: 17, fontWeight: '800', flex: 1, lineHeight: 24 }}>
                        {q.kind === 'mcq' && q.key ? `${L('Answer', 'Réponse')}: ${q.key}` : `${L('Answer', 'Réponse')}: ${q.solution?.answer || ''}`}
                      </T>
                    </V>
                  )}

                  {/* why the other options are wrong, one by one as they are said */}
                  {(q.solution?.others || []).some((w, k) => part >= whyAt(k)) && (
                    <V c="gap-space-xs">
                      <T style={{ color: '#5b6472', fontSize: 14, fontWeight: '800' }}>{L('Why not the others', 'Pourquoi pas les autres')}</T>
                      {(q.solution.others || []).map((w, k) => {
                        const at = whyAt(k);
                        if (at < 0 || part < at) return null;
                        const now = part === at && talking;
                        return (
                          <V key={w.letter} style={{ flexDirection: 'row', gap: 10, paddingLeft: 10, borderLeftWidth: 3, borderLeftColor: now ? '#FBAC02' : '#d9d3c3' }}>
                            <T style={{ color: '#b3261e', fontSize: 16, fontWeight: '800', minWidth: 18 }}>{w.letter}</T>
                            <T style={{ color: INK, fontSize: 16, lineHeight: 24, flex: 1 }}>{w.why}</T>
                          </V>
                        );
                      })}
                    </V>
                  )}
                </>
              )}
            </V>

            {/* the questions asked about this question, with their answers */}
            {stage === 'lesson' &&
              qa
                .filter((x) => x.qi === qi)
                .map((x, k) => (
                  <V key={k} c="gap-1 p-space-md rounded-2xl bg-surface-container-low">
                    <T c="font-label-md text-label-md text-on-surface-variant" style={{ fontWeight: '700' }}>{L('Your question', 'Votre question')}</T>
                    <T c="font-body-md text-body-md text-on-surface" style={{ fontWeight: '700', lineHeight: 22 }}>{x.q}</T>
                    <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 23 }}>{x.a}</T>
                  </V>
                ))}

            {asking && (
              <V c="gap-space-sm p-space-md rounded-2xl bg-surface-container-lowest border border-outline-variant">
                <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '800' }}>{L('Ask the teacher', 'Demander au professeur')}</T>
                <T c="font-body-sm text-body-sm text-on-surface-variant" style={{ lineHeight: 20 }}>{askedAt.current?.was ? L('The class waits. After the answer it carries on from where it stopped.', 'La classe attend. Après la réponse, elle reprend là où elle s’est arrêtée.') : L('Ask anything about this question.', 'Posez une question sur cette question.')}</T>
                <Input c="min-h-[90px] p-space-sm rounded-xl bg-surface-container-lowest border border-outline-variant font-body-md text-body-md text-on-surface" value={draft} onChangeText={setDraft} multiline textAlignVertical="top" maxLength={600} autoFocus placeholder={L('For example: why is it not B?', 'Par exemple : pourquoi pas B ?')} />
                <ErrorNote error={askError} />
                <V c="flex-row gap-space-xs">
                  <V c="flex-1">
                    <Cta variant="soft" icon={null} h="h-11" label={L('Cancel', 'Annuler')} onPress={cancelAsk} disabled={sending} />
                  </V>
                  <V c="flex-1">
                    <Cta variant="dark" icon={null} lead="send" h="h-11" label={L('Ask', 'Demander')} loading={sending} disabled={draft.trim().length < 2} onPress={sendAsk} />
                  </V>
                </V>
              </V>
            )}

            {answering && <T c="font-body-sm text-body-sm text-on-surface-variant text-center">{L('Answering your question...', 'Réponse à votre question...')}</T>}
            {stage === 'lesson' && !talking && !asking && (
              <T c="font-body-sm text-body-sm text-on-surface-variant text-center">{L('Paused. Press Play to carry on from here.', 'En pause. Touchez Lire pour continuer d’ici.')}</T>
            )}
            {stage === 'lesson' && qi > 0 && (
              <P c="self-center py-space-xs" onPress={() => move(0)} accessibilityRole="button">
                <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>{L('Start again from question 1', 'Recommencer à la question 1')}</T>
              </P>
            )}
          </>
        )}
      </V>
    </Screen>
  );
}
