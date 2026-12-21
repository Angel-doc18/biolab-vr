import { useEffect, useMemo, useRef, useState } from 'react';
import { askUpgrade, isLocked } from '../../lib/access';
import { Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Speech from '../../lib/voice';
import { Ic, P, T, V } from '../../ui/kit';
import { Screen, StackHeader, useToast } from '../../ui/chrome';
import ListenButton from '../../ui/ListenButton';
import { Diagram } from '../../diagrams';
import { useApp } from '../../state/store';
import { useL, useLang } from '../../i18n';
import { lessonById, lessonNumber, lessonsFor, plain } from '../../data/lessons';
import { unitById } from '../../data/units';
import { lessonLocked } from '../../data/plan';
import { lessonQuiz } from '../../lib/lessonQuiz';
import { useNarrator } from '../../lib/narrator';
import { backTo, forget, placeOf, remember } from '../../lib/explainMemory';
import { calmMotion } from '../../lib/device';
import { fetchExplanation, segmentsOf } from '../../lib/explain';
import { lessonTeaching } from '../../lib/teach';

// Body text with **key terms** in bold and *scientific names* in italics. A lone
// * with spaces round it (C * 9) stays a multiplication sign.
const ITALIC = /\*([^\s*](?:[^*]*[^\s*])?)\*/;
function Rich({ text, c = 'font-body-lg text-body-lg text-on-surface' }) {
  const italics = (s, k) =>
    s.split(ITALIC).map((b, j) =>
      j % 2 ? (
        <T key={`${k}-${j}`} c={c} style={{ fontStyle: 'italic' }}>
          {b}
        </T>
      ) : (
        b
      )
    );
  const parts = text.split('**');
  return (
    <T c={c} style={{ lineHeight: 27 }}>
      {parts.map((s, i) =>
        i % 2 ? (
          <T key={i} c={c} style={{ fontWeight: '700' }}>
            {italics(s, i)}
          </T>
        ) : (
          italics(s, i)
        )
      )}
    </T>
  );
}

// A paragraph may hold a short list: an opening line, then one "- item" per line.
function Paragraph({ text }) {
  const lines = String(text).split('\n');
  if (lines.length === 1) return <Rich text={text} />;
  return (
    <V c="gap-1">
      {lines.map((line, i) =>
        line.startsWith('- ') ? (
          <V key={i} c="flex-row gap-space-xs pl-1">
            <T c="font-body-lg text-body-lg text-secondary" style={{ lineHeight: 27 }}>
              •
            </T>
            <V c="flex-1">
              <Rich text={line.slice(2)} />
            </V>
          </V>
        ) : (
          <Rich key={i} text={line} />
        )
      )}
    </V>
  );
}

// The teacher's pointer beside the paragraph or worked example being taught: an
// arrow in the margin that nudges towards the text.
function PointerMark() {
  const [nudge] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (calmMotion()) return undefined; // the arrow stays still on entry-level phones
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(nudge, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(nudge, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [nudge]);
  const translateX = nudge.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -24, top: 6, transform: [{ translateX }] }}>
      <Ic n="arrow_right_alt" s={24} c="secondary" />
    </Animated.View>
  );
}

