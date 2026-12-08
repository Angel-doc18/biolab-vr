// The partner account, all of it, used for real in the demo school: the
// promo code, earnings and the people who joined, a withdrawal to mobile
// money, and the special partner: a partner the founders trust to show
// Klass8, who can open it as a student, a teacher and a parent, then come
// back. English; the demo only.
const w = (ms) => ({ op: 'wait', ms });
const tap = (text) => ({ op: 'tap', target: { text, exact: true } });
const any = (...list) => ({ op: 'tap', target: { anyText: list } });
const scroll = (by) => ({ op: 'scroll', by });
const ME = any('Me');

const clips = {
  rhome: { account: 'partner', max: 40, ops: [w(2000), scroll(450), w(3000), scroll(450), w(3000), scroll(-900), w(1500)] },
  rwithdraw: {
    account: 'partner',
    max: 45,
    ops: [
      w(1200),
      scroll(700),
      w(1500),
      { op: 'type', target: { css: 'input[inputmode="numeric"]' }, value: '1000', quick: true },
      w(800),
      any('Ask for my money'),
      w(3000),
      scroll(500),
      w(3000),
      scroll(500),
      w(3000),
    ],
  },
  rpeople: { account: 'partner', max: 35, ops: [w(1200), scroll(1400), w(2500), scroll(600), w(3000), scroll(600), w(3000)] },
  rme: { account: 'partner', max: 25, setup: [ME], ops: [w(1500), scroll(400), w(2000)] },
  sme: { account: 'partner_special', max: 30, setup: [ME], ops: [w(2500), scroll(250), w(3000)] },
  sstudent: { continue: true, max: 45, ops: [w(600), tap('Student'), w(4000), scroll(450), w(2500), scroll(-450), w(1200), ME, w(2500), scroll(300), w(2500)] },
  steacher: { continue: true, max: 40, ops: [w(600), tap('Teacher'), w(4000), scroll(350), w(2500), ME, w(2500), scroll(300), w(2000)] },
  sparent: { continue: true, max: 40, ops: [w(600), tap('Parent'), w(4000), scroll(350), w(2500), ME, w(2500), scroll(300), w(2000)] },
  sback: { continue: true, max: 25, ops: [w(600), any('Back to my partner account'), w(4000), scroll(300), w(2000)] },
};

const t = (en) => ({ en, fr: en });
const S = (clip, chapter, title, say, extra = {}) => ({ clip, chapter: t(chapter), title: t(title), say: t(say), ...extra });

export default {
  id: 'partner-tour',
  kind: 'walkthrough',
  appVoice: true,
  formats: ['youtube'],
  title: t('The Klass8 partner account, and the special partner'),
  summary: t('How Klass8 partners earn: the promo code, the earnings, the people who joined and a withdrawal to mobile money, then the special partner, who can show the app as a student, a teacher and a parent.'),
  intro: {
    say: t('This is the Klass8 partner account, used for real. A partner is anyone who brings people to Klass8: a person, a school, a church, a shop or a study centre. When creating an account, choose Partner instead of student, teacher or parent.'),
  },
  clips,
  steps: [
    S('rhome', 'The partner home', 'A promo code and its earnings', 'A partner’s home is Invite and earn. At the top, the promo code to share. When someone joins with it and pays for Klass8, the partner earns a share of what Klass8 receives after the payment fee, for the time shown here. Below: what can be withdrawn now, what is waiting for the refund window, everything earned, and what was already sent.'),
    S('rwithdraw', 'Withdrawals', 'Withdraw to mobile money', 'To be paid, the partner types an amount and the MTN MoMo or Orange Money number, and asks for the money. Klass8 sends it, and the transaction number and a screenshot of the payment appear in the withdrawals.'),
    S('rpeople', 'The people who joined', 'Everyone who joined with the code', 'How it works is explained on the page, and below is everyone who joined with the code, when they joined, how many times they paid, and what each one brought.'),
    S('rme', 'Me', 'The partner’s account', 'Me holds the partner’s details and settings. Students, teachers and parents have the very same Invite and earn page in their own accounts, so everyone can earn with Klass8.'),
    S('sme', 'The special partner', 'What a special partner is', 'Now a special partner. The Klass8 founders can make a partner they trust a special partner, to present Klass8 to schools, parents and groups. A special partner keeps everything a partner has: the promo code, the earnings and the withdrawals. And in Me, a special partner can open Klass8 exactly as a student, a teacher or a parent sees it, free.'),
    S('sstudent', 'The special partner', 'See the app as a student', 'Tap Student, and this is the student app: lessons, the tutor, the lab, exams and papers, with nothing to pay. Each view is a real account of that kind, kept for the partner, so the demonstration is the real thing.'),
    S('steacher', 'The special partner', 'See the app as a teacher', 'From Me, switch to Teacher: the classes, test papers and the Assistant, exactly as a teacher sees them.'),
    S('sparent', 'The special partner', 'See the app as a parent', 'And Parent: the children, the reports and the study timetable.'),
    S('sback', 'The special partner', 'Back to the partner account', 'Back to my partner account returns to the partner home at any time. Only the founders can make a partner special, and they can end it; the partner is told each time.'),
  ],
  cta: { headline: t('Become a Klass8 partner'), url: 'klass8.com', say: t('That is the Klass8 partner account. Create yours in the app, available on Google Play and the App Store, and on the web at klass8.com.') },
  thumb: { clip: 'rhome', side: 'sme', title: t('Earn with Klass8: partners and special partners'), at: 0.3 },
};
