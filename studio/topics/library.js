// The feature library: every benefit the Studio can show, each with the clip
// that proves it. Commercials are composed from it: the standard commercial,
// the full commercial (everything), and videos asked for in plain words
// ("focus on teachers, 45 seconds"). Claims stay what the app does today.
import base from './commercial.js';

const t = (en, fr) => ({ en, fr });
const F = Object.fromEntries(base.features.map((f) => [f.clip, f]));

export const FEATURES = {
  lessons: { ...F.lesson, keywords: ['lesson', 'lessons', 'syllabus', 'notes', 'diagram', 'diagrams', 'learn', 'class', 'form', 'leçon', 'cours', 'programme'] },
  tests: {
    clip: 'tests',
    side: 'paper',
    problem: t('Class tests that come too fast', 'Des contrôles qui arrivent trop vite'),
    headline: t('Sequence and end-of-term tests, timed like the real thing', 'Séquences et examens de fin de trimestre, chronométrés'),
    chips: [
      { text: t('Sequence tests', 'Tests de séquence'), cue: t('sequence', 'séquence') },
      { text: t('End-of-term tests', 'Fin de trimestre'), cue: t('term', 'trimestre') },
      { text: t('Marked out of 20', 'Notés sur 20'), cue: t('marked', 'notés') },
    ],
    say: t(
      'Practise the sequence tests and end-of-term tests of your own class, timed like the real thing and marked out of twenty.',
      'Entraînez-vous aux séquences et aux examens de fin de trimestre de votre classe, chronométrés et notés sur vingt.'
    ),
    keywords: ['test', 'tests', 'sequence', 'term', 'exam', 'exams', 'timer', 'timed', 'marks', 'séquence', 'trimestre', 'examen'],
  },
  papers: { ...F.paper, keywords: ['paper', 'papers', 'gce', 'practice', 'past', 'offline', 'internet', 'download', 'épreuve', 'épreuves', 'hors ligne'] },
  board: {
    ...F.board,
    chips: [
      { text: t('Marked at once', 'Corrigé tout de suite'), cue: t('once', 'suite') },
      { text: t('Solved on the board', 'Résolu au tableau'), cue: t('board', 'tableau') },
      { text: t('Read aloud, step by step', 'Lu à voix haute'), cue: t('aloud', 'voix') },
    ],
    say: t(
      'Pick an answer and know at once if you are right. Then watch it solved on the board, step by step, read aloud as it is written.',
      'Choisissez une réponse et sachez tout de suite si elle est juste. Puis regardez la solution au tableau, étape par étape, lue à voix haute.'
    ),
    keywords: ['board', 'solve', 'solved', 'solution', 'explain', 'explains', 'aloud', 'voice', 'answer', 'mark', 'marked', 'correct', 'real time', 'tableau', 'solution', 'voix'],
  },
  progress: {
    clip: 'home',
    side: 'lesson',
    problem: t('No idea how much is left to revise', 'Aucune idée de ce qu’il reste à réviser'),
    headline: t('Your progress, every day', 'Vos progrès, chaque jour'),
    chips: [
      { text: t('Days to your exam', 'Jours avant l’examen'), cue: t('days', 'jours') },
      { text: t('Mastery by subject', 'Maîtrise par matière'), cue: t('mastered', 'maîtrise') },
      { text: t('Your study streak', 'Votre série d’études'), cue: t('streak', 'série') },
    ],
    say: t(
      'Your home page shows your next lesson, the days left before your exam, how much you have mastered and your study streak.',
      'Votre page d’accueil montre la prochaine leçon, les jours avant l’examen, votre maîtrise et votre série d’études.'
    ),
    keywords: ['progress', 'home', 'streak', 'mastery', 'days', 'motivation', 'daily', 'progrès', 'accueil', 'série'],
  },
  languages: {
    clip: 'language',
    side: 'home',
    problem: t('Apps that speak only one language', 'Des applications dans une seule langue'),
    headline: t('All of Klass8 in English or French', 'Tout Klass8 en anglais ou en français'),
    chips: [
      { text: t('Choose at the start', 'Au premier écran'), cue: t('choose', 'choisissez') },
      { text: t('Change it any time', 'Modifiable à tout moment'), cue: t('change', 'changer') },
    ],
    say: t('Choose English or French when you start, and change it any time in your settings.', 'Choisissez le français ou l’anglais au départ, et changez à tout moment dans les réglages.'),
    keywords: ['language', 'languages', 'french', 'english', 'bilingual', 'langue', 'français', 'anglais'],
  },
  teacher: { ...F.teacher, keywords: ['teacher', 'teachers', 'class', 'classes', 'students', 'school', 'work', 'homework', 'enseignant', 'professeur', 'classe'] },
  parent: { ...F.parent, keywords: ['parent', 'parents', 'child', 'children', 'report', 'family', 'enfant', 'rapport'] },
};

