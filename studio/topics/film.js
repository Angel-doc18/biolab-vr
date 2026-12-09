// The complete film: everything Klass8 does, from the first screen to the
// teacher and parent views, each benefit shown on the real app and explained.
// For the website (16:9) and TikTok/Shorts; kept for good. About 5 minutes.
import base from './commercial.js';
import { CLIPS as LIB_CLIPS, FEATURES as LIB } from './library.js';

const t = (en, fr) => ({ en, fr });
const strip = ({ keywords, ...f }) => f;
const Q = t('Explain how the heart pumps blood around the body.', 'Expliquez comment le cœur pompe le sang dans tout le corps.');
const LEARN = { op: 'tap', target: { anyText: ['Learn', 'Cours'] } };
const BIO = { op: 'tap', target: { anyText: [t('Biology', 'Biologie')] } };
const EXAMS = { op: 'tap', target: { anyText: ['Exams', 'Examens'] } };
const ME = { op: 'tap', target: { anyText: ['Me', 'Moi'] } };
const CONT = { op: 'tap', target: { anyText: ['Continue', 'Continuer'] } };
const w = (ms) => ({ op: 'wait', ms });

export const FILM_CLIPS = {
  signup: {
    account: null,
    max: 26,
    ops: [
      w(500),
      { op: 'tap', target: { anyText: ['Get started', 'Commencer'] } },
      w(700),
      { op: 'tap', target: { text: t('English', 'Français'), exact: true } },
      CONT,
      w(800),
      { op: 'type', target: { placeholder: t('As written on your school register', 'Comme sur le registre de l’école') }, value: t('Grace Ndi', 'Aïcha Bello'), quick: true },
      { op: 'type', target: { placeholder: '6XX XX XX XX' }, value: t('670555123', '670555124'), quick: true },
      { op: 'type', target: { placeholder: 'name@gmail.com' }, value: t('grace.ndi@demo.klass8.test', 'aicha.bello@demo.klass8.test'), quick: true },
      { op: 'type', target: { css: 'input[type="password"]', last: true }, value: 'Klass8-demo-2026', quick: true },
      { op: 'tap', target: { css: '[role="checkbox"]', last: true } },
      { op: 'tap', target: { text: t('Create account', 'Créer le compte'), exact: true } },
      w(1300),
    ],
  },
  setup: {
    continue: true,
    max: 26,
    ops: [
      w(400),
      { op: 'tap', target: { text: t('Student', 'Élève'), exact: true } },
      CONT,
      w(500),
      // since 2.9 the school system is its own step, apart from the language
      { op: 'tap', target: { text: t('Anglophone school', 'École anglophone'), exact: true } },
      CONT,
      w(500),
      { op: 'tap', target: { text: t('General school', 'Enseignement général'), exact: true } },
      CONT,
      w(500),
      { op: 'tap', target: { text: 'Form 3', exact: true } },
      CONT,
      w(500),
      { op: 'tap', target: { text: t('Chemistry', 'Chimie'), exact: true } },
      { op: 'tap', target: { text: t('Physics', 'Physique'), exact: true } },
      CONT,
      w(500),
      // since 2.7 a student joins a school and a class later, in Me
      w(2500),
    ],
  },
  learn: { account: 'student', setup: [], ops: [w(500), LEARN, w(1200), BIO, w(1200), { op: 'scroll', by: 500 }, w(1500)] },
  diagram: {
    account: 'student',
    max: 16,
    setup: [LEARN, BIO, { op: 'tap', target: { text: 'Circulatory System', exact: true } }],
    ops: [w(800), { op: 'tap', target: { anyText: [t('Explain this diagram', 'Expliquer ce schéma')] } }, w(8000)],
  },
  models: {
    account: 'student',
    max: 14,
    setup: [LEARN, { op: 'tap', target: { anyText: [t('3D models', 'Modèles 3D')] } }],
    ops: [w(700), { op: 'tap', target: { anyText: [t('Mammalian Heart: Chambers & Great Vessels', 'Cœur des mammifères : cavités et gros vaisseaux')] } }, w(7000)],
  },
  search: {
    account: 'student',
    setup: [LEARN, { op: 'tap', target: { anyText: ['Search', 'Recherche', 'Rechercher'] } }],
    ops: [w(600), { op: 'type', target: { css: 'input' }, value: t('osmosis', 'osmose') }, w(2600), { op: 'scroll', by: 300 }, w(1200)],
  },
  practical: {
    account: 'student',
    max: 14,
    setup: [{ op: 'tap', target: { anyText: ['Lab', 'Labo'] } }],
    ops: [w(600), { op: 'tap', target: { text: 'Conditions needed for germination', exact: true } }, w(1500), { op: 'scroll', by: 500 }, w(1500), { op: 'scroll', by: 450 }, w(1800)],
  },
  workspace: {
    account: 'student',
    max: 22,
    setup: [LEARN, { op: 'tap', target: { anyText: [t('Workspace', 'Espace de travail')] } }],
    ops: [
      w(600),
      { op: 'type', target: { placeholder: t('Type or paste a question, for example a calculation from your exercise book', 'Tapez ou collez une question, par exemple un calcul de votre cahier') }, value: Q, quick: true },
      { op: 'tap', target: { anyText: [t('Solve it on the board', 'Résoudre au tableau')] } },
      w(10000),
    ],
  },
  study: { account: 'student', ops: [w(600), { op: 'tap', target: { label: t('Study', 'Étude') } }, w(2200), { op: 'scroll', by: 250 }, w(1500)] },
  written: {
    account: 'student',
    setup: [EXAMS, BIO],
    ops: [w(500), { op: 'scroll', by: 600 }, w(700), { op: 'tap', target: { anyText: [t('Mark a written answer', 'Corriger une réponse écrite')] } }, w(1500), { op: 'scroll', by: 400 }, w(1500)],
  },
  standing: { account: 'student', setup: [EXAMS, BIO], ops: [w(600), { op: 'scroll', by: 900 }, w(2200), { op: 'scroll', by: 350 }, w(1800)] },
  offline: { account: 'student', setup: [ME], ops: [w(500), { op: 'tap', target: { anyText: [t('Downloads and storage', 'Téléchargements et stockage')] } }, w(1600), { op: 'scroll', by: 400 }, w(1800)] },
  notif: { account: 'student', ops: [w(700), { op: 'tap', target: { label: t('Notifications', 'Notifications') } }, w(2000), { op: 'scroll', by: 300 }, w(1500)] },
  settings: { account: 'student', setup: [ME], ops: [w(500), { op: 'tap', target: { anyText: [t('Account and settings', 'Compte et réglages')] } }, w(1600), { op: 'scroll', by: 500 }, w(1800)] },
  tquiz: {
    account: 'teacher',
    ops: [w(600), { op: 'tap', target: { text: t('Form 5 Science A', 'Form 5 Sciences B'), exact: true } }, w(1500), { op: 'tap', target: { anyText: [t('Set a quiz', 'Donner un quiz')] } }, w(1500), { op: 'scroll', by: 400 }, w(1500)],
  },
  tassist: { account: 'teacher', ops: [w(700), { op: 'tap', target: { anyText: ['Assistant'] } }, w(2400), { op: 'scroll', by: 200 }, w(1500)] },
  preport: {
    account: 'parent',
    ops: [w(600), { op: 'tap', target: { text: t('Precious Tabi', 'Sandrine Mbarga'), exact: true } }, w(1500), { op: 'scroll', by: 900 }, w(1500), { op: 'scroll', by: 500 }, w(1800)],
  },
};

