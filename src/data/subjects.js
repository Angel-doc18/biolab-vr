// The subjects the app teaches, Ordinary and Advanced Level: the sciences and
// mathematics, and other school subjects. Codes are the GCE Board subject codes;
// durations follow the Board's examination timetable. A subject with `classes`
// is offered only to those classes while its later classes are being written;
// one with `gce: false` (Home Economics) is a school subject that leads to a GCE
// paper of another name (`leadsTo`).
//
// Paper 2 practice layout per subject: Section A questions are compulsory;
// Section B offers `offered` questions of which `answer` are done. Every
// question is worth 20 marks. A subject without `p2` has no Paper 2 bank yet.
//
// A subject is switched on (`available`) once its lessons, practicals, diagrams
// and papers are complete; until then it is listed as being written.

export const SUBJECTS = [
  // ---------- Ordinary Level ----------
  {
    id: 'biology',
    code: '0510',
    level: 'O',
    available: true,
    en: 'Biology',
    fr: 'Biologie',
    p1: { count: 50, minutes: 90 },
    p2: { minutes: 150, a: 3, aSlots: ['variety', 'plants', 'ecology'], b: { offered: 4, answer: 2 } },
  },
  {
    id: 'chemistry',
    code: '0515',
    level: 'O',
    available: true,
    en: 'Chemistry',
    fr: 'Chimie',
    p1: { count: 50, minutes: 90 },
    p2: { minutes: 150, a: 3, b: { offered: 2, answer: 2 } },
  },
  {
    id: 'physics',
    code: '0580',
    level: 'O',
    available: true,
    en: 'Physics',
    fr: 'Physique',
    p1: { count: 50, minutes: 90 },
    p2: { minutes: 150, a: 3, b: { offered: 3, answer: 2 } },
  },
  {
    id: 'humanbio',
    code: '0565',
    level: 'O',
    available: true,
    // Taught from Form 3; nothing is written for Forms 1 and 2.
    classes: ['Form 3', 'Form 4', 'Form 5'],
    en: 'Human Biology',
    fr: 'Biologie humaine',
    p1: { count: 50, minutes: 90 },
    p2: { minutes: 150, a: 3, b: { offered: 4, answer: 2 } },
  },
  {
    id: 'maths',
    code: '0570',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 4', 'Form 5'],
    en: 'Mathematics',
    fr: 'Mathématiques',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'english',
    code: '0530',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5'],
    en: 'English Language',
    fr: 'Anglais',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'french',
    code: '0545',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 4', 'Form 5'],
    en: 'French',
    fr: 'Français',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'literature',
    code: '0535',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5'],
    en: 'Literature in English',
    fr: 'Littérature anglaise',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'history',
    code: '0560',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5'],
    en: 'History',
    fr: 'Histoire',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'economics',
    code: '0525',
    level: 'O',
    available: true,
    classes: ['Form 3', 'Form 4', 'Form 5'],
    en: 'Economics',
    fr: 'Économie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'commerce',
    code: '0520',
    level: 'O',
    available: true,
    classes: ['Form 3', 'Form 4', 'Form 5'],
    en: 'Commerce',
    fr: 'Commerce',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'citizenship',
    code: '0562',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 4', 'Form 5'],
    en: 'Citizenship Education',
    fr: 'Éducation à la citoyenneté',
    p1: { count: 50, minutes: 90 },
  },
  { id: 'addmaths', code: '0575', level: 'O', en: 'Additional Mathematics', fr: 'Mathématiques additionnelles' },
  {
    id: 'computer',
    code: '0595',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 2', 'Form 3', 'Form 4', 'Form 5'],
    en: 'Computer Science',
    fr: 'Informatique',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'geography',
    code: '0550',
    level: 'O',
    available: true,
    classes: ['Form 1', 'Form 2', 'Form 4', 'Form 5'],
    en: 'Geography',
    fr: 'Géographie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'homeec',
    level: 'O',
    gce: false,
    leadsTo: 'food',
    available: true,
    classes: ['Form 1', 'Form 2'],
    en: 'Home Economics',
    fr: 'Économie sociale et familiale',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'geology',
    code: '0555',
    level: 'O',
    available: true,
    classes: ['Form 4', 'Form 5'],
    en: 'Geology',
    fr: 'Géologie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'logic',
    code: '0590',
    level: 'O',
    available: true,
    classes: ['Form 3', 'Form 4', 'Form 5'],
    en: 'Logic',
    fr: 'Logique',
    p1: { count: 50, minutes: 90 },
  },
  { id: 'food', code: '0540', level: 'O', en: 'Food and Nutrition', fr: 'Alimentation et nutrition' },
  { id: 'religion', code: '0585', level: 'O', en: 'Religious Studies', fr: 'Études religieuses' },

  // ---------- Advanced Level ----------
  {
    id: 'a-biology',
    code: '0710',
    level: 'A',
    available: true,
    en: 'Biology',
    fr: 'Biologie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-chemistry',
    code: '0715',
    level: 'A',
    available: true,
    en: 'Chemistry',
    fr: 'Chimie',
    p1: { count: 50, minutes: 90 },
    // Three sections of two compulsory questions: 120 marks in 3 hours.
    p2: {
      minutes: 180,
      a: 6,
      aSlots: ['physical', 'physical', 'inorganic', 'inorganic', 'organic', 'organic'],
      b: { offered: 0, answer: 0 },
      sections: {
        physical: { en: 'Section A: physical and general chemistry', fr: 'Section A : chimie physique et générale' },
        inorganic: { en: 'Section B: inorganic chemistry', fr: 'Section B : chimie inorganique' },
        organic: { en: 'Section C: organic chemistry', fr: 'Section C : chimie organique' },
      },
      summary: {
        en: 'Six compulsory questions: two each on physical, inorganic and organic chemistry. 20 marks each.',
        fr: 'Six questions obligatoires : deux en chimie physique, deux en inorganique et deux en organique. 20 points chacune.',
      },
    },
  },
  {
    id: 'a-physics',
    code: '0780',
    level: 'A',
    available: true,
    en: 'Physics',
    fr: 'Physique',
    p1: { count: 50, minutes: 90 },
    // Section I: five short questions and one of two long ones; Section II: data
    // analysis; Section III: two of the four options. 100 marks in 3 hours.
    p2: {
      minutes: 180,
      groups: [
        { slot: 'short', count: 5, marks: 6 },
        { slot: 'long', offered: 2, answer: 1, marks: 20 },
        { slot: 'data', count: 1, marks: 20 },
        { slot: 'option', offered: 4, answer: 2, marks: 15 },
      ],
      sections: {
        short: { en: 'Section I: short questions', fr: 'Section I : questions courtes' },
        long: { en: 'Section I: long question', fr: 'Section I : question longue' },
        data: { en: 'Section II: data analysis', fr: 'Section II : analyse de données' },
        option: { en: 'Section III: options', fr: 'Section III : options' },
      },
      summary: {
        en: 'Section I: five short questions (30 marks) and one of two long questions (20); Section II: data analysis (20); Section III: two of the four options (15 each).',
        fr: 'Section I : cinq questions courtes (30 points) et une question longue sur deux (20) ; section II : analyse de données (20) ; section III : deux options sur quatre (15 chacune).',
      },
    },
  },
  {
    id: 'a-maths-mech',
    code: '0765',
    level: 'A',
    available: true,
    en: 'Pure Mathematics with Mechanics',
    fr: 'Mathématiques pures et mécanique',
    p1: { count: 40, minutes: 90 },
  },
  {
    id: 'a-maths-stat',
    code: '0770',
    level: 'A',
    available: true,
    en: 'Pure Mathematics with Statistics',
    fr: 'Mathématiques pures et statistiques',
    p1: { count: 40, minutes: 90 },
  },
  {
    id: 'a-further-maths',
    code: '0775',
    level: 'A',
    available: true,
    en: 'Further Mathematics',
    fr: 'Mathématiques approfondies',
    p1: { count: 40, minutes: 90 },
  },
  {
    id: 'a-computer',
    code: '0795',
    level: 'A',
    available: true,
    en: 'Computer Science',
    fr: 'Informatique',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-ict',
    code: '0796',
    level: 'A',
    available: true,
    en: 'Information and Communication Technology',
    fr: 'Technologies de l’information et de la communication',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-english',
    code: '0730',
    level: 'A',
    available: true,
    en: 'English Language',
    fr: 'Anglais',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-french',
    code: '0745',
    level: 'A',
    available: true,
    en: 'French',
    fr: 'Français',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-literature',
    code: '0735',
    level: 'A',
    available: true,
    en: 'Literature in English',
    fr: 'Littérature anglaise',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-history',
    code: '0760',
    level: 'A',
    available: true,
    en: 'History',
    fr: 'Histoire',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-geography',
    code: '0750',
    level: 'A',
    available: true,
    en: 'Geography',
    fr: 'Géographie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-economics',
    code: '0725',
    level: 'A',
    available: true,
    en: 'Economics',
    fr: 'Économie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-geology',
    code: '0755',
    level: 'A',
    available: true,
    en: 'Geology',
    fr: 'Géologie',
    p1: { count: 50, minutes: 90 },
  },
  {
    id: 'a-philosophy',
    code: '0790',
    level: 'A',
    available: true,
    en: 'Philosophy',
    fr: 'Philosophie',
    p1: { count: 50, minutes: 90 },
  },
  { id: 'a-food', code: '0740', level: 'A', en: 'Food Science and Nutrition', fr: 'Science alimentaire et nutrition' },
  { id: 'a-religion', code: '0785', level: 'A', en: 'Religious Studies', fr: 'Études religieuses' },
];

