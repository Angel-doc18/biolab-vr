// The study space's voice: one explanation at a time, spoken part by part
// (a solution's steps on the board, the paragraphs of an answer), which can be
// paused, replayed from a step or interrupted with a question.
//
// The tutor remembers where it stopped: the part (a step) and the sentence in
// it. When the student cuts in (on a call, or by typing a question), the place
// is kept (see explainMemory: on the phone, so it survives leaving the chat or
// a second question). The AI answers, says so ("Good. Now, back to step 3."),
// repeats the sentence it was cut on and carries on from there, like a teacher
// who takes a question in the middle of the board work. With the sound off (or
// when no voice can play), the parts still follow one another at reading
// speed, so the board is written all the same.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { piecesOf, speak, stop as stopVoice, voiceSession } from './voice';
import { backTo, contextFor, forget, memoryReady, noteQuestion, placeOf, remember } from './explainMemory';

const listeners = new Set();
let current = null; // { id, parts, labels, title, index, piece, quick, lang, playing }
let paused = null; // the explanation that was interrupted, to go back to
// older explanations cut into before it (a question during the answer to a
// question, a new task in the middle of one): gone back to in turn, the most
// recent first, once the one in front is finished
const older = [];
let turn = 0;
let timer = null;
let sound = true;
const SOUND_KEY = 'k8:study:sound';
AsyncStorage.getItem(SOUND_KEY)
  .then((v) => {
    if (v === '0') {
      sound = false;
      emit();
    }
  })
  .catch(() => {});

const keyOf = (id) => `talk:${id}`;

// About how long it takes to read a part (when it is not spoken).
export const readTime = (t) => Math.min(9000, Math.max(2500, String(t || '').length * 55));

const snapshot = () => ({
  id: current?.id || null,
  index: current?.index ?? -1,
  playing: !!current?.playing,
  pausedId: paused?.id || null,
  pausedIndex: paused?.index ?? -1,
  pausedLabel: paused ? labelOf(paused) : null,
  pausedTitle: paused?.title || null,
  sound,
});
function emit() {
  listeners.forEach((fn) => fn(snapshot()));
}
// A listener gets the state at once: a message shown just after its
// explanation started still knows it is being explained.
export function subscribe(fn) {
  listeners.add(fn);
  fn(snapshot());
  return () => listeners.delete(fn);
}

export const soundOn = () => sound;
export function setSound(on) {
  sound = !!on;
  AsyncStorage.setItem(SOUND_KEY, sound ? '1' : '0').catch(() => {});
  emit();
}

// What a place is called when going back to it ("step 3"), or nothing when
// the explanation has a single part.
function labelOf(p) {
  if (p.labels?.[p.index]) return p.labels[p.index];
  return null;
}

// The explanation's place, kept on the phone.
function keep(p) {
  if (paused && paused.id !== p.id) {
    older.push(paused);
    if (older.length > 4) older.shift();
  }
  paused = { id: p.id, parts: p.parts, labels: p.labels, title: p.title, kind: p.kind, index: p.index, piece: p.piece || 0, quick: !!p.quick, lang: p.lang, voice: p.voice };
  remember(keyOf(p.id), paused);
}

// from: the part to start at; piece: the sentence in it; quick: how the first
// part is cut into sentences (as it was when the place was kept).
function play(ex, from, piece = 0, quickFirst = true) {
  turn += 1;
  clearTimeout(timer);
  const mine = turn;
  const session = voiceSession();
  current = { ...ex, index: from, piece, playing: true };
  emit();
  const go = (i, at = 0) => {
    if (mine !== turn) return;
    clearTimeout(timer);
    if (i >= ex.parts.length) {
      current = null;
      forget(keyOf(ex.id)); // explained to the end: nothing to go back to
      if (!paused && older.length) paused = older.pop(); // the one cut into before it is next
      emit();
      ex.onEnd?.();
      return;
    }
    if (!ex.parts[i]) return go(i + 1); // nothing to say for this part
    const quick = i === from ? quickFirst : false;
    current = { ...current, index: i, piece: at, quick };
    emit();
    const text = ex.parts[i];
    if (!(ex.voice ?? sound)) {
      timer = setTimeout(() => go(i + 1), readTime(text));
      return;
    }
    // Moves on once: when the voice finishes, or (if it fails or never reports
    // back) after about the time it takes to read the part.
    const started = Date.now();
    let moved = false;
    const move = (ms) => {
      if (moved || mine !== turn) return;
      moved = true;
      clearTimeout(timer);
      timer = setTimeout(() => go(i + 1), ms);
    };
    timer = setTimeout(() => move(0), Math.max(15000, text.length * 120));
    speak(text, {
      lang: ex.lang,
      session,
      quick,
      fromPiece: at,
      // the sentence being said, so a cut lands on it (no new render for it)
      onPiece: (k) => {
        if (mine === turn && current) current.piece = k;
      },
      next: ex.parts[i + 1],
      // a voice that "finishes" far sooner than the words could be said did
      // not really play (blocked or failed quietly): the part stays up for
      // about the time it takes to read it
      onDone: () => {
        const spent = Date.now() - started;
        move(spent < readTime(text) * 0.4 ? readTime(text) - spent : 350);
      },
      onError: () => move(Math.max(0, readTime(text) - (Date.now() - started))),
    });
  };
  go(from, piece);
}

