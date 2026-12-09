// The tutor's memory of its explanations. Wherever the AI explains something
// part by part (a solution on the board, notes in the study chat, a lesson read
// by the teacher), it remembers how far it got: the part (a step, a paragraph)
// and the sentence within it. When the student cuts in with a question, the
// place is kept while the question is answered, then the explanation carries
// on from that sentence, the way a teacher takes a question and goes back to
// the board.
//
// The places are kept on the phone (three days), so they survive a second
// question, leaving the screen to ask the tutor, or closing the app. Each place
// also remembers the questions already asked during that explanation, so the AI
// does not repeat itself and can build on what it said.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'k8:explain:places';
const KEEP_MS = 3 * 24 * 3600_000;
const MAX = 40;
const MAX_ASKED = 6;

let places = {}; // key -> place
let saveTimer = null;
const loaded = AsyncStorage.getItem(KEY)
  .then((raw) => {
    const all = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    // the places read from the phone, unless newer ones were set meanwhile
    for (const [k, p] of Object.entries(all)) if (p && now - p.at < KEEP_MS && !places[k]) places[k] = p;
  })
  .catch(() => {});

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const kept = Object.values(places)
      .filter((p) => Date.now() - p.at < KEEP_MS)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX);
    places = Object.fromEntries(kept.map((p) => [p.key, p]));
    AsyncStorage.setItem(KEY, JSON.stringify(places)).catch(() => {});
  }, 300);
}

// Waits until the places kept on the phone are read (at most once).
export const memoryReady = () => loaded;

// place: { title, part, piece, count (parts), label ("step 3"), lang, ... }.
// Anything else given (a screen's own data) is kept with it.
export function remember(key, place) {
  const old = places[key];
  places[key] = { ...place, key, asked: place.asked || old?.asked || [], at: Date.now() };
  save();
  return places[key];
}

export function placeOf(key) {
  const p = places[key];
  if (!p || Date.now() - p.at > KEEP_MS) return null;
  return p;
}

export function forget(key) {
  if (!places[key]) return;
  delete places[key];
  save();
}

// A question asked (and its answer) during an explanation.
export function noteQuestion(key, question, answer) {
  const p = places[key];
  if (!p) return;
  p.asked = [...(p.asked || []), { q: String(question).slice(0, 400), a: String(answer || '').slice(0, 600), part: p.part }].slice(-MAX_ASKED);
  p.at = Date.now();
  save();
}

// Marks a place as waiting for an answer, so the screen it belongs to
// goes back to the explanation when the student returns from asking.
export function waitForAnswer(key, on = true) {
  const p = places[key];
  if (!p) return;
  p.waiting = on;
  p.at = Date.now();
  save();
}

// What the AI needs to know to answer a question asked in the middle of an
// explanation: what it was explaining, what it had already said, the sentence
// it stopped on, what was still to come, and the questions asked before.
// parts: the explanation's parts (text); labels: their names ("step 2").
export function contextFor({ title, parts = [], part = 0, sentence = '', labels = [], asked = [], lang = 'en' }) {
  const fr = lang === 'fr';
  const name = (i) => labels[i] || `${fr ? 'partie' : 'part'} ${i + 1}`;
  const cut = (t, n) => (String(t || '').length > n ? `${String(t).slice(0, n - 3)}...` : String(t || ''));
  const done = parts.slice(0, part).map((t, i) => `- ${name(i)}: ${cut(t, 260)}`);
  const next = parts.slice(part + 1, part + 4).map((t, i) => `- ${name(part + 1 + i)}: ${cut(t, 160)}`);
  const lines = [
    title ? `Explaining: ${cut(title, 300)}` : null,
    done.length ? `Already explained:\n${done.slice(-6).join('\n')}` : 'This was the start of the explanation.',
    parts[part] != null ? `Explaining now (${name(part)}): ${cut(parts[part], 600)}` : null,
    sentence ? `It stopped at this sentence: "${cut(sentence, 300)}"` : null,
    next.length ? `Still to come:\n${next.join('\n')}` : 'This was the last part.',
    asked.length ? `Questions already asked during this explanation:\n${asked.map((x) => `- Q: ${cut(x.q, 200)} A: ${cut(x.a, 240)}`).join('\n')}` : null,
  ];
  return lines.filter(Boolean).join('\n').slice(0, 3000);
}

// What is said when going back, naming the place: "Good. Back to step 3."
export function backTo(label, lang = 'en') {
  const fr = lang === 'fr';
  if (!label) return fr ? 'Bien. Revenons là où nous en étions.' : 'Good. Now, back to where we were.';
  return fr ? `Bien. Revenons à ${label}.` : `Good. Now, back to ${label}.`;
}

// The name of a part of a solution: a step, then the answer.
export function stepLabels(nSteps, lang = 'en') {
  const fr = lang === 'fr';
  return [...Array.from({ length: nSteps }, (_, i) => (fr ? `l’étape ${i + 1}` : `step ${i + 1}`)), fr ? 'la réponse' : 'the answer'];
}
