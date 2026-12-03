// The questions of a study session (from a parent's timetable): multiple
// choice from the subject's banks for the student's class, and written
// questions with their mark schemes (Paper 2 parts where the subject has them,
// otherwise the worked examples of the class's lessons). The server marks them.
import { BANK } from './exam';
import { unitById, unitsShown } from '../data/units';
import { bankFor as paper2Bank } from '../data/paper2';
import { lessonsFor } from '../data/lessons';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const clean = (s) => String(s || '').replace(/\*\*/g, '').replace(/\*([^*]+)\*/g, '$1');
const topicOf = (unitId) => {
  const u = unitById(unitId);
  return u ? u.short || u.title : null;
};

function multipleChoice(subject, unitIds, count) {
  const pool = BANK.filter((q) => q.subject === subject && (!unitIds.size || unitIds.has(q.unit)));
  return shuffle(pool)
    .slice(0, count)
    .map((q) => {
      const order = shuffle(q.a.map((_, i) => i)).slice(0, LETTERS.length);
      return {
        type: 'mcq',
        text: clean(q.q),
        options: order.map((i, k) => `${LETTERS[k]}. ${clean(q.a[i])}`),
        answer: LETTERS[order.indexOf(0)], // option 0 is the right one in the bank
        explanation: clean(q.why),
        topic: topicOf(q.unit),
      };
    });
}

function written(subject, unitIds, count) {
  if (!count) return [];
  // Paper 2 parts answered in words (not drawings), with their schemes
  const parts = paper2Bank(subject)
    .filter((q) => !unitIds.size || !q.unit || unitIds.has(q.unit))
    .flatMap((q) =>
      (q.parts || [])
        .filter((p) => p.kind !== 'drawing' && p.scheme?.length)
        .map((p) => ({
          type: 'structured',
          text: `${q.stem ? `${clean(q.stem)}\n\n` : ''}${clean(p.prompt)}`,
          marks: p.marks,
          scheme: p.scheme.map((x) => ({ point: clean(x.point), marks: x.marks || 1 })),
          modelAnswer: p.scheme.map((x) => clean(x.point)).join('. '),
          topic: q.topic || topicOf(q.unit),
        }))
    );
  // otherwise, the worked examples of the class's lessons
  const examples = [...unitIds].flatMap((u) =>
    lessonsFor(u).flatMap((l) =>
      (l.examples || [])
        .filter((e) => e.q && e.steps?.length)
        .map((e) => {
          const steps = e.steps.slice(0, 6).map(clean);
          return { type: 'structured', text: clean(e.q), marks: steps.length, scheme: steps.map((point) => ({ point, marks: 1 })), modelAnswer: steps.join(' '), topic: topicOf(u) };
        })
    )
  );
  return shuffle(parts.length >= count ? parts : [...parts, ...examples]).slice(0, count);
}

// The session's questions, numbered from 1 (multiple choice first).
export function sessionQuestions(user, subject, { mcq = 0, written: w = 0 } = {}) {
  const unitIds = new Set(unitsShown(subject, user?.className).map((u) => u.id));
  // no topics for this class (a francophone class, for now): no questions
  if (!unitIds.size) return [];
  const list = [...multipleChoice(subject, unitIds, mcq), ...written(subject, unitIds, w)];
  return list.map((q, i) => ({ ...q, n: i + 1 }));
}

export const DAY_NAMES = (L) => [L('Mon', 'Lun'), L('Tue', 'Mar'), L('Wed', 'Mer'), L('Thu', 'Jeu'), L('Fri', 'Ven'), L('Sat', 'Sam'), L('Sun', 'Dim')];
export const daysLabel = (days, L) => (days.length === 7 ? L('Every day', 'Tous les jours') : days.map((d) => DAY_NAMES(L)[d - 1]).join(', '));
