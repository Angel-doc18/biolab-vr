// The short messages Klass8 sends to the phone (lib/reminderPlan picks one a
// day, in order, so nobody sees the same one twice in the same month).
// Each: [title, body, title in French, body in French]. {name} is the first name.

export const STUDENT = [
  ['Good morning, {name}', 'Choose one topic to finish today. One is enough.', 'Bonjour {name}', 'Choisissez un chapitre à terminer aujourd’hui. Un seul suffit.'],
  ['Small steps count', 'Twenty minutes a day is more than two hours a week.', 'Chaque pas compte', 'Vingt minutes par jour, c’est plus de deux heures par semaine.'],
  ['Start with the hard one', 'Open the subject you like least first. The rest of the day feels lighter.', 'Commencez par le plus dur', 'Ouvrez d’abord la matière que vous aimez le moins. Le reste paraît plus facile.'],
  ['You can do this, {name}', 'Everyone who passed started with a page they did not understand.', 'Vous pouvez y arriver, {name}', 'Tous ceux qui ont réussi ont commencé par une page qu’ils ne comprenaient pas.'],
  ['Stuck on something?', 'Ask the tutor. Type it, say it or send a photo of the question.', 'Vous êtes bloqué ?', 'Demandez au tuteur. Écrivez, parlez ou envoyez une photo de la question.'],
  ['One past question today', 'Pick a paper, answer one question, then read how it is marked.', 'Une question d’examen aujourd’hui', 'Choisissez une épreuve, répondez à une question, puis lisez la correction.'],
  ['Mistakes are useful', 'Go back to a question you got wrong this week and try it again.', 'Les erreurs sont utiles', 'Reprenez une question ratée cette semaine et essayez encore.'],
  ['Teach it to a friend', 'If you can explain a topic in simple words, you know it. Try one today.', 'Expliquez à un ami', 'Si vous pouvez expliquer un chapitre simplement, vous le maîtrisez. Essayez aujourd’hui.'],
  ['Keep going, {name}', 'You do not need a perfect day. You need to open the book today.', 'Continuez, {name}', 'Pas besoin d’une journée parfaite. Il suffit d’ouvrir le cahier aujourd’hui.'],
  ['See it in 3D', 'Some topics are easier to see than to read. Open a 3D model and turn it around.', 'Voyez-le en 3D', 'Certains chapitres se comprennent mieux en images. Ouvrez un modèle 3D et tournez-le.'],
  ['Five questions', 'Do five questions before you leave your bed or your seat.', 'Cinq questions', 'Faites cinq questions avant de vous lever.'],
  ['Read it out loud', 'Listen to the tutor explain a lesson while you follow with your eyes.', 'Écoutez la leçon', 'Laissez le tuteur expliquer la leçon pendant que vous suivez des yeux.'],
  ['Your future self says thank you', 'The work you do today is work you will not have to do the week before the exam.', 'Vous vous direz merci', 'Le travail d’aujourd’hui ne sera plus à faire la semaine avant l’examen.'],
  ['Put the phone to work', 'Before the videos and the chats, give Klass8 fifteen minutes.', 'Faites travailler ce téléphone', 'Avant les vidéos et les messages, donnez quinze minutes à Klass8.'],
  ['Begin where you stopped', 'Your last lesson is saved. Open it and finish it.', 'Reprenez où vous étiez', 'Votre dernière leçon est enregistrée. Ouvrez-la et terminez-la.'],
  ['What did you learn yesterday?', 'Write three things on a paper without looking. Then check the lesson.', 'Qu’avez-vous appris hier ?', 'Écrivez trois choses sans regarder. Vérifiez ensuite dans la leçon.'],
  ['Slow is fine', 'Understanding one page beats reading ten.', 'Prenez votre temps', 'Comprendre une page vaut mieux qu’en lire dix.'],
  ['Practise with a clock', 'Give yourself ten minutes for one question, as in the exam hall.', 'Chronométrez-vous', 'Donnez-vous dix minutes pour une question, comme dans la salle d’examen.'],
  ['Rest is part of the work', 'Study, then sleep well. You remember more after a good night.', 'Le repos compte aussi', 'Étudiez, puis dormez bien. On retient mieux après une bonne nuit.'],
  ['A good day to begin, {name}', 'It is not too late. Open one lesson.', 'Un bon jour pour commencer, {name}', 'Il n’est pas trop tard. Ouvrez une leçon.'],
  ['Learn the diagram', 'Draw one diagram from memory and label it. It brings easy marks.', 'Apprenez le schéma', 'Dessinez un schéma de mémoire et légendez-le. Ce sont des points faciles.'],
  ['Know the words', 'State, describe, explain, compare: each one asks for a different answer.', 'Lisez bien la consigne', 'Citer, décrire, expliquer, comparer : chaque mot demande une réponse différente.'],
  ['Do not wait to feel ready', 'Start for five minutes. The mood comes after you begin.', 'N’attendez pas l’envie', 'Commencez pour cinq minutes. L’envie vient après.'],
  ['Be proud of your work', 'Open Me and see how far you have come since you started.', 'Soyez fier de votre travail', 'Ouvrez Moi et voyez le chemin parcouru depuis le début.'],
  ['Study with someone', 'Call a classmate, choose one topic, and test each other.', 'Étudiez à deux', 'Appelez un camarade, choisissez un chapitre et interrogez-vous.'],
  ['Formulas first', 'Pick one formula you always forget. Write it five times, then use it once.', 'Les formules d’abord', 'Prenez une formule que vous oubliez. Écrivez-la cinq fois, puis utilisez-la.'],
  ['Your teacher will notice', 'Read the next lesson before class and put up your hand.', 'Prenez de l’avance', 'Lisez la prochaine leçon avant le cours et levez la main.'],
  ['One more try, {name}', 'The topic you gave up on last month may be easy today.', 'Encore un essai, {name}', 'Le chapitre abandonné le mois dernier sera peut-être facile aujourd’hui.'],
];