const F = (clip, problem, headline, chips, say, side = 'home') => ({ clip, side, problem, headline, chips: chips.map(([text, cue]) => ({ text, cue })), say });

export const FILM_FEATURES = {
  signup: F('signup', t('Long forms before you can start', 'De longs formulaires avant de commencer'), t('Your account in a minute', 'Votre compte en une minute'),
    [[t('Name, number, password', 'Nom, numéro, mot de passe'), t('name', 'nom')], [t('English or French', 'Français ou anglais'), t('language', 'langue')]],
    t('Create your account in a minute: choose your language, then type your name, your number and a password.', 'Créez votre compte en une minute : choisissez votre langue, puis tapez votre nom, votre numéro et un mot de passe.'), 'home'),
  setup: F('setup', t('Apps that are not made for your class', 'Des applications qui ne suivent pas votre classe'), t('Set to your school, class and subjects', 'Réglée sur votre école, votre classe et vos matières'),
    [[t('General or technical', 'Général ou technique'), t('school', 'école')], [t('Form 1 to Upper Sixth', 'De la Form 1 à l’Upper Sixth'), t('class', 'classe')], [t('Your subjects', 'Vos matières'), t('subjects', 'matières')]],
    t('Then choose your kind of school, your class and your subjects, and everything follows your programme. Your school and class are added later, in Me.', 'Puis choisissez votre type d’école, votre classe et vos matières, et tout suit votre programme. L’établissement et la classe s’ajoutent plus tard, dans Moi.')),
  progress: strip(LIB.progress),
  learn: F('learn', t('Not knowing what to revise next', 'Ne pas savoir quoi réviser ensuite'), t('Every subject, topic by topic', 'Chaque matière, thème par thème'),
    [[t('Every subject you take', 'Toutes vos matières'), t('subject', 'matière')], [t('Topics for your class', 'Les thèmes de votre classe'), t('topic', 'thème')], [t('Mastery for each topic', 'Maîtrise par thème'), t('mastered', 'maîtrisé')]],
    t('Learn shows every subject you take, topic by topic for your class, with how much of each topic you have mastered.', 'Apprendre montre toutes vos matières, thème par thème pour votre classe, avec votre maîtrise de chaque thème.')),
  lessons: strip(LIB.lessons),
  diagram: F('diagram', t('Diagrams you cannot read alone', 'Des schémas difficiles à lire seul'), t('Every diagram, explained part by part', 'Chaque schéma, expliqué partie par partie'),
    [[t('Labelled diagrams', 'Schémas légendés'), t('diagrams', 'schémas')], [t('Each part explained aloud', 'Chaque partie expliquée à voix haute'), t('aloud', 'voix')], [t('Tap a label to hear it', 'Touchez une légende'), t('tap', 'touchez')]],
    t('Tap Explain this diagram, and the tutor teaches every part out loud while its label lights up. Tap any label to hear just that part.', 'Touchez Expliquer ce schéma, et le tuteur explique chaque partie à voix haute pendant que sa légende s’allume. Touchez une légende pour l’entendre seule.'), 'lesson'),
  models: F('models', t('Structures you can only imagine', 'Des structures qu’on ne fait qu’imaginer'), t('3D models you can turn and open', 'Des modèles 3D à tourner et ouvrir'),
    [[t('The heart, lungs, kidney...', 'Cœur, poumons, rein...'), t('heart', 'cœur')], [t('Turn and open', 'Tourner et ouvrir'), t('turn', 'tournez')], [t('Kept for offline', 'Gardés hors ligne'), t('data', 'données')]],
    t('Turn and open 3D models of the heart, the lungs, the kidney and more. Each one is kept on your phone, so it opens without data.', 'Tournez et ouvrez des modèles 3D du cœur, des poumons, du rein et plus encore. Chacun reste sur votre téléphone et s’ouvre sans données.')),
  search: F('search', t('Pages of notes to find one word', 'Des pages de notes pour un seul mot'), t('Search everything you study', 'Cherchez dans tout ce que vous étudiez'),
    [[t('Lessons and models', 'Leçons et modèles'), t('lessons', 'leçons')], [t('Questions and practicals', 'Questions et TP'), t('questions', 'questions')]],
    t('Search any structure, process or key term across your lessons, models, questions and practicals.', 'Cherchez une structure, un processus ou un mot clé dans vos leçons, modèles, questions et travaux pratiques.')),
  practical: F('practical', t('No laboratory to practise in', 'Pas de laboratoire pour s’exercer'), t('Practicals with real readings', 'Des travaux pratiques avec de vraies mesures'),
    [[t('Real readings, step by step', 'Vraies mesures, pas à pas'), t('readings', 'mesures')], [t('Results explained', 'Résultats expliqués'), t('results', 'résultats')], [t('An examiner’s note', 'La note de l’examinateur'), t('examiner', 'examinateur')]],
    t('Do practicals with real readings, step by step, then see what your results mean, with an examiner’s note for Paper 3.', 'Faites des travaux pratiques avec de vraies mesures, pas à pas, puis voyez ce que vos résultats signifient, avec la note de l’examinateur pour l’épreuve 3.')),
  workspace: F('workspace', t('Stuck on a question at night', 'Bloqué sur une question le soir'), t('Type any question, see it solved', 'Tapez une question, voyez-la résolue'),
    [[t('Any question', 'N’importe quelle question'), t('question', 'question')], [t('Solved on the board', 'Résolue au tableau'), t('board', 'tableau')], [t('Explained aloud', 'Expliquée à voix haute'), t('explained', 'expliquée')]],
    t('Stuck on a question? Type it in the workspace, and it is solved on the board, step by step, and explained out loud.', 'Bloqué sur une question ? Tapez-la dans l’espace de travail : elle est résolue au tableau, étape par étape, et expliquée à voix haute.')),
  study: F('study', t('No one to ask after class', 'Personne à qui demander après les cours'), t('A tutor for every question', 'Un tuteur pour chaque question'),
    [[t('Ask anything', 'Demandez tout'), t('ask', 'demandez')], [t('Photos and documents', 'Photos et documents'), t('photo', 'photo')], [t('Step by step', 'Étape par étape'), t('step', 'étape')]],
    t('Ask the tutor anything, or add a photo of your exercise book or a document, and it solves and explains each question step by step.', 'Demandez tout au tuteur, ou ajoutez une photo de votre cahier ou un document : il résout et explique chaque question, étape par étape.')),
  tests: strip(LIB.tests),
  papers: strip(LIB.papers),
  board: strip(LIB.board),
  written: F('written', t('Long answers no one marks', 'Des réponses longues que personne ne corrige'), t('Your written answers, marked', 'Vos réponses écrites, corrigées'),
    [[t('Type it or take a photo', 'Tapez ou photographiez'), t('photo', 'photo')], [t('Marks got and missed', 'Points obtenus et manqués'), t('marks', 'points')]],
    t('Write your answer as in the exam, type it or take a photo of your handwriting, and see the marks you got and the marks you missed.', 'Écrivez votre réponse comme à l’examen, tapez-la ou photographiez votre écriture, et voyez les points obtenus et les points manqués.'), 'paper'),
  standing: F('standing', t('Not knowing your level before the exam', 'Ne pas connaître son niveau avant l’examen'), t('Where you stand, and what to practise', 'Où vous en êtes, et quoi travailler'),
    [[t('Your Paper 1 average', 'Votre moyenne à l’épreuve 1'), t('average', 'moyenne')], [t('A grade estimate', 'Une estimation de note'), t('grade', 'note')], [t('Your weakest topic', 'Votre thème le plus faible'), t('weakest', 'faible')]],
    t('Exams shows where you stand: your Paper 1 average, the grade it is around, and your weakest topic to practise next.', 'Examens montre où vous en êtes : votre moyenne à l’épreuve 1, la note qu’elle donne à peu près, et votre thème le plus faible à travailler.'), 'paper'),
  offline: F('offline', t('Data bundles that run out', 'Des forfaits internet qui s’épuisent'), t('Works without data', 'Fonctionne sans données'),
    [[t('Lessons and quizzes offline', 'Leçons et quiz hors ligne'), t('lessons', 'leçons')], [t('Download explanations', 'Téléchargez les explications'), t('download', 'téléchargez')]],
    t('Lessons, diagrams, quizzes and Paper 1 already work without data, and you can download the explanations and 3D models too.', 'Les leçons, les schémas, les quiz et l’épreuve 1 marchent déjà sans données, et vous pouvez télécharger les explications et les modèles 3D.')),
  reminders: F('notif', t('Forgetting work and study time', 'Oublier les devoirs et l’heure d’étude'), t('Reminders that keep you going', 'Des rappels pour tenir le rythme'),
    [[t('New work from teachers', 'Le travail des enseignants'), t('teacher', 'enseignant')], [t('Your study time', 'Votre heure d’étude'), t('study', 'étude')], [t('A summary of your week', 'Le résumé de la semaine'), t('week', 'semaine')]],
    t('Reminders keep you going: new work from your teacher, your study time every day, and a summary of your week.', 'Les rappels vous font tenir le rythme : le travail donné par l’enseignant, votre heure d’étude chaque jour, et le résumé de votre semaine.')),
  plan: F('settings', t('Revising without a plan', 'Réviser sans plan'), t('Your own study plan', 'Votre propre plan d’étude'),
    [[t('Target grade', 'Note visée'), t('grade', 'note')], [t('Minutes each day', 'Minutes par jour'), t('day', 'jour')], [t('Reminder emails', 'Rappels par e-mail'), t('emails', 'e-mails')]],
    t('Set your target grade, your study time each day and your reminder, and get emails for unfinished work and your exam countdown.', 'Fixez votre note visée, votre temps d’étude par jour et votre rappel, et recevez des e-mails pour le travail inachevé et le compte à rebours de l’examen.')),
  languages: strip(LIB.languages),
  teacher: strip(LIB.teacher),
  tquiz: F('tquiz', t('Hours to prepare a quiz', 'Des heures pour préparer un quiz'), t('A quiz for the whole class, in one tap', 'Un quiz pour toute la classe, en un geste'),
    [[t('Any topic of your class', 'Tout thème de votre classe'), t('topic', 'thème')], [t('Sent to every student', 'Envoyé à chaque élève'), t('student', 'élève')]],
    t('Teachers set a quiz on any topic of their class in one tap, and it is sent to every student.', 'Les enseignants donnent un quiz sur n’importe quel thème de leur classe en un geste, et il est envoyé à chaque élève.'), 'teacher'),
  tassist: F('tassist', t('Evenings spent writing lessons and tests', 'Des soirées à écrire leçons et contrôles'), t('An assistant for every teacher', 'Un assistant pour chaque enseignant'),
    [[t('Tests with a marking guide', 'Contrôles avec barème'), t('tests', 'contrôles')], [t('Lesson notes and plans', 'Fiches et plans de leçon'), t('lesson', 'leçon')]],
    t('The teachers’ assistant solves questions with a marking guide, and writes tests, lesson notes and lesson plans.', 'L’assistant des enseignants résout les questions avec un barème, et rédige des contrôles, des fiches et des plans de leçon.'), 'teacher'),
  parent: strip(LIB.parent),
  preport: F('preport', t('Not knowing how to help at home', 'Ne pas savoir comment aider à la maison'), t('How to help, and a report every week', 'Comment aider, et un rapport chaque semaine'),
    [[t('What is due', 'Le travail à rendre'), t('due', 'rendre')], [t('How you can help', 'Comment aider'), t('help', 'aider')], [t('A PDF report', 'Un rapport PDF'), t('report', 'rapport')]],
    t('Parents see what is due, what is going well, how they can help, and can download a report as a PDF.', 'Les parents voient le travail à rendre, ce qui va bien, comment aider, et peuvent télécharger un rapport en PDF.'), 'parent'),
};