export const LEVELS = {
  O: { en: 'Ordinary Level', fr: 'Ordinary Level', short: 'O Level' },
  A: { en: 'Advanced Level', fr: 'Advanced Level', short: 'A Level' },
};

// Subjects open to students and teachers.
export const OPEN_SUBJECTS = SUBJECTS.filter((s) => s.available);
export const SUBJECT_IDS = SUBJECTS.map((s) => s.id);
export const OPEN_IDS = OPEN_SUBJECTS.map((s) => s.id);
export const DEFAULT_SUBJECT = 'biology';
export const subjectById = (id) => SUBJECTS.find((s) => s.id === id) || SUBJECTS[0];
export const subjectName = (id, lang) => {
  const s = subjectById(id);
  return lang === 'fr' ? s.fr : s.en;
};
export const subjectsForLevel = (level) => SUBJECTS.filter((s) => s.level === level);

// The Ordinary Level subject each Advanced Level course builds on.
const BASE = { 'a-biology': 'biology', 'a-chemistry': 'chemistry', 'a-physics': 'physics', 'a-history': 'history', 'a-geography': 'geography', 'a-economics': 'economics', 'a-geology': 'geology', 'a-philosophy': 'logic' };
const advancedOf = (id) => Object.keys(BASE).find((a) => BASE[a] === id);