// The questions at the end of the lesson: each is answered in place, with the
// right answer and its explanation shown at once, then the score.
function LessonQuiz({ lesson, L }) {
  const { answer, finishQuiz } = useApp();
  const key = `lesson-${lesson.id}`;
  const [round, setRound] = useState(0);
  // `round` reshuffles the options when the questions are tried again.
  const items = useMemo(
    () => lessonQuiz(lesson).map((q) => ({ ...q, options: q.a.map((t, i) => ({ t, ok: i === 0 })).sort(() => Math.random() - 0.5) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lesson, round]
  );
  const [picks, setPicks] = useState({});
  const answered = Object.keys(picks).length;
  const correct = Object.entries(picks).filter(([i, p]) => items[i].options[p].ok).length;
  const finished = answered === items.length;
  useEffect(() => {
    if (finished) finishQuiz(key, items.length);
  }, [finished, finishQuiz, key, items.length]);

  return (
    <V c="gap-space-md">
      <V c="gap-0.5">
        <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
          {L('Questions on this lesson', 'Questions sur cette leçon')}
        </T>
        <T c="font-body-sm text-body-sm text-on-surface-variant">
          {items.length} {L('multiple-choice questions. Choose an answer to see if it is right and why.', 'questions à choix multiples. Choisissez une réponse pour voir si elle est juste et pourquoi.')}
        </T>
      </V>
      {items.map((q, qi) => {
        const pick = picks[qi];
        const reveal = pick != null;
        return (
          <V key={`${round}-${qi}`} c="gap-2">
            <T c="font-body-md text-body-md text-on-surface" style={{ fontWeight: '600', lineHeight: 22 }}>
              {qi + 1}. {q.q}
            </T>
            {q.options.map((o, i) => {
              const chosen = pick === i;
              const style = !reveal
                ? 'bg-surface-container-lowest border border-outline-variant'
                : o.ok
                ? 'bg-secondary-container/60 border border-secondary'
                : chosen
                ? 'bg-error-container border border-error'
                : 'bg-surface-container-lowest border border-outline-variant opacity-60';
              return (
                <P
                  key={i}
                  c={`w-full p-3 rounded-lg flex-row items-center justify-between gap-2 ${style}`}
                  disabled={reveal}
                  scale={0.99}
                  onPress={() => {
                    if (isLocked()) return askUpgrade('quiz');
                    setPicks((x) => ({ ...x, [qi]: i }));
                    answer(key, qi, o.ok, i);
                  }}
                >
                  <T c="font-body-md text-body-md text-on-surface flex-1">
                    {String.fromCharCode(65 + i)}. {o.t}
                  </T>
                  {reveal && (chosen || o.ok) && <Ic n={o.ok ? 'check' : 'close'} s={20} c={o.ok ? 'secondary' : 'error'} />}
                </P>
              );
            })}
            {reveal && (
              <T c="font-body-sm text-body-sm text-on-surface" style={{ lineHeight: 20 }}>
                <T c="font-body-sm text-body-sm text-on-surface" style={{ fontWeight: '700' }}>
                  {q.options[pick].ok ? L('Correct. ', 'Correct. ') : `${L('Not quite. The answer is', 'Pas tout à fait. La réponse est')} ${q.a[0]}. `}
                </T>
                {q.why}
              </T>
            )}
          </V>
        );
      })}
      {finished && (
        <V c="p-space-md rounded-xl bg-surface-container-low gap-space-xs">
          <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
            {L(`You got ${correct} of ${items.length} right.`, `Vous avez ${correct} bonnes réponses sur ${items.length}.`)}
          </T>
          <T c="font-body-sm text-body-sm text-on-surface-variant">
            {correct === items.length
              ? L('Well done. You are ready for the next lesson.', 'Bravo. Vous êtes prêt pour la leçon suivante.')
              : L('Read the parts of the lesson you missed again, then try the questions once more.', 'Relisez les parties manquées, puis refaites les questions.')}
          </T>
          {correct < items.length && (
            <P c="self-start py-1" onPress={() => { setPicks({}); setRound((r) => r + 1); }} hitSlop={8}>
              <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                {L('Try the questions again', 'Refaire les questions')}
              </T>
            </P>
          )}
        </V>
      )}
    </V>
  );
}

export default function Lesson({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { pro, progress, completeLesson, toggleBookmark, user } = useApp();
  const L = useL();
  const lang = useLang();
  const lesson = lessonById(route.params?.lessonId) || lessonsFor('cell')[0];
  // A shared lesson is read inside the unit it was opened from.
  const unit = unitById(route.params?.unitId) || unitById(lesson.unit);
  const siblings = lessonsFor(unit.id);
  const idx = siblings.indexOf(lesson);
  const nextLesson = siblings[idx + 1];
  const done = !!progress.lessons[lesson.id];
  const saved = !!progress.bookmarks?.[lesson.id];
  // A lesson without its own figure shows its topic's diagram.
  const figures = [].concat(lesson.figure || unit.diagram || []);
  const [toast, showToast] = useToast();

  // The teacher: the tutor teaches the lesson out loud, paragraph by paragraph and
  // example by example, in simpler words with examples, at the student's class.
  // The part being taught is highlighted and the teacher's words appear under it.
  const voice = useNarrator(lang);
  const [taught, setTaught] = useState(null); // { intro, items, summary }
  const [teachBusy, setTeachBusy] = useState(false);
  const [teachNote, setTeachNote] = useState(null);
  const [segs, setSegs] = useState([]);
  const resumeAt = useRef(0);
  // the sentence the teacher stopped on (paused, or a question asked)
  const resumeSpot = useRef(null);
  const placeKey = `lesson:${lesson.id}`;
  const nBody = lesson.body.length;
  // The same request the offline download makes, so they share one kept copy.
  const teaching = useMemo(() => lessonTeaching(lesson), [lesson]);
  const parts = teaching.items;
  const teachContext = teaching.context;
  const seg = voice.index >= 0 ? segs[voice.index] : null;
  // Follow the part being taught (or read) so it stays on screen.
  const scrollRef = useRef(null);
  const layoutY = useRef({ body: 0, examples: 0, figures: 0, para: [], example: [], figure: [] });
  const followAt = seg?.at ?? null;
  const teacherSays = (at) =>
    seg && seg.at === at ? (
      <V c="mt-space-xs p-space-sm rounded-lg bg-surface-container-low border-l-4 border-primary-container gap-0.5">
        <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
          {L('Your teacher', 'Votre professeur')}
        </T>
        <T c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
          {seg.text}
        </T>
      </V>
    ) : null;

  // After the lesson the teacher goes straight on to the diagram under it, in
  // the same voice, and then to the next diagram if there is one. Anything the
  // student starts or stops in the meantime ends the chain.
  const figRefs = useRef([]);
  const chain = useRef(0);
  const explainFigures = (k, session) => {
    const fig = figRefs.current[k];
    if (!fig) return;
    const mine = chain.current;
    const y = layoutY.current;
    scrollRef.current?.scrollTo({ y: Math.max(0, y.figures + (y.figure[k] || 0) - 80), animated: true });
    fig.explain({
      session,
      still: () => mine === chain.current,
      after: () => figRefs.current[k + 1]?.firstText(),
      onEnd: () => mine === chain.current && explainFigures(k + 1, session),
    });
  };

  const teach = async () => {
    chain.current += 1;
    if (voice.playing) {
      const w = voice.where();
      resumeAt.current = voice.index;
      resumeSpot.current = w && w.index === voice.index ? w : null;
      voice.stop();
      return;
    }
    if (playRef.current) {
      playRef.current = false;
      setPlaying(false);
    }
    let e = taught;
    if (!e) {
      setTeachBusy(true);
      setTeachNote(null);
      try {
        e = await fetchExplanation({ kind: 'lesson', subject: unit.subject, title: lesson.title, items: parts, context: teachContext, lang, className: user?.className });
        setTaught(e);
      } catch {
        setTeachNote(L('The teacher needs a connection the first time. Reading the notes for now.', 'Le professeur a besoin d’une connexion la première fois. Lecture des notes pour l’instant.'));
      } finally {
        setTeachBusy(false);
      }
    }
    if (!e) {
      toggle();
      return;
    }
    const list = segmentsOf(e);
    setSegs(list);
    figRefs.current[0]?.prime();
    const mine = chain.current;
    const from = resumeAt.current < list.length ? resumeAt.current : 0;
    const at = resumeSpot.current && resumeSpot.current.index === from ? resumeSpot.current : null;
    resumeSpot.current = null;
    forget(placeKey);
    const session = voice.play(list, {
      from,
      fromPiece: at?.piece || 0,
      quickFirst: at ? at.quick : undefined,
      after: () => figRefs.current[0]?.firstText(),
      onEnd: () => {
        resumeAt.current = 0;
        resumeSpot.current = null;
        if (mine === chain.current) explainFigures(0, session);
      },
    });
  };

  // A question in the middle of the lesson: the teacher stops, the place is
  // kept (the part and the sentence), the tutor gets the question with what
  // the teacher was saying, and when the student comes back the teacher says
  // so and carries on from that sentence.
  const askNow = () => {
    const w = voice.where();
    let during = '';
    if (voice.playing && w) {
      chain.current += 1;
      resumeAt.current = w.index;
      resumeSpot.current = w;
      during = Speech.piecesOf(segs[w.index]?.text || '', { lang, quick: w.quick })[w.piece] || '';
      remember(placeKey, { ...w, asked: [] });
      voice.stop();
    }
    navigation.navigate('Tutor', { lessonId: lesson.id, unitId: unit.id, subject: unit.subject, ...(during ? { during } : {}) });
  };
  useEffect(
    () =>
      navigation.addListener('focus', () => {
        const p = placeOf(placeKey);
        if (!p || Date.now() - p.at > 30 * 60_000 || !taught) return;
        forget(placeKey);
        const go = () => teach();
        Speech.speak(backTo(L('the lesson', 'la leçon'), lang), { lang, onDone: go, onError: go });
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navigation, taught, placeKey]
  );

  // Reading the notes word for word, paragraph by paragraph, for students who
  // want that (and when the teacher is not available).
  const script = useMemo(
    () => [lesson.title, ...lesson.body.map(plain), ...(lesson.examples || []).map((e) => `Worked example. ${plain(e.q)} ${e.steps.map(plain).join('. ')}.`), `Exam tip. ${plain(lesson.tip)}`],
    [lesson]
  );
  const [playing, setPlaying] = useState(false);
  const [para, setPara] = useState(0);
  const playRef = useRef(false);
  // The paragraph (or worked example) to keep on screen: the one the teacher is
  // on, or the one being read word for word.
  const readingAt = playing && para >= 1 && para <= nBody ? para - 1 : null;
  const showAt = followAt ?? readingAt;
  useEffect(() => {
    if (showAt == null) return;
    const y = layoutY.current;
    const top = showAt < nBody ? y.body + (y.para[showAt] || 0) : y.examples + (y.example[showAt - nBody] || 0);
    scrollRef.current?.scrollTo({ y: Math.max(0, top - 80), animated: true });
  }, [showAt, nBody]);
  const started = useRef(Date.now());
  // One voice for the whole reading of the lesson.
  const readSession = useRef(null);

  const speakFrom = (i) => {
    if (i >= script.length) {
      playRef.current = false;
      setPlaying(false);
      setPara(0);
      explainFigures(0, readSession.current);
      return;
    }
    setPara(i);
    Speech.speak(script[i], {
      language: 'en-GB',
      rate: 0.92,
      session: readSession.current,
      next: i + 1 < script.length ? script[i + 1] : figRefs.current[0]?.firstText(),
      onDone: () => playRef.current && speakFrom(i + 1),
      onError: () => {
        playRef.current = false;
        setPlaying(false);
      },
    });
  };
  const toggle = () => {
    chain.current += 1;
    if (playRef.current) {
      playRef.current = false;
      setPlaying(false);
      Speech.stop();
    } else {
      if (voice.playing) voice.stop();
      playRef.current = true;
      setPlaying(true);
      readSession.current = Speech.voiceSession();
      figRefs.current[0]?.prime();
      speakFrom(para);
    }
  };
  useEffect(
    () => () => {
      playRef.current = false;
      Speech.stop();
    },
    []
  );
  useEffect(() => {
    if (lessonLocked(unit.id, idx, pro)) navigation.replace('Paywall');
  }, [unit.id, idx, pro, navigation]);

  const complete = () => {
    const minutes = Math.max(1, Math.min(lesson.minutes * 2, Math.round((Date.now() - started.current) / 60000)));
    completeLesson(lesson.id, minutes);
    showToast(done ? L('Marked as revised again', 'Marquée comme révisée') : L('Lesson marked as read', 'Leçon marquée comme lue'));
  };

  const goNext = () =>
    nextLesson ? navigation.replace(lessonLocked(unit.id, idx + 1, pro) ? 'Paywall' : 'Lesson', { lessonId: nextLesson.id, unitId: unit.id }) : navigation.replace('Quiz', { unitId: unit.id });

  return (
    <V c="flex-1">
      <Screen
        header={
          <StackHeader
            title={`${L('Lesson', 'Leçon')} ${lessonNumber(unit.id, lesson)}`}
            subtitle={unit.short}
            subtitleColor="on-surface-variant"
            avatar={false}
            right={
              <P c="w-11 h-11 items-center justify-center rounded-full" onPress={() => toggleBookmark(lesson.id)} accessibilityLabel={saved ? 'Remove bookmark' : 'Bookmark'}>
                <Ic n={saved ? 'bookmark' : 'bookmark_border'} s={22} c="on-surface" fill={saved} />
              </P>
            }
          />
        }
        contentStyle={{ paddingBottom: insets.bottom + 90 }}
        scrollRef={scrollRef}
      >
        <V c="pb-6 gap-space-lg pt-space-md">
          <V c="gap-space-xs">
            <T c="font-headline-lg text-headline-lg text-on-surface" style={{ lineHeight: 32 }}>
              {lesson.title}
            </T>
            <T c="font-body-sm text-body-sm text-on-surface-variant">
              {lesson.minutes} min, {lesson.paper}
            </T>
          </V>

          <V c="gap-space-xs">
            <ListenButton
              label={L('Listen to the lesson', 'Écouter la leçon')}
              sub={L('Each paragraph explained in simple words, with examples', 'Chaque paragraphe expliqué simplement, avec des exemples')}
              stopLabel={L('Pause', 'Pause')}
              busyLabel={L('Preparing the lesson', 'Préparation de la leçon')}
              playing={voice.playing}
              busy={teachBusy}
              onPress={teach}
            />
            {!!teachNote && <T c="font-body-sm text-body-sm text-on-surface-variant">{teachNote}</T>}
            <P c="self-start py-1" onPress={toggle} hitSlop={8}>
              <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                {playing ? L('Stop reading the notes', 'Arrêter la lecture des notes') : L('Or read the notes aloud, word for word', 'Ou lire les notes à voix haute, mot à mot')}
              </T>
            </P>
            {teacherSays(null)}
          </V>

          {lang === 'fr' && (
            <T c="font-body-sm text-body-sm text-on-surface-variant">Les leçons sont en anglais, comme l’examen du GCE. Vous pouvez poser vos questions au tuteur en français.</T>
          )}

          <V c="gap-4" onLayout={(e) => (layoutY.current.body = e.nativeEvent.layout.y)}>
            {lesson.body.map((p, i) => (
              <V
                key={i}
                c={(playing && para === i + 1) || seg?.at === i ? 'p-space-sm rounded-lg bg-surface-container-low border-l-4 border-secondary' : ''}
                onLayout={(e) => (layoutY.current.para[i] = e.nativeEvent.layout.y)}
              >
                {((playing && para === i + 1) || seg?.at === i) && <PointerMark />}
                <Paragraph text={p} />
                {teacherSays(i)}
              </V>
            ))}
          </V>

          {!!figures.length && (
            <V c="gap-space-xs" onLayout={(e) => (layoutY.current.figures = e.nativeEvent.layout.y)}>
              {figures.map((id, k) => (
                <V
                  key={id}
                  c="rounded-xl overflow-hidden bg-surface-container-lowest border border-surface-container p-space-sm"
                  onLayout={(e) => (layoutY.current.figure[k] = e.nativeEvent.layout.y)}
                >
                  <Diagram
                    ref={(r) => {
                      figRefs.current[k] = r;
                    }}
                    id={id} maxHeight={360} explain subject={unit.subject} />
                </V>
              ))}
            </V>
          )}

          {!!lesson.examples?.length && (
            <V c="gap-space-sm" onLayout={(e) => (layoutY.current.examples = e.nativeEvent.layout.y)}>
              <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
                {lesson.examples.length === 1 ? L('Worked example', 'Exemple corrigé') : L('Worked examples', 'Exemples corrigés')}
              </T>
              {lesson.examples.map((e, i) => (
                <V
                  key={i}
                  c={`p-space-md rounded-xl bg-surface-container-lowest border gap-space-xs ${seg?.at === nBody + i ? 'border-secondary' : 'border-surface-container'}`}
                  onLayout={(ev) => (layoutY.current.example[i] = ev.nativeEvent.layout.y)}
                >
                  {seg?.at === nBody + i && <PointerMark />}
                  <Rich text={e.q} c="font-body-md text-body-md text-on-surface" />
                  {e.steps.map((st, j) => (
                    <V key={j} c="flex-row gap-space-xs">
                      <T c="font-label-lg text-label-lg text-secondary" style={{ fontWeight: '700', minWidth: 18 }}>
                        {j + 1}.
                      </T>
                      <V c="flex-1">
                        <Rich text={st} c="font-body-md text-body-md text-on-surface" />
                      </V>
                    </V>
                  ))}
                  {teacherSays(nBody + i)}
                </V>
              ))}
            </V>
          )}

          <V c="p-space-md rounded-xl bg-surface-container-low gap-1">
            <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
              {L('Exam tip', 'Conseil pour l’examen')}
            </T>
            <Rich text={lesson.tip} c="font-body-md text-body-md text-on-surface" />
          </V>

          <V c="gap-space-xs">
            <T c="font-headline-sm text-headline-sm text-on-surface" style={{ fontWeight: '700' }}>
              {L('Key terms', 'Mots clés')}
            </T>
            {lesson.terms.map(([term, def]) => (
              <T key={term} c="font-body-md text-body-md text-on-surface" style={{ lineHeight: 22 }}>
                <T c="font-body-md text-body-md text-on-surface" style={{ fontWeight: '700' }}>
                  {term}:
                </T>{' '}
                {def}
              </T>
            ))}
          </V>

          <LessonQuiz key={lesson.id} lesson={lesson} L={L} />

          <P c="rounded-xl bg-surface-container-low p-space-md flex-row items-center gap-space-sm" onPress={() => navigation.navigate('Workspace', { lessonId: lesson.id, unitId: unit.id, subject: unit.subject })} scale={0.99}>
            <V c="flex-1 gap-0.5">
              <T c="font-label-lg text-label-lg text-on-surface" style={{ fontWeight: '700' }}>
                {L('Solve questions on the board', 'Résoudre des questions au tableau')}
              </T>
              <T c="font-body-sm text-body-sm text-on-surface-variant">
                {L('The tutor works through a question from this lesson, or your own, step by step and explains each step aloud.', 'Le tuteur résout une question de cette leçon, ou la vôtre, étape par étape et explique chaque étape à voix haute.')}
              </T>
            </V>
            <Ic n="co_present" s={24} c="primary-container" />
          </P>

          <P c="self-start py-1" onPress={askNow} hitSlop={8}>
            <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
              {L('Ask the tutor about this lesson', 'Poser une question au tuteur')}
            </T>
          </P>
        </V>
      </Screen>

      <V c="absolute left-0 right-0 bottom-0 bg-surface-container-lowest border-t border-surface-container" style={{ paddingBottom: insets.bottom }}>
        <V c="h-16 px-margin flex-row items-center gap-space-sm">
          <P
            c="h-11 pl-1.5 pr-3 rounded-lg bg-secondary flex-row items-center gap-2"
            onPress={playing ? toggle : teach}
            disabled={teachBusy}
            accessibilityLabel={voice.playing || playing ? L('Pause', 'Mettre en pause') : L('Listen: your teacher explains this lesson', 'Écouter : votre professeur explique cette leçon')}
          >
            <V c="w-8 h-8 rounded-full bg-surface-container-lowest items-center justify-center">
              <Ic n={voice.playing || playing ? 'pause' : 'volume_up'} s={20} c="secondary" fill />
            </V>
            <T c="font-label-md text-label-md text-on-primary" style={{ fontWeight: '700' }}>
              {teachBusy ? L('Preparing', 'Préparation') : voice.playing || playing ? L('Pause', 'Pause') : L('Listen', 'Écouter')}
            </T>
          </P>
          {voice.playing && (
            <P c="h-11 px-3 rounded-lg bg-surface-container flex-row items-center gap-1.5" onPress={askNow} accessibilityRole="button" accessibilityLabel={L('Ask a question: the teacher waits, then carries on', 'Poser une question : le professeur attend, puis reprend')}>
              <Ic n="help" s={20} c="primary-container" />
              <T c="font-label-md text-label-md text-primary-container" style={{ fontWeight: '700' }}>
                {L('Ask', 'Question')}
              </T>
            </P>
          )}
          {done ? (
            <P c="flex-1 h-11 rounded-lg bg-primary-container items-center justify-center" onPress={goNext}>
              <T c="font-label-lg text-label-lg text-on-primary" style={{ fontWeight: '700' }}>
                {nextLesson ? L('Next lesson', 'Leçon suivante') : L('Topic quiz', 'Quiz du thème')}
              </T>
            </P>
          ) : (
            <P c="flex-1 h-11 rounded-lg bg-primary-container items-center justify-center" onPress={complete}>
              <T c="font-label-lg text-label-lg text-on-primary" style={{ fontWeight: '700' }}>
                {L('Mark as read', 'Marquer comme lue')}
              </T>
            </P>
          )}
        </V>
      </V>
      {toast}
    </V>
  );
}