export const FILM_ORDER = ['signup', 'setup', 'progress', 'learn', 'lessons', 'diagram', 'models', 'search', 'practical', 'workspace', 'study', 'tests', 'papers', 'board', 'written', 'standing', 'offline', 'reminders', 'plan', 'languages', 'teacher', 'tquiz', 'tassist', 'parent', 'preport'];

const features = FILM_ORDER.map((id) => FILM_FEATURES[id]);
const clips = { ...LIB_CLIPS, ...FILM_CLIPS };
const need = [...new Set(['home', 'lesson', ...features.flatMap((f) => [f.clip, f.side])].filter(Boolean))];
// a continuing clip is recorded right after the one it continues
const ordered = need.filter((c) => c !== 'setup').flatMap((c) => (c === 'signup' ? ['signup', 'setup'] : [c]));

export default {
  ...base,
  id: 'film',
  kind: 'commercial',
  showWholeClips: true,
  title: t('Klass8: the complete tour', 'Klass8 : la visite complète'),
  summary: t(
    'Everything Klass8 does for students, teachers and parents, from the first screen to the weekly report, shown on the real app.',
    'Tout ce que Klass8 fait pour les élèves, les enseignants et les parents, du premier écran au rapport de la semaine, montré sur la vraie application.'
  ),
  clips: Object.fromEntries(ordered.map((c) => [c, clips[c]])),
  features,
  cta: {
    headline: t('Available on Google Play and the App Store', 'Disponible sur Google Play et l’App Store'),
    url: 'klass8.com/app',
    say: t('Klass8 is available on Google Play and the App Store, and on the web at klass8.com/app. Start today.', 'Klass8 est disponible sur Google Play et l’App Store, et sur le web à klass8.com/app. Commencez dès aujourd’hui.'),
  },
  thumb: { title: t('Everything Klass8 does, explained', 'Tout Klass8, expliqué'), clip: 'workspace', side: 'diagram' },
};
