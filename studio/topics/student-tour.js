// The student account, all of it, used for real: a student signs up, reads
// and listens to lessons, has diagrams explained, solves questions on the
// board with the tutor, sits the 50-question Paper 1 (sped up) and reads the
// corrections, answers structured questions and has them marked, does class
// tests, practicals and past papers, and goes through every setting. The
// tutor's own voice is heard wherever the app speaks. Long by design: the
// short videos are cut from it afterwards. English; the demo school only.
import { FILM_CLIPS } from './film.js';

const w = (ms) => ({ op: 'wait', ms });
const tap = (text) => ({ op: 'tap', target: { text, exact: true } });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const scroll = (by) => ({ op: 'scroll', by });
const until = (text, timeout = 60000) => ({ op: 'until', target: { text, exact: true }, timeout });
const LEARN = any('Learn');
const EXAMS = any('Exams');
const BIO = any('Biology');
const ME = any('Me');
const STUDY = { op: 'tap', target: { label: 'Study' } };

// The 50 multiple choice questions, answered one after the other (a mix of
// letters, so the corrections show both right and wrong answers).
const LETTERS = 'BCADBACDBCBADCABDCBADBCABDCADBCBADCBDACBDABCDABCDB';
const paper1 = [];
for (let i = 0; i < 50; i++) {
  paper1.push({ op: 'tap', target: { text: LETTERS[i], exact: true } }, w(250));
  paper1.push(i < 49 ? any('Next question') : any('Submit paper'), w(350));
}
paper1.push(any('Submit now'), until('Results', 20000), w(1500));

const QUESTION = 'A farmer sowed 25 maize grains on wet cotton wool and 18 germinated. Calculate the percentage germination.';
const CHAT = 'Why do green plants need light to make their food? Explain it simply, with an example from Cameroon.';
const WRITTEN_Q = 'Describe how the kidney controls the water content of the blood. (6 marks)';
const WRITTEN_A =
  'When the body is short of water, the pituitary gland releases more ADH. ADH makes the collecting ducts of the kidney more permeable, so more water is reabsorbed into the blood and the urine is small in volume and concentrated. When there is too much water, less ADH is released and more dilute urine is made.';
const P2_ANSWER =
  '(b) Blood from the vena cava enters the right atrium, passes the tricuspid valve into the right ventricle and goes to the lungs in the pulmonary artery. It comes back in the pulmonary vein to the left atrium, passes the bicuspid valve into the left ventricle and leaves in the aorta.\n(c) The left ventricle pumps blood all round the body, so it needs more muscle to make a higher pressure.\n(d) Red blood cells carry oxygen, white blood cells fight infection, platelets help the blood to clot and plasma carries dissolved food, hormones and carbon dioxide.';

