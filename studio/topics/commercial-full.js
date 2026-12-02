// The full commercial: everything Klass8 does, each benefit shown on the
// real app. Kept for good (it is on the public website).
import { compose, ORDER } from './library.js';

const t = (en, fr) => ({ en, fr });

export default compose({
  id: 'commercial-full',
  features: ORDER,
  title: t('Klass8: everything it does, from Form 1 to Upper Sixth', 'Klass8 : tout ce qu’il fait, de la Form 1 à l’Upper Sixth'),
  summary: t(
    'The whole app in one film: lessons by syllabus, sequence and end-of-term tests, practice papers, answers marked at once and solved on the board, progress, English or French, and the teacher and parent views.',
    'Toute l’application en un film : leçons selon le programme, séquences et examens de fin de trimestre, épreuves d’entraînement, réponses corrigées et résolues au tableau, progrès, français ou anglais, et les espaces enseignant et parent.'
  ),
  thumb: { title: t('Everything Klass8 does', 'Tout ce que fait Klass8'), clip: 'board', side: 'paper' },
});
