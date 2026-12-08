// The parent account, all of it, used for real in the demo school: each
// child's progress and work, how to help at home, a study timetable with its
// reminders, the report after each study session and the alert when a child
// has not started, homework help from the Assistant, linking a child, paying
// for the children, and Invite and earn. English; the demo only.
const w = (ms) => ({ op: 'wait', ms });
const tap = (text) => ({ op: 'tap', target: { text, exact: true } });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const part = (text) => ({ op: 'tap', target: { text, exact: false } });
const scroll = (by) => ({ op: 'scroll', by });
const ME = any('Me');
const BELL = { op: 'tap', target: { label: 'Notifications' } };

const ASK = 'My son Ryan is in Form 2 and finds fractions hard. How can I help him revise them at home this week?';

const clips = {
  phome: { account: 'parent', max: 25, ops: [w(1500), scroll(350), w(2000), scroll(-350), w(1500)] },
  pchild: {
    account: 'parent',
    max: 50,
    ops: [w(800), tap('Precious Tabi'), w(2500), scroll(450), w(2500), scroll(500), w(2500), scroll(600), w(3000), scroll(600), w(3000), scroll(600), w(2500)],
  },
  ptimetable: {
    account: 'parent',
    max: 60,
    setup: [tap('Precious Tabi')],
    ops: [w(1200), any('Change'), w(2500), any('Add a study time'), w(2000), tap('Physics'), w(600), tap('Sat'), w(600), tap('60 min'), w(600), tap('20'), w(800), scroll(500), w(1500), any('Save the timetable'), w(2500)],
  },
  pnotif: { account: 'parent', max: 25, ops: [w(800), BELL, w(3500)] },
  preport: { continue: true, max: 40, ops: [w(600), part('Precious finished'), w(3000), scroll(500), w(3000), scroll(500), w(3000), scroll(500), w(2500)] },
  pryan: { account: 'parent', max: 40, ops: [w(800), tap('Ryan Tabi'), w(2500), scroll(500), w(2500), scroll(600), w(2500), scroll(600), w(2500)] },
  phelp: {
    account: 'parent',
    max: 80,
    ops: [w(800), any('Ask'), w(2000), { op: 'type', target: { placeholder: 'Ask anything' }, value: ASK, quick: true }, w(400), { op: 'tap', target: { label: 'Send' } }, w(40000), scroll(500), w(3000), scroll(500), w(3000)],
  },
  plink: { account: 'parent', max: 30, ops: [w(800), any('Link a child'), w(2500), scroll(400), w(2500)] },
  ppay: { account: 'parent', max: 35, setup: [ME], ops: [w(800), any('Platform charges'), w(3000), scroll(500), w(2500), scroll(500), w(2500)] },
  pinvite: {
    account: 'parent',
    max: 50,
    setup: [ME],
    ops: [w(800), part('Invite friends, earn'), w(3500), scroll(450), w(3500), scroll(500), w(3000), scroll(600), w(3000), scroll(600), w(3500)],
  },
  pme: { account: 'parent', max: 30, setup: [ME], ops: [w(1200), scroll(400), w(2000), scroll(400), w(2000)] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'parent-tour',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 parent account, all of it'),
  summary: t('Every part of the Klass8 parent account, used for real in the demo school: each child’s progress, a study timetable with reports after each session, the alert when a child has not started, homework help, paying for the children, and Invite and earn.'),
  intro: { say: t('This is the Klass8 parent account, used for real. We follow one parent with two children at school, from their progress to the study timetable, the reports, and how a parent can earn with Klass8.') },
  clips,
  steps: [
    S('phome', 'Home', 'Every child at a glance', 'Home shows every child: when they last revised, their minutes this week and how much they have mastered, with the work due from their teachers.'),
    S('pchild', 'A child', 'One child, in detail', 'Open a child to see each subject with its Paper 1 score, the work from the teachers, done or due, and how you can help at home. The report downloads as a PDF.'),
    S('ptimetable', 'Study timetable', 'Set a study timetable', 'The parent sets when the child studies: the subject, the days, the time, how long, and how many multiple choice and written questions to answer. The child is reminded when each study time starts.'),
    S('pnotif', 'Reports', 'Told when a child has not started', 'If a study time starts and the child has not begun after 15 minutes, the parent is told. And after each session, the report arrives.'),
    S('preport', 'Reports', 'The report after each session', 'Here is the report: the score, every question marked, the weak topics to work on and the strong ones, with what to do next.'),
    S('pryan', 'A child', 'The second child', 'Each child has their own page, their own timetable and their own reports.'),
    S('phelp', 'Homework help', 'Help with homework', 'For homework help, the parent asks the Assistant in plain words, or takes a photo of the question.'),
    S('plink', 'Children', 'Link a child', 'To add a child, the child gives a code from their own account, and the parent types it here.'),
    S('ppay', 'Paying', 'Pay for the children', 'Parents pay for their children here by mobile money, and are reminded before a child’s access ends. A child can also pay for themselves.'),
    S('pinvite', 'Invite and earn', 'Earn with your promo code', 'Parents can earn too. Every account has a promo code. Share it with other parents, at church, at the PTA or in your family. When someone joins with your code and pays for Klass8, you earn a share of what they pay, shown at the top of this page. After a short refund window, withdraw it to MTN MoMo or Orange Money, or let your earnings pay for your children’s Klass8.'),
    S('pme', 'Me', 'The account and settings', 'Me gathers the children, the payments and the account settings.'),
  ],
  cta: { headline: t('Klass8 for parents'), url: 'klass8.com', say: t('That is the Klass8 parent account. Available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'pchild', side: 'phome', title: t('The parent account, used for real'), at: 0.4 },
};