// The subjects a class can take. Sixth Form students take the open Advanced
// Level courses, and keep the Ordinary Level subject while its Advanced Level
// course is still being written.
export function subjectsForClass(className) {
  if (!classById(className)) return OPEN_SUBJECTS;
  const level = classLevel(className);
  const open = OPEN_SUBJECTS.filter((s) => s.level === level && (!s.classes || s.classes.includes(className)));
  if (level === 'O') return open;
  const waiting = OPEN_SUBJECTS.filter((s) => s.level === 'O' && advancedOf(s.id) && !OPEN_IDS.includes(advancedOf(s.id)));
  return [...waiting, ...open].sort((a, b) => (BASE[a.id] || a.id).localeCompare(BASE[b.id] || b.id));
}

// A list of subjects carried over to another class: Chemistry becomes A Level
// Chemistry on moving into the Sixth Form (and back again), and subjects the
// class cannot take are dropped.
export function subjectsInClass(list, className) {
  const allowed = subjectsForClass(className).map((s) => s.id);
  const moved = (list || []).map((id) => (allowed.includes(id) ? id : [advancedOf(id), BASE[id]].find((x) => x && allowed.includes(x)) || id));
  return allowed.filter((id) => moved.includes(id));
}

// The subjects a student takes, in the order offered to their class, never empty.
export function chosenSubjects(user) {
  const list = subjectsInClass(Array.isArray(user?.subjects) ? user.subjects : [], user?.className);
  return list.length ? list : [subjectsForClass(user?.className)[0]?.id || DEFAULT_SUBJECT];
}

// "Chemistry", or "A Level Chemistry" where both levels could be listed together.
export const subjectLabel = (id, lang) => {
  const s = subjectById(id);
  const name = lang === 'fr' ? s.fr : s.en;
  return s.level === 'A' ? `A Level ${name}` : name;
};