export const TEACHER = [
  ['Good morning, {name}', 'Prepare your next lesson notes with the Assistant before class.', 'Bonjour {name}', 'Préparez votre prochaine leçon avec l’Assistant avant le cours.'],
  ['A short test this week?', 'Make a test paper in a few minutes and print it.', 'Un petit devoir cette semaine ?', 'Créez une épreuve en quelques minutes et imprimez-la.'],
  ['See who needs help', 'Open your class to see who has not studied this week.', 'Voyez qui a besoin d’aide', 'Ouvrez votre classe pour voir qui n’a pas révisé cette semaine.'],
  ['Show it, do not only say it', 'Open a 3D model in class and let the students name the parts.', 'Montrez-le en classe', 'Ouvrez un modèle 3D en classe et laissez les élèves nommer les parties.'],
];
export const PARENT = [
  ['Hello, {name}', 'Ask your child to explain one thing they learned today.', 'Bonjour {name}', 'Demandez à votre enfant d’expliquer une chose apprise aujourd’hui.'],
  ['Five minutes for your child', 'Open Klass8 to see what they studied this week.', 'Cinq minutes pour votre enfant', 'Ouvrez Klass8 pour voir ce qu’il a étudié cette semaine.'],
  ['A kind word helps', 'Praise the effort, not only the marks. Children work better when someone notices.', 'Un mot gentil aide', 'Félicitez l’effort, pas seulement les notes. Un enfant travaille mieux quand on le remarque.'],
  ['A quiet hour', 'Choose one quiet hour for study at home, the same time each day.', 'Une heure de calme', 'Choisissez une heure de calme pour étudier à la maison, toujours la même.'],
];
export const PARTNER = [
  ['Hello, {name}', 'Share your code with one student today.', 'Bonjour {name}', 'Partagez votre code avec un élève aujourd’hui.'],
  ['Check your earnings', 'Open Klass8 to see who joined with your code.', 'Voyez vos gains', 'Ouvrez Klass8 pour voir qui s’est inscrit avec votre code.'],
  ['Show it to a school', 'Open a lesson and a 3D model in front of a class. It speaks for itself.', 'Montrez-le à une école', 'Ouvrez une leçon et un modèle 3D devant une classe. Cela suffit à convaincre.'],
  ['Tell a parent', 'Parents can follow their child’s study from their own phone. Tell one today.', 'Parlez-en à un parent', 'Un parent peut suivre les révisions de son enfant sur son téléphone. Dites-le à quelqu’un.'],
];
export const MESSAGES = { student: STUDENT, teacher: TEACHER, parent: PARENT, partner: PARTNER };

