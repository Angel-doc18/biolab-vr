// The tutor explains a hard diagram in real time: the vertical section through
// the heart (13 labelled parts). The student opens the topic, taps "Explain
// this diagram" and the tutor goes through the heart part by part while each
// part lights up; then single labels are tapped and explained. Nothing is sped
// up. English; the demo school only.
const w = (ms) => ({ op: 'wait', ms });
const tap = (text) => ({ op: 'tap', target: { text, exact: true } });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const until = (text, timeout = 60000) => ({ op: 'until', target: { text, exact: true }, timeout });
const LEARN = any('Learn');
const BIO = any('Biology');
const EXPLAIN = 'Explain this diagram';
// while the tutor speaks the button reads "Stop"; it reads "Explain this
// diagram" again once the tutor has finished
const done = (max = 180000) => [w(4000), until(EXPLAIN, max)];
const label = (name) => [tap(name), ...done(90000), w(1200)];

const clips = {
  open: { account: 'student', max: 30, setup: [LEARN, BIO], ops: [w(1200), tap('Circulatory System'), w(3500)] },
  explain: { continue: true, max: 420, ops: [w(800), any(EXPLAIN), ...done(), until(EXPLAIN, 180000), w(1500)] },
  labels: { continue: true, max: 200, ops: [w(800), ...label('Bicuspid valve'), ...label('Septum'), ...label('Pulmonary artery')] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'tutor-diagram',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 tutor explains the heart diagram, in real time'),
  summary: t('One of the hardest diagrams in O Level Biology, the section through the heart, explained by the Klass8 tutor in real time: every part lights up while it is explained, and any label can be tapped to hear what that part does.'),
  intro: { say: t('This is the Klass8 tutor explaining one of the hardest diagrams in O Level Biology, the section through the heart. Everything you see and hear happens in real time.') },
  clips,
  steps: [
    S('open', 'The diagram', 'Thirteen parts to learn', 'The student opens the topic on the circulatory system. Its diagram has thirteen labelled parts: four chambers, three valves, five blood vessels and the septum.'),
    S('explain', 'The explanation', 'Watch the tutor explain it', 'Now the student taps Explain this diagram. Listen: the tutor goes through the heart part by part, in the order the blood flows, and each part lights up while it is explained.'),
    S('labels', 'One part at a time', 'Tap a label to hear it', 'Any part can be asked about on its own. Tap a label, and the tutor says what that part is and why it matters.'),
  ],
  cta: { headline: t('Every diagram, explained by the tutor'), url: 'klass8.com', say: t('Every diagram in Klass8 can be explained like this, from Form 1 to Upper Sixth. Available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'explain', side: 'labels', title: t('The tutor explains the heart, in real time'), at: 0.4 },
};