// Secondary school classes. Form 5 sits the Ordinary Level and Upper Sixth the
// Advanced Level in June of the current school year.
export const CLASSES = [
  { id: 'Form 1', level: 'O', yearsToExam: 4 },
  { id: 'Form 2', level: 'O', yearsToExam: 3 },
  { id: 'Form 3', level: 'O', yearsToExam: 2 },
  { id: 'Form 4', level: 'O', yearsToExam: 1 },
  { id: 'Form 5', level: 'O', yearsToExam: 0 },
  { id: 'Lower Sixth', level: 'A', yearsToExam: 1 },
  { id: 'Upper Sixth', level: 'A', yearsToExam: 0 },
];
export const classById = (id) => CLASSES.find((c) => c.id === id);

// The francophone subsystem (MINESEC): the first cycle from 6e to 3e ends with
// the BEPC, the second cycle with the Probatoire (1re) and the Baccalauréat
// (Terminale). Klass8's lessons and papers follow the anglophone programme, so
// a francophone account gets the tools that serve every programme (the AI
// tutor, the board, marking) until the francophone programme is written.
export const CLASSES_FR = [
  { id: '6e', cycle: 1, yearsToExam: 3, exam: 'BEPC' },
  { id: '5e', cycle: 1, yearsToExam: 2, exam: 'BEPC' },
  { id: '4e', cycle: 1, yearsToExam: 1, exam: 'BEPC' },
  { id: '3e', cycle: 1, yearsToExam: 0, exam: 'BEPC' },
  { id: '2nde', cycle: 2, yearsToExam: 1, exam: 'Probatoire' },
  { id: '1re', cycle: 2, yearsToExam: 0, exam: 'Probatoire' },
  { id: 'Tle', cycle: 2, yearsToExam: 0, exam: 'Baccalauréat' },
];
export const classFrById = (id) => CLASSES_FR.find((c) => c.id === id);
export const classFrLabel = (id) => (id === 'Tle' ? 'Terminale' : id === '1re' ? 'Première' : id === '2nde' ? 'Seconde' : id);
// A student in a francophone class; teachers and parents who use Klass8 in French.
// The school system is chosen on its own (anglophone or francophone school);
// the app's language only translates its text. A student's class belongs to
// one system, so once they have a class it tells it (the class step saves both).
export const schoolSystemOf = (user) => {
  if (user?.role === 'student' && user?.className) return classFrById(user.className) ? 'francophone' : 'anglophone';
  return user?.schoolSystem === 'francophone' || user?.schoolSystem === 'anglophone' ? user.schoolSystem : classFrById(user?.className) ? 'francophone' : 'anglophone';
};
export const isFrancophone = (user) => !!user && schoolSystemOf(user) === 'francophone';
// The subjects of the francophone programme, mapped to the app's subjects for the AI.
export const SUBJECTS_FR = [
  { id: 'biology', fr: 'SVT (Sciences de la vie et de la Terre)', en: 'Life and Earth Sciences (SVT)' },
  { id: 'physics', fr: 'Physique', en: 'Physics' },
  { id: 'chemistry', fr: 'Chimie', en: 'Chemistry' },
  { id: 'maths', fr: 'Mathématiques', en: 'Mathematics' },
  { id: 'french', fr: 'Français', en: 'French' },
  { id: 'english', fr: 'Anglais', en: 'English' },
  { id: 'history', fr: 'Histoire', en: 'History' },
  { id: 'geography', fr: 'Géographie', en: 'Geography' },
  { id: 'computer', fr: 'Informatique', en: 'Computer science' },
  { id: 'citizenship', fr: 'Éducation à la citoyenneté', en: 'Citizenship education' },
];

// A subject's name in the student's own programme (SVT for a francophone student).
export const subjectNameFor = (id, user, lang) => {
  const fr = classFrById(user?.className) && SUBJECTS_FR.find((s) => s.id === id);
  return fr ? (lang === 'fr' ? fr.fr.replace(/ \(.*\)$/, '') : fr.en.replace(/ \(.*\)$/, '')) : subjectName(id, lang);
};

