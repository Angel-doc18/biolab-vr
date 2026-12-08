// The teacher account, all of it, used for real in the demo school: the
// classes and their progress, work set in one tap, a test paper typed in and
// laid out as a black and white paper, every question solved and explained
// on the board, the Assistant, the library, past papers, following one's own
// child (the parent features), and Invite and earn. English; the demo only.
import { FILM_CLIPS } from './film.js';

const w = (ms) => ({ op: 'wait', ms });
const tap = (text) => ({ op: 'tap', target: { text, exact: true } });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const part = (text) => ({ op: 'tap', target: { text, exact: false } });
const type = (placeholder, value) => ({ op: 'type', target: { placeholder }, value, quick: true });
const scroll = (by) => ({ op: 'scroll', by });
const until = (text, timeout = 60000) => ({ op: 'until', target: { text, exact: false }, timeout });
const ME = any('Me');
const HOME = any('Home');
const ASSISTANT = { op: 'tap', target: { label: 'Assistant' } };

const MCQ = 'Which blood vessel carries blood from the heart to the lungs?';
const OPTIONS = ['Aorta', 'Pulmonary artery', 'Pulmonary vein', 'Vena cava'];
const STRUCTURED = 'Describe the path of blood through the heart, starting from the vena cava.';
const ASK = 'Write a 10-mark structured question on the human heart for Form 5, with its marking guide.';

