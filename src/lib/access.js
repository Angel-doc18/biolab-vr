// What a student can still do once the free month has ended without payment
// (owner and boss, 2026-12-21). Read every lesson, diagram and 3D model, read
// the GCE papers, and answer practice papers; but the tutor does not explain,
// the AI does not answer, quizzes cannot be answered, and a paper's score and
// corrections stay hidden. Each of those opens the upgrade popup instead of
// a wall. The server refuses the same things on its side.
let locked = false;
const listeners = new Set();
const watchers = new Set();

export const isLocked = () => locked;
export function setLocked(on) {
  if (locked === !!on) return;
  locked = !!on;
  watchers.forEach((fn) => fn(locked));
}
export function onLockChange(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

// feature: 'quiz' | 'score' | 'explain' | 'ask' | 'solution' | 'mark' | 'generic'
export function askUpgrade(feature = 'generic') {
  listeners.forEach((fn) => fn(feature));
}
export function onUpgradeAsk(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// For a button: runs `fn` with full access, otherwise opens the popup.
export const lockedThen = (feature, fn) => (...args) => (locked ? askUpgrade(feature) : fn(...args));