// parts: what to say, in order (e.g. each step, then the answer); from: the
// part to start at (a step tapped on the board); voice: true to speak whatever
// the Sound setting (on a call); title, labels ("step 1", ...) and kind name
// the explanation and its parts when going back to them.
export function explain(id, parts, { lang = 'en', onEnd, from = 0, voice, title, labels, kind } = {}) {
  if (paused?.id === id) paused = null;
  forget(keyOf(id)); // started again: an older place in it is replaced
  play({ id, parts, lang, onEnd, voice, title, labels, kind }, Math.max(0, Math.min(from, parts.length - 1)));
}

// Stops the voice. The place of an explanation that was interrupted is still
// kept on the phone (to go back to later), unless forgetting is asked.
export function stopTalking({ forgetPlace = false } = {}) {
  turn += 1;
  clearTimeout(timer);
  stopVoice();
  current = null;
  if (forgetPlace && paused) forget(keyOf(paused.id));
  paused = null;
  older.length = 0;
  emit();
}

// The person cuts in (starts speaking, or sends a question): stop at once,
// remembering where we were. Returns the place, or the one already kept.
export function interrupt() {
  if (current?.playing && current.parts && current.id !== 'reply') keep(current);
  turn += 1;
  clearTimeout(timer);
  stopVoice();
  current = null;
  emit();
  return paused;
}

export const isTalking = () => !!current?.playing;

// Where the interrupted explanation stopped, or null.
export const pausedNow = () => (paused ? { ...paused, label: labelOf(paused) } : null);

// The sentence the explanation stopped on.
export function sentenceOf(p) {
  const text = p?.parts?.[p.index];
  if (!text) return '';
  const pieces = piecesOf(text, { lang: p.lang, quick: p.quick });
  return pieces[Math.min(p.piece || 0, pieces.length - 1)] || '';
}

// What the AI is told about the explanation a question was asked in.
export function contextOfPaused(p = paused) {
  if (!p) return undefined;
  const asked = placeOf(keyOf(p.id))?.asked || [];
  return contextFor({ title: p.title, parts: p.parts, part: p.index, sentence: sentenceOf(p), labels: p.labels, asked, lang: p.lang });
}

// Back to the interrupted explanation, from the sentence it stopped on,
// saying so first.
export function resume({ voice, onEnd, say = true } = {}) {
  const back = paused;
  if (!back) return false;
  turn += 1;
  clearTimeout(timer);
  stopVoice();
  const mine = turn;
  const ex = { ...back, voice: voice ?? back.voice, onEnd };
  const go = () => mine === turn && play(ex, back.index, back.piece || 0, back.quick);
  paused = null;
  current = { ...back, playing: true }; // cut into while saying so: the same place is kept
  emit();
  if (say && (ex.voice ?? sound)) speak(backTo(labelOf(back), back.lang), { lang: back.lang, onDone: go, onError: go });
  else go();
  return true;
}

// Not going back: the place is dropped.
// all: false drops only the one in front (an older one becomes the place to go back to).
export function dismissPaused({ all = true } = {}) {
  if (paused) forget(keyOf(paused.id));
  if (all) {
    older.forEach((p) => forget(keyOf(p.id)));
    older.length = 0;
  }
  paused = all ? null : older.pop() || null;
  emit();
}

// "Stop", "never mind", "let's move on": the person does not want to go back.
export const dropsPlace = (t) => /^\s*(stop|forget (it|that)|never ?mind|leave it|skip( it)?|move on|let'?s move on|no more|that'?s (enough|all)|arr[êe]te|laisse|passons|oublie|c'?est bon)\b/i.test(String(t || ''));

// The AI's answer to a question asked in the middle, read aloud; then back to
// the interrupted explanation, from the sentence it was on (or onEnd if there
// is none). question: what was asked, remembered with the explanation so a
// later answer can build on it. back: false to stay on the answer (the place
// is kept, to go back to with a tap).
export function reply(text, { lang = 'en', onEnd, voice, question, back = true } = {}) {
  turn += 1;
  clearTimeout(timer);
  stopVoice();
  const mine = turn;
  if (paused && question) noteQuestion(keyOf(paused.id), question, text);
  current = { id: 'reply', playing: true, index: -1 };
  emit();
  const after = () => {
    if (mine !== turn) return;
    current = null;
    emit();
    if (back && paused) resume({ voice, onEnd });
    else onEnd?.(); // nothing to go back to (or the person goes back by tapping)
  };
  if (!(voice ?? sound)) {
    timer = setTimeout(after, back ? readTime(text) : 0);
    return;
  }
  speak(text, { lang, quick: true, onDone: after, onError: after });
}

// Opening a chat: the explanation interrupted in it last time (kept on the
// phone), if any, to go back to. ids: the chat's messages.
export async function restorePaused(ids) {
  await memoryReady();
  if (current?.playing) return null;
  let best = null;
  for (const id of ids) {
    const p = placeOf(keyOf(id));
    if (p && (!best || p.at > best.at)) best = p;
  }
  paused = best ? { ...best } : null;
  emit();
  return paused;
}

// Leaving a chat: the voice stops; an explanation being given is kept (to go
// back to when the chat is opened again), and no longer offered here.
export function setAside() {
  interrupt();
  paused = null;
  older.length = 0;
  emit();
}