// What each subject is about, in a line (shown where a student chooses subjects).
export const SUBJECT_ABOUT = {
  english: { en: 'Reading, writing and speaking English: comprehension, essays, letters and grammar.', fr: 'Lire, écrire et parler l’anglais : compréhension, rédaction, lettres et grammaire.' },
  french: { en: 'Reading, writing and speaking French: comprehension, essays and grammar.', fr: 'Lire, écrire et parler le français : compréhension, rédaction et grammaire.' },
  maths: { en: 'Numbers, algebra, geometry, statistics and the calculations every trade uses.', fr: 'Nombres, algèbre, géométrie, statistiques et les calculs de tous les métiers.' },
  physics: { en: 'Forces, motion, energy, electricity, heat and light, and how machines use them.', fr: 'Forces, mouvement, énergie, électricité, chaleur et lumière, et leur usage dans les machines.' },
  chemistry: { en: 'Materials and how they react: metals, acids, fuels and what things are made of.', fr: 'Les matériaux et leurs réactions : métaux, acides, combustibles et composition des corps.' },
  biology: { en: 'Living things: the body, plants, health, food and the environment.', fr: 'Le vivant : le corps, les plantes, la santé, l’alimentation et l’environnement.' },
  history: { en: 'Cameroon, Africa and the world: events, causes and their effects today.', fr: 'Le Cameroun, l’Afrique et le monde : les faits, leurs causes et leurs effets.' },
  geography: { en: 'Places, maps, climate, population and resources, in Cameroon and beyond.', fr: 'Lieux, cartes, climat, population et ressources, au Cameroun et ailleurs.' },
  citizenship: { en: 'Rights, duties, institutions and life in the community.', fr: 'Droits, devoirs, institutions et vie en société.' },
  computer: { en: 'Computers and software: files, documents, spreadsheets, networks and programs.', fr: 'L’ordinateur et les logiciels : fichiers, documents, tableurs, réseaux et programmes.' },
  commerce: { en: 'Buying, selling, banking, transport and insurance: how trade works.', fr: 'Achat, vente, banque, transport et assurance : le fonctionnement du commerce.' },
  economics: { en: 'Money, prices, markets and how a country produces and shares wealth.', fr: 'Monnaie, prix, marchés et la production et le partage des richesses.' },
};
export const classLevel = (id) => classById(id)?.level || (classFrById(id)?.cycle === 2 ? 'A' : 'O');
export const userLevel = (user) => (classById(user?.className) ? classLevel(user.className) : user?.level === 'A' ? 'A' : 'O');

// The June that ends the current school year (the school year starts in September).
export function firstExamYear(now = new Date()) {
  return now.getMonth() >= 5 ? now.getFullYear() + 1 : now.getFullYear();
}
export const examYearFor = (classId, now) => firstExamYear(now) + (classById(classId)?.yearsToExam ?? classFrById(classId)?.yearsToExam ?? 0);

// "GCE O Level, June 2027" for the student's own exam.
export function examLabel(user, L) {
  const name = examName(user);
  return user?.examYear ? `${name}, ${L('June', 'juin')} ${user.examYear}` : name;
}

// The certificate a student sits: the GCE O or A Level in a general school; in a
// technical school, the Intermediate Technical Certificate (ITC) at the end of
// Form 5 or the Advanced Technical Certificate (ATC) at the end of Upper Sixth,
// both set by the GCE Board since 2018.
export function examName(user) {
  const fr = classFrById(user?.className);
  if (fr) return fr.exam;
  const level = userLevel(user);
  if (user?.schoolType === 'technical') return level === 'A' ? 'ATC' : 'ITC';
  return `GCE ${LEVELS[level].short}`;
}

