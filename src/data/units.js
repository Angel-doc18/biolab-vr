// Every syllabus topic ("unit") across the subjects. Unit ids are unique across
// subjects (Biology keeps its original ids; the other subjects use a prefix), so
// progress, quiz scores and teacher assignments stay keyed by unit id alone.
//
// A unit that follows the MINESEC class syllabuses carries `form` (the class it
// is taught in, e.g. "Form 3") and `group` (its module). A unit may borrow the
// 3D model of another unit with `model`, or have none (`vr: null`).
import * as biology from './biology/units';
import * as chemistry from './chemistry/units';
import * as physics from './physics/units';
import * as humanbio from './humanbio/units';
import * as aBiology from './a-biology/units';
import * as aChemistry from './a-chemistry/units';
import * as aPhysics from './a-physics/units';
import * as computer from './computer/units';
import * as geography from './geography/units';
import * as homeec from './homeec/units';
import * as maths from './maths/units';
import * as english from './english/units';
import * as french from './french/units';
import * as literature from './literature/units';
import * as history from './history/units';
import * as economics from './economics/units';
import * as commerce from './commerce/units';
import * as citizenship from './citizenship/units';
import * as geology from './geology/units';
import * as logic from './logic/units';
import * as aMathsMech from './a-maths-mech/units';
import * as aMathsStat from './a-maths-stat/units';
import * as aFurtherMaths from './a-further-maths/units';
import * as aComputer from './a-computer/units';
import * as aIct from './a-ict/units';
import * as aEnglish from './a-english/units';
import * as aFrench from './a-french/units';
import * as aLiterature from './a-literature/units';
import * as aHistory from './a-history/units';
import * as aGeography from './a-geography/units';
import * as aEconomics from './a-economics/units';
import * as aGeology from './a-geology/units';
import * as aPhilosophy from './a-philosophy/units';
import { CLASSES, classById, classFrById, classLevel, subjectById } from './subjects';

const MODULES = { biology, chemistry, physics, humanbio, 'a-biology': aBiology, 'a-chemistry': aChemistry, 'a-physics': aPhysics, computer, geography, homeec, maths, english, french, literature, history, economics, commerce, citizenship, geology, logic, 'a-maths-mech': aMathsMech, 'a-maths-stat': aMathsStat, 'a-further-maths': aFurtherMaths, 'a-computer': aComputer, 'a-ict': aIct, 'a-english': aEnglish, 'a-french': aFrench, 'a-literature': aLiterature, 'a-history': aHistory, 'a-geography': aGeography, 'a-economics': aEconomics, 'a-geology': aGeology, 'a-philosophy': aPhilosophy };

export const units = Object.entries(MODULES).flatMap(([subject, m]) => m.units.map((u) => ({ ...u, subject })));

const byId = new Map(units.map((u) => [u.id, u]));
export const unitById = (id) => byId.get(id);

// Topics added by Klass8 after this version of the app came out (with the
// lessons of src/lib/contentPacks.js): a new subject's or class's topics.
export function addUnits(list) {
  for (const u of list || []) {
    if (!u?.id || !u.subject || byId.has(u.id)) continue;
    const unit = { quiz: [], ...u };
    units.push(unit);
    byId.set(unit.id, unit);
  }
}
export const unitsFor = (subject) => units.filter((u) => u.subject === subject);
export const groupsFor = (subject) => MODULES[subject]?.GROUPS || [];

// The classes a subject has topics for, in school order. Empty while a subject
// is still organised as one Ordinary Level course.
const ORDER = CLASSES.map((c) => c.id);
// A topic belongs to the class of the MINESEC syllabus (`form`). Where many
// schools' schemes of work teach it in another class too, `alsoIn` names that
// class with the topic's place there: { 'Form 4': { n, term, seq } }.
export const inClass = (u, form) => u.form === form || !!u.alsoIn?.[form];
export const placeIn = (u, form) => (u.form === form ? { n: u.n, term: u.term, seq: u.seq } : u.alsoIn?.[form] || {});
// Topics of a class in teaching order: by term where the scheme gives one, then by place.
export const byPlace = (form) => (a, b) => (placeIn(a, form).term ?? 9) - (placeIn(b, form).term ?? 9) || placeIn(a, form).n - placeIn(b, form).n;
export const formsFor = (subject) => ORDER.filter((f) => unitsFor(subject).some((u) => inClass(u, f)));
export const unitsForForm = (subject, form) => (form ? unitsFor(subject).filter((u) => inClass(u, form)) : unitsFor(subject));

