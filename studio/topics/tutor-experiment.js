// The tutor carries out a practical in real time: the food tests (starch,
// reducing sugar, protein and fat). The student opens the practical in the
// Lab, listens to the whole practical from start to finish, then carries out
// each test against the water control and hears the teacher explain what each
// result means, and saves it in the workbook. Nothing is sped up. English; the
// demo school only.
const w = (ms) => ({ op: 'wait', ms });
const tap = (text) => ({ op: 'tap', target: { text, exact: true } });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const until = (text, timeout = 60000) => ({ op: 'until', target: { text, exact: true }, timeout });
const BIO = any('Biology');
const WHOLE = 'Listen: the whole practical, start to finish';
const MEANING = 'Listen: your teacher explains what this result means';
// a test: choose it, look at the two tubes, then hear what the result means
// (the button reads "Stop listening" while the teacher speaks)
const test = (name) => [tap(name), w(3500), any(MEANING), w(4000), until(MEANING, 120000), w(1500)];

const clips = {
  open: {
    account: 'student',
    max: 45,
    setup: [any('Lab')],
    // the card opens from its button (the title itself is not a button)
    ops: [w(1000), BIO, w(2200), tap('Nutrition and Health'), w(3000), any('Start this practical', 'Do it again'), w(3500)],
  },
  whole: { continue: true, max: 420, ops: [w(800), any(WHOLE), w(5000), until(WHOLE, 180000), until(WHOLE, 180000), w(1500)] },
  starch: { continue: true, max: 150, ops: [w(600), ...test('Iodine')] },
  sugar: { continue: true, max: 150, ops: [w(600), ...test('Benedict’s')] },
  protein: { continue: true, max: 150, ops: [w(600), ...test('Biuret')] },
  fat: { continue: true, max: 150, ops: [w(600), ...test('Emulsion')] },
  save: { continue: true, max: 25, ops: [w(600), any('Save this result in the workbook'), w(3000)] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'tutor-experiment',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 tutor carries out the food tests, in real time'),
  summary: t('The food tests for starch, reducing sugar, protein and fat, carried out in the Klass8 lab: the tutor explains the whole practical from start to finish, then each test is done against a water control and the teacher explains what each result means.'),
  intro: { say: t('This is the Klass8 lab. The tutor takes a student through a practical every O Level candidate must know, the food tests, and explains each result. Everything happens in real time.') },
  clips,
  steps: [
    S('open', 'The practical', 'Open the food tests', 'In the Lab, the student opens Biology, then the topic on nutrition, then the food tests for starch, reducing sugar, protein and fat.'),
    S('whole', 'The practical', 'The whole practical, start to finish', 'First, the whole practical. The tutor gives the aim, the apparatus, every step with the science behind it, what you will see and the conclusion, and the page follows along.'),
    S('starch', 'The tests', 'Starch: the iodine test', 'Now the tests, each one beside a tube of water as the control. Iodine first: the control stays yellow-brown and the food turns blue-black. Listen to what that means.'),
    S('sugar', 'The tests', 'Reducing sugar: Benedict’s test', 'Next, Benedict’s solution, heated in a boiling water bath. The control stays blue, and the food changes colour. The teacher explains why it must be heated.'),
    S('protein', 'The tests', 'Protein: the Biuret test', 'Then Biuret reagent: the control stays blue and the food turns purple.'),
    S('fat', 'The tests', 'Fat: the emulsion test', 'Last, the emulsion test: the food is shaken with ethanol and poured into water, and a cloudy white emulsion shows fat.'),
    S('save', 'The workbook', 'Save the result', 'Each result is saved in the lab workbook, with the observation and the conclusion, ready for revision.'),
  ],
  cta: { headline: t('Every practical, explained by the tutor'), url: 'klass8.com', say: t('Every practical in Klass8 works like this, in Biology, Chemistry and Physics. Available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'sugar', side: 'whole', title: t('The food tests, carried out in real time'), at: 0.5 },
};