const clips = {
  signup: FILM_CLIPS.signup,
  setup: FILM_CLIPS.setup,
  home: { account: 'student', max: 30, ops: [w(1500), scroll(450), w(1600), scroll(450), w(1600), scroll(-900), w(1200)] },
  subjects: { account: 'student', max: 30, ops: [w(800), LEARN, w(1500), BIO, w(1800), scroll(500), w(1500), scroll(500), w(1500)] },
  lesson: { account: 'student', max: 45, ops: [w(800), any('Review lesson'), w(2000), scroll(450), w(2500), scroll(450), w(2500), scroll(450), w(2500), scroll(-1350), w(800)] },
  listen: { continue: true, max: 75, ops: [w(600), any('Listen to the lesson'), w(60000)] },
  diagram: {
    account: 'student',
    max: 95,
    setup: [LEARN, BIO, tap('Circulatory System')],
    ops: [w(1000), any('Explain this diagram'), w(80000)],
  },
  label: { continue: true, max: 20, ops: [w(800), tap('Aorta'), w(5000), tap('Left ventricle'), w(5000)] },
  models: { ...FILM_CLIPS.models, max: 25, ops: [...FILM_CLIPS.models.ops, w(6000)] },
  search: { ...FILM_CLIPS.search, max: 20 },
  practical: {
    account: 'student',
    max: 120,
    setup: [any('Lab')],
    ops: [
      w(800),
      tap('Conditions needed for germination'),
      w(3000),
      scroll(500),
      w(2500),
      scroll(500),
      w(2000),
      tap('C: no air'),
      w(2500),
      any('Listen: your teacher explains what this result means'),
      w(40000),
      any('Save this result in the workbook'),
      w(3000),
    ],
  },
  workspace: {
    account: 'student',
    max: 140,
    setup: [LEARN, any('Workspace')],
    ops: [
      w(800),
      { op: 'type', target: { placeholder: 'Type or paste a question' }, value: QUESTION, quick: true },
      w(500),
      any('Solve it on the board'),
      w(110000),
    ],
  },
  chat: {
    account: 'student',
    max: 75,
    ops: [w(800), STUDY, w(2000), { op: 'type', target: { placeholder: 'Ask anything' }, value: CHAT, quick: true }, w(400), { op: 'tap', target: { label: 'Send' } }, w(30000), scroll(500), w(3000), scroll(500), w(3000)],
  },
  exams: { account: 'student', max: 30, ops: [w(800), EXAMS, w(1500), BIO, w(2000), scroll(450), w(1800), scroll(450), w(1800), scroll(450), w(1800)] },
  paper1: { account: 'student', max: 300, setup: [EXAMS, BIO], ops: [w(800), any('Paper 1: multiple choice'), w(2500), ...paper1] },
  results: { continue: true, max: 60, ops: [w(1500), scroll(500), w(2500), scroll(500), w(2500), scroll(500), w(2500), scroll(500), w(2500), scroll(500), w(2500)] },
  // Paper 2 opens on a new paper each time, so the structured answer is filmed
  // on a fixed one: Practice Paper 2, Set 1, question 1 (the heart)
  paper2: {
    account: 'student',
    max: 120,
    setup: [EXAMS, BIO, any('Past and practice papers'), { op: 'tap', target: { text: 'Practice papers', exact: true } }, BIO, { op: 'tap', target: { text: 'Biology Paper 2, Set 1', exact: true } }, { op: 'tap', target: { label: 'Question 1' } }],
    ops: [
      w(1500),
      { op: 'tap', target: { text: 'Answer', exact: true } },
      w(1500),
      scroll(400),
      w(800),
      { op: 'type', target: { placeholder: 'Write your answer as in the exam' }, value: P2_ANSWER, quick: true },
      w(800),
      any('Mark my answer'),
      w(45000),
      scroll(500),
      w(3000),
      scroll(500),
      w(3000),
    ],
  },
  sequence: {
    account: 'student',
    max: 120,
    setup: [EXAMS, BIO],
    ops: [
      w(800),
      scroll(260),
      w(600),
      any('Sequence 1'),
      w(2000),
      ...Array.from({ length: 10 }, (_, i) => [{ op: 'tap', target: { text: 'BCADBACDBC'[i], exact: true } }, w(300), any('Next question'), w(400)]).flat(),
      w(1500),
    ],
  },
  pastpaper: {
    account: 'student',
    max: 90,
    setup: [EXAMS, BIO],
    ops: [w(800), scroll(300), w(800), any('Past and practice papers'), w(2500), { op: 'tap', target: { text: 'Practice papers', exact: true } }, w(2500), scroll(300), w(1500), { op: 'tap', target: { label: 'Klass8 Practice Paper 1, Set 1' } }, w(3000), scroll(600), w(2500)],
  },
  board: {
    account: 'student',
    max: 90,
    setup: [EXAMS, BIO, any('Past and practice papers'), { op: 'tap', target: { text: 'Practice papers', exact: true } }],
    ops: [w(1500), { op: 'tap', target: { label: 'Klass8 Practice Paper 2, Set 1' } }, w(3000), scroll(900), w(1500), { op: 'tap', target: { label: 'Question 1' } }, w(2500), any('Board'), w(60000)],
  },
  written: {
    account: 'student',
    max: 100,
    setup: [EXAMS, BIO],
    ops: [
      w(800),
      scroll(700),
      w(800),
      any('Mark my working'),
      w(2000),
      any('Type it'),
      w(600),
      { op: 'type', target: { placeholder: 'The whole question' }, value: WRITTEN_Q, quick: true },
      w(600),
      any('Next: my answer'),
      w(1500),
      any('Type it'),
      w(600),
      { op: 'type', target: { placeholder: 'Your ans' }, value: WRITTEN_A, quick: true },
      w(600),
      any('Mark my answer'),
      w(45000),
      scroll(500),
      w(3000),
      scroll(500),
      w(3000),
    ],
  },
  standing: { ...FILM_CLIPS.standing, max: 25 },
  teacher: { account: 'student', max: 40, ops: [w(1200), scroll(700), w(1500), any('From your teacher'), w(3000), scroll(500), w(2500)] },
  offline: { ...FILM_CLIPS.offline, max: 25 },
  notif: { ...FILM_CLIPS.notif, max: 25 },
  settings: { ...FILM_CLIPS.settings, max: 30, ops: [...FILM_CLIPS.settings.ops, scroll(500), w(2000)] },
  parents: { account: 'student', max: 35, setup: [ME], ops: [w(800), any('Parent reports'), w(2500), any('Link a parent account'), w(3000), scroll(500), w(2500)] },
  joinclass: { account: 'student', max: 25, setup: [ME], ops: [w(800), any('Join a class'), w(2500), scroll(300), w(2000)] },
  invite: {
    account: 'student',
    max: 50,
    setup: [ME],
    ops: [w(800), { op: 'tap', target: { text: 'Invite friends, earn', exact: false } }, w(3500), scroll(450), w(3500), scroll(500), w(3000), scroll(600), w(3000), scroll(600), w(3500)],
  },
  me: { account: 'student', max: 30, ops: [w(800), ME, w(2000), scroll(500), w(2000), scroll(500), w(2000), scroll(500), w(2000)] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'student-tour',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 student account, all of it'),
  summary: t('Every part of the Klass8 student account, used for real in the demo school: lessons read aloud, diagrams explained, questions solved on the board, Paper 1 sat and corrected, answers marked, practicals, tests, past papers and every setting.'),
  intro: { say: t('This is Klass8, used for real. We follow one student through every part of the app, and you will see and hear the tutor at work.') },
  clips,
  steps: [
    S('signup', 'Getting started', 'Create an account', 'A student creates an account: the language, a name, a phone number and a password.'),
    S('setup', 'Getting started', 'Set up the class and subjects', 'Then the kind of school, the class and the subjects. Everything in the app follows this class from now on.'),
    S('home', 'Home', 'Today at a glance', 'Home shows the next lesson to revise, the days left to the exam, and the work set by teachers.'),
    S('subjects', 'Learn', 'Every subject, topic by topic', 'In Learn, each subject opens on the topics of the class, in the order of the school year.'),
    S('lesson', 'Learn', 'Read a lesson', 'Here is a lesson: clear notes with the key terms in bold, a labelled diagram, worked examples and a check question.'),
    S('listen', 'Learn', 'Listen to the lesson', 'Now listen. The tutor reads the lesson aloud and the words light up as they are read.'),
    S('diagram', 'Diagrams', 'Watch the tutor explain a diagram', 'Watch how the tutor explains this diagram of the heart in real time: each part lights up while it is explained.'),
    S('label', 'Diagrams', 'Tap a label to hear it', 'Tap any label, and the tutor says what that part is and what it does.'),
    S('models', '3D models', 'Turn and open a 3D model', 'Structures that are hard to imagine come as 3D models: the heart, turned and opened on the phone.'),
    S('search', 'Learn', 'Search everything', 'Search finds a word across every lesson, model, question and practical.'),
    S('practical', 'Practicals', 'Do a practical', 'In the lab, the student does a practical: choose the tube to test, see what happens to the seeds, hear the teacher explain what it means, and save it in the workbook.'),
    S('workspace', 'The board', 'Watch the tutor solve a question', 'Now a calculation. The student types it, and watch how the tutor solves it on the board, step by step, out loud.'),
    S('chat', 'The tutor', 'Ask the tutor anything', 'The tutor answers any question in plain words, at the level of the class.'),
    S('exams', 'Exams', 'Everything for exams in one place', 'Exams gathers the papers, the class tests, the topic quizzes and the marking.'),
    S('paper1', 'Paper 1', 'Sit Paper 1: fifty questions', 'Here is a full Paper 1: fifty multiple choice questions, timed like the real exam. We speed it up while the student answers.', { speed: 6 }),
    S('results', 'Paper 1', 'The result and every correction', 'Then the result: the score, the grade it would give, and every question corrected with the right answer explained.'),
    S('paper2', 'Paper 2', 'A structured answer, marked', 'For Paper 2, the student answers a structured question part by part, and the answer is marked against the mark scheme, with the marks earned and missed.'),
    S('sequence', 'Class tests', 'A sequence test, timed', 'Sequence and end-of-term tests are set like the ones in school, timed and marked out of twenty.', { speed: 3 }),
    S('pastpaper', 'Past papers', 'Past and practice papers', 'Past and practice papers open with every question, ready to answer offline.'),
    S('board', 'Past papers', 'Every answer, solved on the board', 'And every question of a paper has its answer worked out on the board, explained by the tutor.'),
    S('written', 'Marking', 'Any written answer, marked', 'Any question from class can be marked: the student types the question and the answer, and sees the marks earned and missed.'),
    S('standing', 'Progress', 'Where the student stands', 'Progress shows the average, the grade it points to, and the weakest topic to practise next.'),
    S('teacher', 'Teachers', 'Work from the teacher', 'Work and tests set by the teacher arrive here, with their deadlines.'),
    S('offline', 'Offline', 'Works without data', 'Lessons, quizzes, papers and kept solutions are saved on the phone, so they work without data.'),
    S('notif', 'Reminders', 'Reminders that keep you going', 'Reminders bring new work from teachers, study time and the weekly summary.'),
    S('settings', 'Settings', 'A study plan that fits', 'In settings: the target grade, the minutes a day, the reminders and the account.'),
    S('parents', 'Parents', 'Parents follow along', 'A parent links their account with a code from here, and receives the reports.'),
    S('joinclass', 'Classes', 'Join your class', 'And with the code from a teacher, the student joins their class.'),
    S('invite', 'Invite and earn', 'Earn with your promo code', 'Students can earn with Klass8 too. Every account has its own promo code. Share it with classmates and friends. When someone joins with your code and pays for Klass8, you earn a share of what they pay, shown at the top of this page. After a short refund window, withdraw it to MTN MoMo or Orange Money, or let your earnings pay for your own Klass8. Below, everyone who joined with your code.'),
    S('me', 'Me', 'Everything about the account', 'Me gathers the week, the subjects, the school and the account.'),
  ],
  cta: { headline: t('Klass8: learn, practise, excel'), url: 'klass8.com', say: t('That is Klass8, from Form 1 to Upper Sixth. Available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'workspace', side: 'diagram', title: t('Every part of Klass8, used for real'), at: 0.6 },
};
