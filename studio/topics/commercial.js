// The Klass8 commercial (60 to 90 seconds), as data. Every claim here is
// something the app does today, proven by the clip shown with it (recorded in
// the demo school, never production). No prices, user counts or awards.
//
// Spine: hook (the pain, no logo) -> reveal -> one benefit per scene, each
// proven by real footage -> who it is for -> call to action.
const t = (en, fr) => ({ en, fr });

export default {
  id: 'commercial',
  kind: 'commercial',
  title: t('Klass8: learn, practise and excel, from Form 1 to Upper Sixth', 'Klass8 : apprendre, s’exercer et exceller, de la Form 1 à l’Upper Sixth'),
  summary: t(
    'Every class from Form 1 to Upper Sixth: lessons that follow the syllabus, practice papers, answers marked at once and solved on the board, with teachers and parents following progress.',
    'Toutes les classes, de la Form 1 à l’Upper Sixth : des leçons selon le programme, des épreuves d’entraînement, des réponses corrigées tout de suite et résolues au tableau, avec le suivi des enseignants et des parents.'
  ),

  // Short clips of the real app (8 to 12 s each). setup runs first and is not
  // filmed; the clip starts once the screen has settled. account is the demo
  // account (the French take uses the *_fr accounts, with the app in French).
  clips: {
    home: {
      account: 'student',
      // each clip starts on a loaded screen: setup waits for what it films
      setup: [{ op: 'expect', target: { text: t('From your teacher', 'De votre enseignant') } }],
      ops: [{ op: 'wait', ms: 1400 }, { op: 'scroll', by: 340 }, { op: 'wait', ms: 1600 }, { op: 'scroll', by: 300 }, { op: 'wait', ms: 1800 }],
    },
    lesson: {
      account: 'student',
      setup: [{ op: 'expect', target: { anyText: [t('Start lesson', 'Commencer la leçon'), t('Review lesson', 'Revoir la leçon')] } }, { op: 'scroll', by: 240 }],
      ops: [
        { op: 'wait', ms: 700 },
        // the home card offers the next lesson, or one to review, depending on the day
        { op: 'tap', target: { anyText: [t('Start lesson', 'Commencer la leçon'), t('Review lesson', 'Revoir la leçon')] } },
        { op: 'wait', ms: 2200 },
        { op: 'scroll', by: 380 },
        { op: 'wait', ms: 1800 },
        { op: 'scroll', by: 380 },
        { op: 'wait', ms: 1400 },
      ],
    },
    paper: {
      account: 'student',
      setup: [{ op: 'tap', target: { text: t('Past papers', 'Annales'), exact: true } }, { op: 'tap', target: { text: t('Practice papers', 'Épreuves d’entraînement'), exact: true } }],
      ops: [
        { op: 'wait', ms: 900 },
        { op: 'tap', target: { text: t('Biology', 'Biologie'), exact: true } },
        { op: 'wait', ms: 900 },
        { op: 'scroll', by: 300 },
        { op: 'wait', ms: 700 },
        { op: 'tap', target: { text: t('Biology Paper 1, Set 1', 'Biologie Épreuve 1, Série 1'), exact: true } },
        { op: 'wait', ms: 1800 },
        { op: 'scroll', by: 420 },
        { op: 'wait', ms: 1600 },
      ],
    },
    board: {
      account: 'student',
      setup: [
        { op: 'tap', target: { text: t('Past papers', 'Annales'), exact: true } },
        { op: 'tap', target: { text: t('Practice papers', 'Épreuves d’entraînement'), exact: true } },
        { op: 'tap', target: { text: t('Biology', 'Biologie'), exact: true } },
        { op: 'tap', target: { text: t('Biology Paper 1, Set 1', 'Biologie Épreuve 1, Série 1'), exact: true } },
        { op: 'tap', target: { text: 'Malaria is caused by:', exact: true } },
      ],
      ops: [
        { op: 'wait', ms: 900 },
        // the right answer (C), so the take shows the paper marking it correct
        { op: 'tap', target: { text: 'A protoctist called Plasmodium', exact: true } },
        { op: 'wait', ms: 1300 },
        { op: 'tap', target: { text: t('Board', 'Tableau'), exact: true } },
        { op: 'wait', ms: 500 },
        { op: 'scroll', by: 430 },
        { op: 'wait', ms: 5200 },
      ],
    },
    teacher: {
      account: 'teacher',
      setup: [{ op: 'expect', target: { text: t('Form 5 Science A', 'Form 5 Sciences B'), exact: true } }],
      ops: [
        { op: 'wait', ms: 1000 },
        { op: 'tap', target: { text: t('Form 5 Science A', 'Form 5 Sciences B'), exact: true } },
        { op: 'wait', ms: 1800 },
        { op: 'scroll', by: 360 },
        { op: 'wait', ms: 1500 },
        { op: 'scroll', by: 420 },
        { op: 'wait', ms: 1600 },
      ],
    },
    parent: {
      account: 'parent',
      setup: [{ op: 'expect', target: { text: t('Precious Tabi', 'Sandrine Mbarga'), exact: true } }],
      ops: [
        { op: 'wait', ms: 1100 },
        { op: 'tap', target: { text: t('Precious Tabi', 'Sandrine Mbarga'), exact: true } },
        { op: 'wait', ms: 1800 },
        { op: 'scroll', by: 340 },
        { op: 'wait', ms: 1600 },
        { op: 'scroll', by: 380 },
        { op: 'wait', ms: 1500 },
      ],
    },
  },

  // 1. The hook: the pain, one line at a time (each line is also what is said).
  hook: [
    { text: t('Exams are coming.', 'Les examens approchent.'), key: t('Exams', 'examens') },
    { text: t('Your notes are everywhere.', 'Vos notes sont partout.'), key: t('everywhere.', 'partout.') },
    { text: t('And nobody marks your practice.', 'Et personne ne corrige vos exercices.'), key: t('marks', 'corrige') },
  ],

  // 2. The reveal.
  reveal: {
    say: t('Meet Klass8. Every class, from Form 1 to Upper Sixth, in one app.', 'Voici Klass8. Toutes les classes, de la Form 1 à l’Upper Sixth, dans une seule application.'),
    tagline: t(['Learn.', 'Practise.', 'Excel.'], ['Apprendre.', 'S’exercer.', 'Exceller.']),
    clip: 'home',
    side: 'lesson',
  },

  // 3. One benefit per scene, each proven by a clip.
  features: [
    {
      clip: 'lesson',
      side: 'home',
      problem: t('Notes scattered across old exercise books', 'Des notes éparpillées dans de vieux cahiers'),
      headline: t('Every lesson of your syllabus, in order', 'Chaque leçon de votre programme, dans l’ordre'),
      chips: [
        { text: t('Form 1 to Upper Sixth', 'De la Form 1 à l’Upper Sixth'), cue: t('syllabus', 'programme') },
        { text: t('Labelled diagrams', 'Schémas légendés'), cue: t('diagrams', 'schémas') },
        { text: t('English and French', 'Anglais et français'), cue: t('English', 'français') },
      ],
      say: t(
        'Every lesson follows your class syllabus, with clear labelled diagrams, in English or French.',
        'Chaque leçon suit le programme de votre classe, avec des schémas légendés, en français ou en anglais.'
      ),
    },
    {
      clip: 'paper',
      side: 'board',
      problem: t('No real exam practice before the day', 'Aucun vrai entraînement avant le jour J'),
      headline: t('Full practice papers in the GCE format', 'Des épreuves complètes au format GCE'),
      chips: [
        { text: t('Paper 1 and Paper 2', 'Épreuves 1 et 2'), cue: t('papers', 'épreuves') },
        { text: t('Every answer explained', 'Chaque réponse expliquée'), cue: t('explained', 'expliquée') },
        { text: t('Saved papers work offline', 'Hors ligne une fois gardées'), cue: t('internet', 'internet') },
      ],
      say: t(
        'Sit full practice papers in the GCE format. Every answer is explained, and saved papers work without internet.',
        'Composez des épreuves complètes au format GCE. Chaque réponse est expliquée, et les épreuves gardées marchent sans internet.'
      ),
    },
    {
      clip: 'board',
      side: 'paper',
      problem: t('Never sure if your answer is right', 'Jamais sûr que votre réponse soit juste'),
      headline: t('Get marked at once, then see every step', 'Corrigé tout de suite, puis chaque étape'),
      chips: [
        { text: t('Marked at once', 'Corrigé tout de suite'), cue: t('once', 'suite') },
        { text: t('Solved on the board', 'Résolu au tableau'), cue: t('board', 'tableau') },
        { text: t('Step by step', 'Étape par étape'), cue: t('step', 'étape') },
      ],
      say: t(
        'Pick an answer and know at once if you are right. Then watch it solved on the board, step by step.',
        'Choisissez une réponse et sachez tout de suite si elle est juste. Puis regardez la solution au tableau, étape par étape.'
      ),
    },
    {
      clip: 'teacher',
      side: 'parent',
      problem: t('No way to follow forty students', 'Impossible de suivre quarante élèves'),
      headline: t('Every student’s progress in one class view', 'Les progrès de chaque élève, en un coup d’œil'),
      chips: [
        { text: t('Set quizzes and papers', 'Quiz et épreuves à donner'), cue: t('work', 'travail') },
        { text: t('Scores for each student', 'Les notes de chaque élève'), cue: t('scores', 'notes') },
        { text: t('Who has done the work', 'Qui a fait le travail'), cue: t('done', 'fait') },
      ],
      say: t(
        'Teachers set work for the class, and see each student’s mastery, scores, and who has done it.',
        'Les enseignants donnent du travail à la classe, et voient la maîtrise, les notes, et qui l’a fait.'
      ),
    },
    {
      clip: 'parent',
      side: 'teacher',
      problem: t('Is my child really revising?', 'Mon enfant révise-t-il vraiment ?'),
      headline: t('Parents see the work as it happens', 'Les parents suivent le travail, au jour le jour'),
      chips: [
        { text: t('Minutes this week', 'Minutes cette semaine'), cue: t('time', 'temps') },
        { text: t('Scores by subject', 'Les notes par matière'), cue: t('subject', 'matière') },
        { text: t('A report every week', 'Un rapport chaque semaine'), cue: t('report', 'rapport') },
      ],
      say: t(
        'Parents see study time, scores by subject and what is due, with a report every week.',
        'Les parents voient le temps d’étude, les notes par matière et le travail à rendre, avec un rapport chaque semaine.'
      ),
    },
  ],

  // 4. Who it is for.
  roles: {
    headline: t('One app for the whole school', 'Une application pour toute l’école'),
    chips: [t('Students', 'Élèves'), t('Teachers', 'Enseignants'), t('Parents', 'Parents'), t('Schools', 'Écoles')],
    say: t('For students, teachers and parents, from Form 1 to Upper Sixth.', 'Pour les élèves, les enseignants et les parents, de la Form 1 à l’Upper Sixth.'),
    clip: 'home',
  },

  // 5. The call to action (no claim that cannot be checked).
  cta: {
    headline: t('Start revising today', 'Commencez à réviser aujourd’hui'),
    url: 'klass8.com/app',
    say: t('Go to klass8.com/app and start today.', 'Rendez-vous sur klass8.com/app, et commencez dès aujourd’hui.'),
  },

  thumb: { title: t('Every lesson, Form 1 to Upper Sixth', 'Chaque leçon, de la Form 1 à l’Upper Sixth'), clip: 'lesson', side: 'paper' },
};
