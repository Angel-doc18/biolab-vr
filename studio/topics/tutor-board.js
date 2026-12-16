// The tutor solves a hard question on the board in real time: a four-part
// titration calculation with a 1 to 2 mole ratio (the step many candidates
// miss). The student types the question in the Workspace, taps "Solve it on
// the board" and the tutor writes and explains every step out loud. Nothing
// is sped up. English; the demo school only.
const w = (ms) => ({ op: 'wait', ms });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const scroll = (by) => ({ op: 'scroll', by });
const until = (text, timeout = 60000) => ({ op: 'until', target: { text, exact: true }, timeout });
const LEARN = any('Learn');

const QUESTION =
  '25.0 cm³ of sodium hydroxide solution was titrated with 0.100 mol/dm³ sulfuric acid. The mean titre was 20.0 cm³. (a) Write the balanced equation for the reaction. (b) Calculate the number of moles of sulfuric acid used. (c) Calculate the concentration of the sodium hydroxide in mol/dm³. (d) Calculate its concentration in g/dm³. (Na = 23, O = 16, H = 1)';

const clips = {
  // opened from the Chemistry topic on titration, so the board works in that topic
  open: {
    account: 'student',
    max: 40,
    setup: [LEARN],
    ops: [w(1000), any('Chemistry'), w(2200), { op: 'tap', target: { text: 'Solutions and Titration', exact: true } }, w(2500), any('Workspace: solve on the board'), w(3000)],
  },
  type: { continue: true, max: 60, ops: [w(600), { op: 'type', target: { placeholder: 'Type or paste a question' }, value: QUESTION, quick: true }, w(1500)] },
  // the play button reads "Pause" while the tutor works and "Replay" once the
  // whole answer has been given
  solve: { continue: true, max: 420, ops: [w(600), any('Solve it on the board'), w(5000), until('Replay', 180000), until('Replay', 180000), w(2500)] },
  review: { continue: true, max: 30, ops: [w(800), scroll(-500), w(2500), scroll(500), w(2500)] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'tutor-board',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 tutor solves a titration question on the board, in real time'),
  summary: t('A four-part GCE titration calculation typed into Klass8 and solved by the tutor on the board in real time: the balanced equation, the moles, the mole ratio and the concentration, each step written and explained out loud.'),
  intro: { say: t('This is the Klass8 board. A student types a hard chemistry question, and the tutor solves it on the board, step by step, out loud. Everything happens in real time.') },
  clips,
  steps: [
    S('open', 'The question', 'Open the Workspace', 'The student opens Chemistry, the topic on solutions and titration, and its Workspace, where any question can be typed or pasted.'),
    S('type', 'The question', 'A four-part titration question', 'Here is a full GCE titration question in four parts, with sulfuric acid, so one mole of acid reacts with two moles of sodium hydroxide. That ratio is the step many candidates miss.'),
    S('solve', 'The board', 'Watch the tutor solve it', 'The student taps Solve it on the board. Watch and listen: the tutor writes each step and explains it, from the balanced equation to the final answer in grams per cubic decimetre.'),
    S('review', 'The board', 'Every step stays on the board', 'Every step stays on the board, so the student can go back over the working at any time.'),
  ],
  cta: { headline: t('Any question, solved on the board'), url: 'klass8.com', say: t('Any question, in any subject, solved on the board like this. Klass8 is available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'solve', side: 'type', title: t('The tutor solves it on the board, in real time'), at: 0.6 },
};
