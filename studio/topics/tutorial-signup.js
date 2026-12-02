// Tutorial: create a Klass8 account and set it up (student), step by step.
// One continuous session in the demo school: each step is a clip that carries
// on from the one before (continue: true), so the video shows the real flow.
const t = (en, fr) => ({ en, fr });
const name = t('Grace Ndi', 'Aïcha Bello');
const phone = t('670555123', '670555124');
const email = t('grace.ndi@demo.klass8.test', 'aicha.bello@demo.klass8.test');

export default {
  id: 'tutorial-signup',
  kind: 'tutorial',
  title: t('Create your Klass8 account', 'Créer votre compte Klass8'),
  summary: t(
    'How a student creates a Klass8 account and sets it up: language, account, class, subjects and school.',
    'Comment un élève crée son compte Klass8 et le règle : langue, compte, classe, matières et école.'
  ),
  intro: { say: t('Here is how to create your Klass8 account, step by step.', 'Voici comment créer votre compte Klass8, étape par étape.') },
  clips: {
    start: {
      account: null,
      setup: [],
      // a new phone shows the app in English until the language is chosen
      ops: [{ op: 'wait', ms: 600 }, { op: 'tap', target: { anyText: ['Get started', 'Commencer'] } }, { op: 'wait', ms: 900 }, { op: 'tap', target: { text: t('English', 'Français'), exact: true } }, { op: 'wait', ms: 500 }, { op: 'tap', target: { anyText: ['Continue', 'Continuer'] } }, { op: 'wait', ms: 900 }],
    },
    account: {
      continue: true,
      ops: [
        { op: 'type', target: { placeholder: t('As written on your school register', 'Comme sur le registre de l’école') }, value: name },
        { op: 'type', target: { placeholder: t('6XX XX XX XX', '6XX XX XX XX') }, value: phone },
        { op: 'type', target: { placeholder: t('name@gmail.com', 'name@gmail.com') }, value: email, quick: true },
        { op: 'type', target: { css: 'input[type="password"]', last: true }, value: 'Klass8-demo-2026', quick: true },
        { op: 'tap', target: { css: '[role="checkbox"]', last: true } },
        { op: 'wait', ms: 400 },
        { op: 'tap', target: { text: t('Create account', 'Créer le compte'), exact: true } },
        { op: 'wait', ms: 1200 },
      ],
    },
    role: {
      continue: true,
      ops: [{ op: 'wait', ms: 500 }, { op: 'tap', target: { text: t('Student', 'Élève'), exact: true } }, { op: 'wait', ms: 500 }, { op: 'tap', target: { text: t('Continue', 'Continuer'), exact: true } }, { op: 'wait', ms: 900 }],
    },
    kind: {
      continue: true,
      ops: [{ op: 'wait', ms: 500 }, { op: 'tap', target: { text: t('General school', 'Enseignement général'), exact: true } }, { op: 'wait', ms: 400 }, { op: 'tap', target: { text: t('Continue', 'Continuer'), exact: true } }, { op: 'wait', ms: 900 }],
    },
    form: {
      continue: true,
      ops: [{ op: 'wait', ms: 500 }, { op: 'tap', target: { text: t('Form 3', 'Form 3'), exact: true } }, { op: 'wait', ms: 400 }, { op: 'tap', target: { text: t('Continue', 'Continuer'), exact: true } }, { op: 'wait', ms: 900 }],
    },
    subjects: {
      continue: true,
      ops: [
        { op: 'wait', ms: 500 },
        { op: 'tap', target: { text: t('Chemistry', 'Chimie'), exact: true } },
        { op: 'tap', target: { text: t('Physics', 'Physique'), exact: true } },
        { op: 'wait', ms: 400 },
        { op: 'tap', target: { text: t('Continue', 'Continuer'), exact: true } },
        { op: 'wait', ms: 900 },
      ],
    },
    school: {
      continue: true,
      ops: [{ op: 'wait', ms: 500 }, { op: 'tap', target: { text: t('Sunrise Bilingual College', 'Sunrise Bilingual College'), exact: true } }, { op: 'wait', ms: 400 }, { op: 'tap', target: { text: t('Continue', 'Continuer'), exact: true } }, { op: 'wait', ms: 1600 }],
    },
    done: {
      continue: true,
      ops: [{ op: 'wait', ms: 1200 }, { op: 'tap', target: { text: t('Get started', 'Commencer'), exact: true } }, { op: 'wait', ms: 2200 }, { op: 'scroll', by: 320 }, { op: 'wait', ms: 1200 }],
    },
  },
  steps: [
    { clip: 'start', title: t('Open Klass8 and choose your language', 'Ouvrez Klass8 et choisissez la langue'), say: t('Open Klass8, tap Get started, and choose English or French.', 'Ouvrez Klass8, touchez Get started, puis choisissez Français.') },
    { clip: 'account', title: t('Type your name, number and a password', 'Votre nom, votre numéro et un mot de passe'), say: t('Type your full name, your phone number, your email if you have one, and a password. Accept the terms, then tap Create account.', 'Tapez votre nom complet, votre numéro, votre e-mail si vous en avez un, et un mot de passe. Acceptez les conditions, puis touchez Créer le compte.') },
    { clip: 'role', title: t('Say who will use the account', 'Dites qui utilise le compte'), say: t('Choose Student. Parents and teachers choose their own role.', 'Choisissez Élève. Les parents et les enseignants choisissent leur rôle.') },
    { clip: 'kind', title: t('Choose your kind of school', 'Choisissez votre type d’école'), say: t('Choose General school for the Ordinary and Advanced Level.', 'Choisissez l’enseignement général pour le niveau ordinaire et avancé.') },
    { clip: 'form', title: t('Pick your class', 'Choisissez votre classe'), say: t('Pick your class, from Form 1 to Upper Sixth. Your lessons follow its programme.', 'Choisissez votre classe, de la Form 1 à l’Upper Sixth. Vos cours suivent son programme.') },
    { clip: 'subjects', title: t('Tick your subjects', 'Cochez vos matières'), say: t('Tick every subject you take. You can change them at any time.', 'Cochez chaque matière que vous suivez. Vous pourrez les changer à tout moment.') },
    { clip: 'school', title: t('Link your school', 'Reliez votre école'), say: t('Find your school so your teacher can send you work.', 'Trouvez votre école pour que votre enseignant puisse vous envoyer du travail.') },
    { clip: 'done', title: t('You are ready to learn', 'Vous êtes prêt à apprendre'), say: t('That is it. Your home page shows your next lesson and your progress.', 'C’est tout. Votre page d’accueil montre votre prochaine leçon et vos progrès.') },
  ],
  cta: {
    headline: t('Create your account today', 'Créez votre compte aujourd’hui'),
    url: 'klass8.com/app',
    say: t('Go to klass8.com/app and create your account.', 'Rendez-vous sur klass8.com/app et créez votre compte.'),
  },
  thumb: { title: t('Create your account, step by step', 'Créer votre compte, étape par étape'), clip: 'done', side: 'subjects' },
};