export const CLIPS = {
  ...base.clips,
  tests: {
    account: 'student',
    setup: [{ op: 'tap', target: { anyText: ['Exams', 'Examens'] } }, { op: 'tap', target: { anyText: [t('Biology', 'Biologie')] } }, { op: 'expect', target: { anyText: [t('Sequence 1', 'Séquence 1')] } }],
    ops: [
      { op: 'wait', ms: 700 },
      { op: 'scroll', by: 260 },
      { op: 'wait', ms: 600 },
      { op: 'tap', target: { anyText: [t('Sequence 1', 'Séquence 1')] } },
      { op: 'wait', ms: 1600 },
      // a new paper each time: pick option C of the first question
      { op: 'tap', target: { text: 'C', exact: true } },
      { op: 'wait', ms: 1400 },
    ],
  },
  language: {
    account: null,
    setup: [],
    ops: [{ op: 'wait', ms: 600 }, { op: 'tap', target: { anyText: ['Get started', 'Commencer'] } }, { op: 'wait', ms: 1100 }, { op: 'tap', target: { text: 'Français', exact: true } }, { op: 'wait', ms: 1500 }, { op: 'tap', target: { text: 'English', exact: true } }, { op: 'wait', ms: 1400 }],
  },
};

export const ORDER = ['lessons', 'tests', 'papers', 'board', 'progress', 'languages', 'teacher', 'parent'];

// The seconds a commercial with n benefits lasts, about (hook, reveal, roles, call to action, ~8.8 s each).
export const lengthFor = (n) => Math.round(27 + n * 8.8);
export const countFor = (seconds) => Math.max(2, Math.min(ORDER.length, Math.round((seconds - 27) / 8.8)));

// A commercial from the library. spec: { id, features: [ids], title?, summary?, hook? }
export function compose(spec) {
  const ids = (spec.features || []).filter((id) => FEATURES[id]);
  const features = ids.map((id) => {
    const { keywords, ...f } = FEATURES[id];
    return f;
  });
  const need = new Set([base.reveal.clip, base.reveal.side, base.roles.clip, ...features.flatMap((f) => [f.clip, f.side])].filter(Boolean));
  const clips = Object.fromEntries([...need].map((c) => [c, CLIPS[c]]));
  return {
    ...base,
    id: spec.id || 'commercial-custom',
    title: spec.title || base.title,
    summary: spec.summary || base.summary,
    hook: spec.hook || base.hook,
    clips,
    features,
    thumb: spec.thumb || base.thumb,
  };
}

// Picks benefits for a request in plain words (no AI needed): the features
// whose words appear in it, in the library's order, then the rest by order
// until the length is reached.
export function pickFeatures(prompt, seconds) {
  const text = ` ${String(prompt || '').toLowerCase()} `;
  const n = countFor(seconds || 60);
  const score = (id) => FEATURES[id].keywords.reduce((a, k) => a + (text.includes(` ${k}`) || text.includes(`${k} `) ? 1 : 0), 0);
  // what was asked for comes first (all of it), then the rest in order
  const hit = ORDER.filter((id) => score(id) > 0).sort((a, b) => score(b) - score(a));
  return [...new Set([...hit, ...ORDER])].slice(0, Math.max(n, hit.length, 2));
}