// Under "you have not opened Klass8 for 3 days".
export const AWAY = {
  student: [
    ['Your lessons are waiting where you stopped. Ten minutes today is enough to start again.', 'Vos leçons vous attendent là où vous vous êtes arrêté. Dix minutes aujourd’hui suffisent pour reprendre.'],
    ['Do five questions now, before you forget.', 'Faites cinq questions maintenant, avant d’oublier.'],
    ['Everyone misses a few days. Come back today and carry on.', 'Tout le monde manque quelques jours. Revenez aujourd’hui et continuez.'],
    ['Open one lesson and listen to the tutor explain it.', 'Ouvrez une leçon et écoutez le tuteur l’expliquer.'],
  ],
  teacher: [
    ['See who is keeping up in your classes, or prepare your next lesson.', 'Voyez qui suit dans vos classes, ou préparez votre prochaine leçon.'],
    ['Your next test paper takes only a few minutes to make.', 'Votre prochaine épreuve se prépare en quelques minutes.'],
  ],
  parent: [
    ['See what your child studied since then.', 'Voyez ce que votre enfant a étudié depuis.'],
    ['Your child works better when you follow. Have a quick look today.', 'Votre enfant travaille mieux quand vous suivez. Jetez un œil aujourd’hui.'],
  ],
  partner: [
    ['See who joined with your code since then.', 'Voyez qui s’est inscrit avec votre code depuis.'],
    ['Share your code with one student today.', 'Partagez votre code avec un élève aujourd’hui.'],
  ],
};

// The line under the exam countdown: far from the exam, close to it, and the
// last week.
export const EXAM_FAR = [
  ['Finish one topic today and tick it off.', 'Terminez un chapitre aujourd’hui et cochez-le.'],
  ['There is still time to become strong in your weakest subject.', 'Il reste du temps pour progresser dans votre matière la plus faible.'],
  ['Do one past question today and read how it is marked.', 'Faites une question d’examen aujourd’hui et lisez la correction.'],
  ['Plan your week: one subject a day, a past paper on Saturday.', 'Prévoyez la semaine : une matière par jour, une épreuve le samedi.'],
  ['Go back over a topic from the start of the year.', 'Revoyez un chapitre du début de l’année.'],
];
export const EXAM_NEAR = [
  ['Do a full past paper with the clock on.', 'Faites une épreuve complète avec le chronomètre.'],
  ['Work on the topics where your scores are lowest.', 'Travaillez les chapitres où vos notes sont les plus basses.'],
  ['Learn the diagrams and formulas you still mix up.', 'Apprenez les schémas et formules que vous confondez encore.'],
  ['Answer three past questions, then mark them yourself.', 'Répondez à trois questions d’examen, puis corrigez-vous.'],
];
export const EXAM_LAST = [
  ['Go over your summaries and sleep early.', 'Relisez vos résumés et couchez-vous tôt.'],
  ['Check your timetable, your centre and your materials.', 'Vérifiez votre emploi du temps, votre centre et votre matériel.'],
  ['Stay calm. Revise what you know, and trust your work.', 'Restez calme. Revoyez ce que vous savez et ayez confiance.'],
];

// The study-time reminder, a different one for each day of the week.
export const STUDY = [
  ['Even a short session keeps your streak alive.', 'Même une courte séance garde votre série active.'],
  ['Open your next lesson and start.', 'Ouvrez votre prochaine leçon et commencez.'],
  ['Put other apps away and give it your full attention.', 'Laissez les autres applications et concentrez-vous.'],
  ['Begin with ten questions, then read.', 'Commencez par dix questions, puis lisez.'],
  ['Ask the tutor about the part you did not understand in class.', 'Demandez au tuteur ce que vous n’avez pas compris en classe.'],
  ['Good day for a past paper.', 'C’est un bon jour pour une épreuve passée.'],
  ['Look back at the week, then get ready for the next one.', 'Revoyez la semaine, puis préparez la suivante.'],
];