// Sixth Form series of general schools: the combination of Advanced Level
// subjects a student is admitted to. Choosing one fills in its subjects, which
// the student can still change, since schools vary (S5 to S8 especially).
export const SERIES = [
  { id: 'A1', kind: 'arts', subjects: ['a-literature', 'a-history', 'a-french'] },
  { id: 'A2', kind: 'arts', subjects: ['a-history', 'a-geography', 'a-economics'] },
  { id: 'A3', kind: 'arts', subjects: ['a-history', 'a-economics', 'a-literature'] },
  { id: 'A4', kind: 'arts', subjects: ['a-economics', 'a-geography', 'a-maths-stat'] },
  { id: 'A5', kind: 'arts', subjects: ['a-literature', 'a-history', 'a-philosophy'] },
  { id: 'S1', kind: 'science', subjects: ['a-maths-mech', 'a-physics', 'a-chemistry'] },
  { id: 'S2', kind: 'science', subjects: ['a-physics', 'a-chemistry', 'a-biology'] },
  { id: 'S3', kind: 'science', subjects: ['a-maths-stat', 'a-chemistry', 'a-biology'] },
  { id: 'S4', kind: 'science', subjects: ['a-chemistry', 'a-biology', 'a-geology'] },
  { id: 'S5', kind: 'science', subjects: ['a-chemistry', 'a-computer', 'a-maths-mech'] },
  { id: 'S6', kind: 'science', subjects: ['a-maths-mech', 'a-physics', 'a-chemistry', 'a-further-maths'] },
  { id: 'S7', kind: 'science', subjects: ['a-maths-mech', 'a-physics', 'a-chemistry', 'a-biology'] },
  { id: 'S8', kind: 'science', subjects: ['a-maths-mech', 'a-physics', 'a-chemistry', 'a-biology', 'a-further-maths'] },
];
export const seriesById = (id) => SERIES.find((x) => x.id === id);
// "Literature, History, French" for a series, in the student's language.
export const seriesLine = (id, lang) => (seriesById(id)?.subjects || []).map((s) => subjectName(s, lang)).join(', ');

// Technical schools: two streams, each with its specialties (trades). Klass8
// teaches the general and related subjects; the specialty workshop subjects
// are not in the app yet.
export const STREAMS = [
  {
    id: 'industrial',
    en: 'Industrial (STI)',
    fr: 'Industriel (STI)',
    specialties: [
      { id: 'BCO', en: 'Building Construction (BCO)', fr: 'Bâtiment (BCO)' },
      { id: 'ETO', en: 'Electrical Technology (ETO)', fr: 'Électrotechnique (ETO)' },
      { id: 'MMO', en: 'Motor Mechanics (MMO)', fr: 'Mécanique automobile (MMO)' },
      { id: 'WWO', en: 'Woodwork and Carpentry (WWO)', fr: 'Menuiserie (WWO)' },
      { id: 'FFO', en: 'Fashion and Fabrics (FFO)', fr: 'Habillement (FFO)' },
    ],
    // General core plus the related subjects Klass8 teaches.
    subjects: ['english', 'french', 'maths', 'physics', 'chemistry', 'history', 'geography', 'citizenship', 'computer'],
  },
  {
    id: 'commercial',
    en: 'Commercial (STT)',
    fr: 'Tertiaire (STT)',
    specialties: [
      { id: 'ACO', en: 'Accounting (ACO)', fr: 'Comptabilité (ACO)' },
      { id: 'BSO', en: 'Business Studies (BSO)', fr: 'Action commerciale (BSO)' },
      { id: 'SSA', en: 'Secretarial Studies (SSA)', fr: 'Secrétariat (SSA)' },
      { id: 'HOT', en: 'Hotel Management and Catering', fr: 'Hôtellerie et restauration' },
      { id: 'TOU', en: 'Tourism', fr: 'Tourisme' },
    ],
    subjects: ['english', 'french', 'maths', 'history', 'geography', 'citizenship', 'commerce', 'economics', 'computer'],
  },
];
export const streamById = (id) => STREAMS.find((x) => x.id === id);

export const minutesLabel = (m, L) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r}` : `${h} ${h === 1 ? L('hour', 'heure') : L('hours', 'heures')}`;
};

// The examination a subject is sat as, for headers: "GCE Ordinary Level (0595)",
// or, for a school subject that is not itself a GCE paper, the paper it leads to.
export function examLine(id, lang) {
  const s = subjectById(id);
  if (s.code) return `GCE ${LEVELS[s.level].en} (${s.code})`;
  const to = SUBJECTS.find((x) => x.id === s.leadsTo);
  if (!to) return lang === 'fr' ? 'Matière scolaire' : 'School subject';
  return lang === 'fr' ? `Mène au GCE ${LEVELS[to.level].short} ${to.fr} (${to.code})` : `Leads to GCE ${LEVELS[to.level].short} ${to.en} (${to.code})`;
}