const clips = {
  thome: { account: 'teacher', max: 25, ops: [w(1500), scroll(350), w(1800), scroll(-350), w(1500)] },
  tclass: {
    account: 'teacher',
    max: 45,
    ops: [w(800), tap('Form 5 Science A'), w(2500), scroll(450), w(2500), scroll(600), w(2500), scroll(900), w(2500), scroll(600), w(2500), scroll(600), w(2000)],
  },
  tquiz: { ...FILM_CLIPS.tquiz, max: 30, ops: [...FILM_CLIPS.tquiz.ops, w(2500)] },
  ttest: {
    account: 'teacher',
    max: 110,
    ops: [
      w(800),
      tap('Test paper'),
      w(2000),
      any('New test paper'),
      w(1500),
      tap('Biology'),
      w(2000),
      any('Type a question'),
      w(1000),
      type('Type the question', MCQ),
      ...OPTIONS.map((o, i) => type(`Option ${'ABCD'[i]}`, o)),
      w(600),
      tap('B'),
      w(800),
      any('Add the question'),
      w(2000),
      tap('Structured'),
      w(800),
      type('Type the question', STRUCTURED),
      { op: 'type', target: { css: 'input[inputmode="numeric"]', last: true }, value: '6', quick: true },
      w(600),
      any('Add the question'),
      w(2000),
      any('Close'),
      w(800),
      type('For example Form 3', 'Form 5'),
      w(500),
      tap('1 hour'),
      w(800),
      any('Save the details'),
      w(1800),
      any('See the paper'),
      w(4000),
      scroll(400),
      w(3000),
    ],
  },
  tapprove: {
    account: 'teacher',
    max: 220,
    ops: [
      w(800),
      tap('Test paper'),
      w(2000),
      part('Biology, Form 5'),
      w(2500),
      any('Approve the paper'),
      w(2500),
      scroll(600),
      w(1500),
      any('Solve all and explain on the board'),
      until('Every question is solved', 170000),
      w(2000),
      part('Check the solution'),
      w(60000),
    ],
  },
  tassist: {
    account: 'teacher',
    max: 90,
    ops: [w(800), ASSISTANT, w(2000), type('Ask anything', ASK), w(400), { op: 'tap', target: { label: 'Send' } }, w(45000), scroll(500), w(3000), scroll(500), w(3000), scroll(500), w(3000)],
  },
  tlibrary: { account: 'teacher', max: 30, ops: [w(800), any('Library'), w(1800), any('Biology'), w(2000), scroll(500), w(1800), scroll(500), w(1800)] },
  tpast: { account: 'teacher', max: 30, ops: [w(800), tap('Past papers'), w(2500), scroll(400), w(2000), scroll(400), w(2000)] },
  tfollow: { account: 'teacher', max: 30, setup: [ME], ops: [w(800), any('Follow my child'), w(2500), scroll(400), w(2500)] },
  tchild: { account: 'teacher', max: 45, ops: [w(800), scroll(500), w(1500), tap('Daniel Mbah'), w(2500), scroll(500), w(2500), scroll(600), w(2500), scroll(600), w(2500)] },
  tinvite: {
    account: 'teacher',
    max: 50,
    setup: [ME],
    ops: [w(800), part('Invite friends, earn'), w(3500), scroll(450), w(3500), scroll(500), w(3000), scroll(600), w(3000), scroll(600), w(3500)],
  },
  tme: { account: 'teacher', max: 35, setup: [ME], ops: [w(1200), scroll(400), w(2000), any('Account and settings'), w(2000), scroll(500), w(2000)] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'teacher-tour',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 teacher account, all of it'),
  summary: t('Every part of the Klass8 teacher account, used for real in the demo school: classes and their progress, work set in one tap, a test paper typed in and printed in black and white, every question solved on the board, the Assistant, past papers, following your own child, and Invite and earn.'),
  intro: { say: t('This is the Klass8 teacher account, used for real. We follow one teacher through her classes, her test papers, the Assistant, and how she can earn with Klass8.') },
  clips,
  steps: [
    S('thome', 'Home', 'A teaching space', 'Home is the teacher’s space: notes, lesson plans, test papers and past papers to prepare, and every class with its number of students.'),
    S('tclass', 'Classes', 'A class and its progress', 'Each class has its join code to share with students, the class progress, the weakest unit, every student with their mastery and Paper 1 score, and the work already set.'),
    S('tquiz', 'Classes', 'Set work in one tap', 'A quiz on any topic, a timed Paper 1 or a practical is set for the whole class in one tap. Each student is told, and the answers are marked for the teacher.'),
    S('ttest', 'Test papers', 'Type a test paper', 'Now a test paper. The teacher types a multiple choice question with its options and taps the right letter, then a structured question with its marks. Questions can also be photographed or uploaded from a PDF or Word file. Then the school, the class and the duration, and the paper appears exactly as it will print, in black and white.'),
    S('tapprove', 'Test papers', 'Approve, solve and explain on the board', 'The teacher approves the paper. It downloads as a clean PDF, with its marking guide. Then Solve all: every question is solved, and watch how the tutor explains the answer on the board.'),
    S('tassist', 'The Assistant', 'An assistant that writes with you', 'The Assistant writes questions with their marking guide, lesson notes and lesson plans, at the level of the class.'),
    S('tlibrary', 'Library', 'Every lesson, as a library', 'The Library has every lesson of the programme, to prepare a class or check a diagram.'),
    S('tpast', 'Past papers', 'Past and practice papers', 'Past and practice papers are here too, with their solutions.'),
    S('tfollow', 'Your own children', 'Follow your own child', 'A teacher who is also a parent does not need a second account. Follow my child adds the parent features to this account.'),
    S('tchild', 'Your own children', 'Your child, on the same account', 'Here is the teacher’s own son: his progress, his study timetable, and the report after each study session, on the same account as her classes.'),
    S('tinvite', 'Invite and earn', 'Earn with your promo code', 'Teachers can also earn with Klass8. Every account has its own promo code. Share it with colleagues, students and parents. When someone joins with your code and pays for Klass8, you earn a share of what they pay, shown at the top of this page. After a short refund window, withdraw it to MTN MoMo or Orange Money, or let your earnings pay for your own Klass8. Below, everyone who joined with your code, and what each one brought you.'),
    S('tme', 'Me', 'The account and settings', 'Me gathers the classes, the family, the platform charges and the account settings.'),
  ],
  cta: { headline: t('Klass8 for teachers'), url: 'klass8.com', say: t('That is the Klass8 teacher account. Available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'ttest', side: 'tclass', title: t('The teacher account, used for real'), at: 0.8 },
};