// The class whose topics a student sees first: their own class when the subject
// has topics for it, otherwise the nearest class that has.
export function formFor(subject, className) {
  const forms = formsFor(subject);
  if (!forms.length) return null;
  if (forms.includes(className)) return className;
  const i = ORDER.indexOf(className);
  if (i < 0) return forms[0];
  return [...forms].sort((a, b) => Math.abs(ORDER.indexOf(a) - i) - Math.abs(ORDER.indexOf(b) - i) || ORDER.indexOf(a) - ORDER.indexOf(b))[0];
}

// The examination classes: Form 5 sits the GCE Ordinary Level and Upper Sixth
// the Advanced Level, so they revise the whole course.
export const isExamClass = (className) => className === 'Form 5' || className === 'Upper Sixth';

// The classes whose topics a student sees in a subject, in the order shown. Their
// class is set when they join, so each class sees only its own topics; the nearest
// class stands in while a class's topics are being written. An examination class
// sees its own topics first, then those of the earlier classes for revision. A
// Sixth Form student revising an Ordinary Level subject sees that whole course.
// Users with no class (teachers, parents) choose a class on the topics screen.
export function formsShown(subject, className) {
  const forms = formsFor(subject);
  if (!forms.length || !classById(className)) return [];
  if (classLevel(className) !== subjectById(subject).level) return forms;
  if (isExamClass(className)) {
    const i = ORDER.indexOf(className);
    const earlier = forms.filter((f) => ORDER.indexOf(f) < i);
    if (forms.includes(className)) return [className, ...earlier];
    if (earlier.length) return earlier;
  }
  if (forms.includes(className)) return [className];
  return [formFor(subject, className)];
}
// Whether any topic is written for this class (a francophone class has only
// the topics the lesson engine wrote for its programme).
export const hasClassUnits = (className) => Boolean(className) && units.some((u) => u.form === className);

export function unitsShown(subject, className) {
  // a francophone class sees only the topics of its own programme
  if (classFrById(className)) return unitsFor(subject).filter((u) => u.form === className);
  const forms = formsShown(subject, className);
  if (!forms.length) return unitsFor(subject);
  const seen = new Set();
  return forms.flatMap((f) =>
    unitsFor(subject)
      .filter((u) => inClass(u, f) && !seen.has(u.id))
      .sort(byPlace(f))
      .map((u) => (seen.add(u.id), u))
  );
}

// The topics a student has been taught so far: every class of the course up to
// their own. Practice papers draw on these, so a Form 3 student is not set Form 5
// questions. A Form 5 (or Sixth Form) student has covered the whole course.
export function unitsCovered(subject, className) {
  const forms = formsFor(subject);
  const i = ORDER.indexOf(className);
  if (!forms.length || i < 0) return unitsFor(subject);
  const upTo = forms.filter((f) => ORDER.indexOf(f) <= i);
  const forms2 = upTo.length ? upTo : formsShown(subject, className);
  return unitsFor(subject).filter((u) => forms2.some((f) => inClass(u, f)));
}

// "Form 3" or "Forms 3 to 5": the classes a list of topics comes from.
export function formsLabel(list, L) {
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  const forms = [...list].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const num = (f) => f.replace('Form ', '');
  if (forms.every((f) => f.startsWith('Form '))) return `Forms ${num(forms[0])} ${L('to', 'à')} ${num(forms[forms.length - 1])}`;
  return `${forms.slice(0, -1).join(', ')} ${L('and', 'et')} ${forms[forms.length - 1]}`;
}

// The key of the 3D model a unit shows (its own, or one it borrows).
export const modelOf = (unitId) => unitById(unitId)?.model || unitId;
export const hasModel = (unit) => !!unit?.vr;

// "Form 4, Topic 3" (or "Topic 3" for a subject not yet organised by class).
export const topicLabel = (unit, L) => `${unit?.form ? `${unit.form}, ` : ''}${L('Topic', 'Thème')} ${unit?.n ?? ''}`;
