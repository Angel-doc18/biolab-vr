// What the AI knows about a person, so it helps each one as they are and can
// describe them when asked.
//
// Two parts:
// - facts from their account, read fresh each time: for a student their class,
//   school system, subjects, progress, weakest and strongest topics and recent
//   study sessions; for a parent the same for each child they follow; for a
//   teacher their school and classes; for a partner the people who joined with
//   their code.
// - notes the AI writes from their own messages (the study chat, and their last
//   questions to the tutor): what they ask about, what they find hard, how they
//   like things explained, what they want. Rewritten now and then in the
//   background, never holding up an answer.
//
// The person can read all of it in their account and clear the notes.
import { clean, groqChat, groqConfigured } from './groq.js';
import { subjectTitle } from './subjects.js';

const now = () => Date.now();
const DAY = 24 * 3600_000;
const FR_CLASSES = ['6e', '5e', '4e', '3e', '2nde', '1re', 'Tle'];

// A student's class belongs to one system and tells it; anyone else chose it.
export const schoolSystemOf = (u) => {
  if (u?.class_name && (!u.role || u.role === 'student')) return FR_CLASSES.includes(u.class_name) ? 'francophone' : 'anglophone';
  return u?.school_system === 'francophone' || u?.school_system === 'anglophone' ? u.school_system : FR_CLASSES.includes(u?.class_name) ? 'francophone' : 'anglophone';
};

const systemLine = (u) =>
  schoolSystemOf(u) === 'francophone'
    ? 'francophone subsystem (6e to Terminale; BEPC, Probatoire, Baccalauréat)'
    : 'anglophone subsystem (Form 1 to Upper Sixth; GCE O and A Level)';
// unit ids such as 'bi-f3-classify' or 'cell': the topic's own words
const unitName = (id) => String(id || '').replace(/^[a-z]{1,4}-(?=.)/, '').replace(/^(f\d|l6|u6|lsx|usx)-/, '').replace(/[-_]+/g, ' ');
// 'GCE Ordinary Level Biology' -> 'Biology' (the school system is said apart)
const subjectName = (id) => subjectTitle(id).replace(/^GCE (Ordinary|Advanced) Level /, '');
const ago = (t) => {
  if (!t) return 'never';
  const d = Math.floor((now() - t) / DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
};

// A student's progress in a few lines (for the student, or their parent).
async function studentLines(env, s, who = 'They') {
  const p = await env.DB.prepare('SELECT mastery, streak, minutes_week, mocks_done, best_mock, unit_mastery, subject_stats, last_active FROM progress WHERE user_id = ?').bind(s.id).first();
  const lines = [];
  const subjects = String(s.subjects || '')
    .split(',')
    .filter(Boolean)
    .map(subjectName);
  lines.push(`${who} ${who === 'They' ? 'are' : 'is'} in ${s.class_name || 'a class not given yet'}, ${systemLine(s)}${s.exam_year ? `, first public exam in ${s.exam_year}` : ''}.`);
  if (subjects.length) lines.push(`Subjects: ${subjects.join(', ')}.`);
  if (p) {
    const units = Object.entries(JSON.parse(p.unit_mastery || '{}')).sort((a, b) => a[1] - b[1]);
    let bySubject = '';
    try {
      const st = JSON.parse(p.subject_stats || '{}');
      bySubject = Object.entries(st)
        .map(([id, v]) => `${subjectName(id)} ${typeof v === 'object' ? (v.pct ?? v.mastery ?? '') : v}%`)
        .filter((x) => !x.endsWith(' %'))
        .slice(0, 8)
        .join(', ');
    } catch {
      // older progress without per-subject figures
    }
    lines.push(`Overall readiness ${p.mastery ?? 0}%, ${p.minutes_week ?? 0} minutes of study this week, a ${p.streak ?? 0} day streak, last active ${ago(p.last_active)}.`);
    if (bySubject) lines.push(`By subject: ${bySubject}.`);
    const weak = units.filter(([, v]) => v < 60).slice(0, 3);
    const strong = units.filter(([, v]) => v >= 70).slice(-2).reverse();
    if (weak.length) lines.push(`Weakest topics: ${weak.map(([u, v]) => `${unitName(u)} (${v}%)`).join(', ')}.`);
    if (strong.length) lines.push(`Strongest topics: ${strong.map(([u, v]) => `${unitName(u)} (${v}%)`).join(', ')}.`);
    if (p.mocks_done) lines.push(`${p.mocks_done} timed papers done${p.best_mock != null ? `, best ${p.best_mock}%` : ''}.`);
  } else lines.push('No study recorded yet.');
  const { results: sessions } = await env.DB.prepare('SELECT subject, score, report FROM study_sessions WHERE student_id = ? AND finished_at IS NOT NULL ORDER BY started_at DESC LIMIT 5').bind(s.id).all();
  if (sessions.length) {
    const weak = [
      ...new Set(
        sessions.flatMap((x) => {
          try {
            return JSON.parse(x.report || '{}').weak || [];
          } catch {
            return [];
          }
        })
      ),
    ].slice(0, 4);
    lines.push(`Recent study sessions: ${sessions.map((x) => `${subjectName(x.subject)} ${x.score ?? '?'}%`).join(', ')}${weak.length ? `; to work on: ${weak.join(', ')}` : ''}.`);
  }
  return lines;
}

// Facts from the account, by role.
export async function accountFacts(env, user) {
  // never their name, phone or school: the AI provider is not told who they are
  const lines = [`Role: ${user.role}. App language: ${user.lang === 'fr' ? 'French' : 'English'} (the language of the app only, not the school system).`];
  if (user.role === 'student') {
    lines.push(...(await studentLines(env, user)));
  } else if (user.role === 'parent') {
    const { results: kids } = await env.DB.prepare(
      'SELECT u.id, u.class_name, u.school_system, u.exam_year, u.subjects FROM parent_links l JOIN users u ON u.id = l.student_id WHERE l.parent_id = ? AND u.deleted_at IS NULL ORDER BY l.created_at LIMIT 4'
    )
      .bind(user.id)
      .all();
    lines.push(`School system of their child's school: ${systemLine(user)}.`);
    if (!kids.length) lines.push('They follow no child in the app yet.');
    const NTH = ['first', 'second', 'third', 'fourth'];
    for (const [i, k] of kids.entries()) {
      lines.push(kids.length > 1 ? `Their ${NTH[i]} child:` : 'Their child:');
      lines.push(...(await studentLines(env, k, 'The child')).map((l) => `  ${l}`));
    }
  } else if (user.role === 'teacher') {
    const { results: cls } = await env.DB.prepare(
      'SELECT c.name, (SELECT COUNT(*) FROM class_members m WHERE m.class_id = c.id) AS n FROM classes c WHERE c.teacher_id = ? ORDER BY c.created_at DESC LIMIT 8'
    )
      .bind(user.id)
      .all();
    lines.push(`Teaches in the ${systemLine(user)}.`);
    const subjects = String(user.subjects || '').split(',').filter(Boolean).map(subjectName);
    if (subjects.length) lines.push(`Subjects: ${subjects.join(', ')}.`);
    lines.push(cls.length ? `Classes in the app: ${cls.map((c) => `${c.name} (${c.n} student${c.n === 1 ? '' : 's'})`).join(', ')}.` : 'No class set up in the app yet.');
  } else if (user.role === 'partner') {
    const joined = await env.DB.prepare('SELECT COUNT(*) AS n FROM referrals WHERE referrer_id = ?').bind(user.id).first();
    const earned = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM commissions WHERE referrer_id = ?').bind(user.id).first();
    lines.push(`A Klass8 ambassador${user.partner_kind ? ` (${user.partner_kind === 'person' ? 'an individual' : `for a ${user.partner_kind}`})` : ''}: they share Klass8 and earn a share of what the people who join with their code pay.`);
    lines.push(`${joined?.n || 0} people joined with their code; ${earned?.n || 0} payments earned them ${earned?.total || 0} FCFA in all.`);
  }
  return lines.join('\n');
}

export async function profileOf(env, userId) {
  return (await env.DB.prepare('SELECT notes, recent, seen, updated_at FROM ai_profiles WHERE user_id = ?').bind(userId).first()) || { notes: '', recent: '[]', seen: 0, updated_at: 0 };
}

// What the AI is told about the person it is helping.
export async function aboutPerson(env, user) {
  try {
    const [facts, prof] = await Promise.all([accountFacts(env, user), profileOf(env, user.id)]);
    return `About the person you are helping (from their Klass8 account${prof.notes ? ' and earlier chats' : ''}). Use it to fit your help to them: their class and school system, what they find hard, how they like to learn${user.role === 'parent' ? ', and how their child is doing' : ''}. Do not recite it unless they ask what you know about them; if they ask, describe them kindly and honestly from it, and tell them they can read or clear it in their account (Me, then What the AI knows about you).
${facts}${prof.notes ? `\nNotes from their earlier chats:\n${prof.notes}` : ''}`.slice(0, 3500);
  } catch (e) {
    console.error('about_person', String(e?.message || e).slice(0, 200));
    return '';
  }
}

// A question to the tutor, kept (the tutor's chats stay on the phone) for the notes.
export async function noteQuestion(env, userId, question) {
  try {
    const p = await profileOf(env, userId);
    let recent = [];
    try {
      recent = JSON.parse(p.recent || '[]');
    } catch {
      recent = [];
    }
    recent = [...recent, { q: String(question).slice(0, 300), at: now() }].slice(-25);
    await env.DB.prepare(
      `INSERT INTO ai_profiles (user_id, notes, recent, seen, updated_at) VALUES (?, '', ?, 0, 0)
       ON CONFLICT(user_id) DO UPDATE SET recent = excluded.recent`
    )
      .bind(userId, JSON.stringify(recent))
      .run();
  } catch (e) {
    console.error('note_question', String(e?.message || e).slice(0, 200));
  }
}

const NOTES_SYSTEM = (role) => `You keep short private notes about one user of Klass8, a study app for secondary schools in Cameroon, so its AI can help them better next time. The user is a ${role}.
From their messages (and your earlier notes), write at most 8 short, plain sentences in English about:
${
  role === 'parent'
    ? '- their children and what they worry about or want for them; what they ask for help with; how much school vocabulary they know; the kind of advice that suits them.'
    : role === 'teacher'
      ? '- the classes and subjects they teach, what they prepare (tests, lesson notes, plans), their way of teaching and what they ask for most.'
      : role === 'partner'
        ? '- who they share Klass8 with (students, parents, schools), what they ask about, what they need to explain the app well.'
        : '- the subjects and topics they ask about, what they find hard and keep getting wrong, how they like explanations (short, step by step, with examples, in French or English), their goals (exams, grades).'
}
- anything they said about themselves that matters for helping them.
Never write anyone's name (theirs, their child's, a teacher's) or the name of a school: say "they", "their child".
Rules: write only what their messages clearly show (if something is not shown, such as a language or a way of learning they never mentioned, leave it out); keep what is still true in the earlier notes and drop what is not; never record health, religion, politics, family conflicts, money troubles, phone numbers, addresses, passwords or anything said in confidence; no em dashes. Reply with the notes only, one sentence per line, no heading.`;

// Rewrites the notes when enough has been said since the last time: six new
// messages, or any new one a day later. Called without waiting for it.
export async function refreshNotes(env, user) {
  try {
    if (!groqConfigured(env)) return;
    const p = await profileOf(env, user.id);
    const count = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM study_messages m JOIN study_chats c ON c.id = m.chat_id WHERE c.user_id = ? AND m.role = 'user'"
    )
      .bind(user.id)
      .first();
    let recent = [];
    try {
      recent = JSON.parse(p.recent || '[]');
    } catch {
      recent = [];
    }
    const seenNow = (count?.n || 0) + recent.length;
    const fresh = seenNow - (p.seen || 0);
    if (fresh <= 0 || (fresh < 6 && now() - (p.updated_at || 0) < DAY)) return;
    const { results } = await env.DB.prepare(
      "SELECT m.body FROM study_messages m JOIN study_chats c ON c.id = m.chat_id WHERE c.user_id = ? AND m.role = 'user' ORDER BY m.created_at DESC LIMIT 40"
    )
      .bind(user.id)
      .all();
    const said = [
      ...results
        .reverse()
        .map((r) => {
          try {
            return JSON.parse(r.body).text;
          } catch {
            return '';
          }
        })
        .filter((t) => t && t !== '…'),
      ...recent.map((x) => x.q),
    ]
      .map((t) => `- ${String(t).replace(/\s+/g, ' ').slice(0, 300)}`)
      .slice(-50)
      .join('\n');
    if (!said) return;
    const { text } = await groqChat(env, {
      fast: true,
      maxTokens: 500,
      temperature: 0.2,
      messages: [
        { role: 'system', content: NOTES_SYSTEM(user.role) },
        { role: 'user', content: `Earlier notes:\n${p.notes || '(none)'}\n\nTheir messages, oldest first:\n${said}` },
      ],
    });
    const notes = clean(text)
      .replace(/^[-•*]\s*/gm, '')
      .replace(/—/g, ',')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 8)
      .join('\n')
      .slice(0, 1200);
    await env.DB.prepare(
      `INSERT INTO ai_profiles (user_id, notes, recent, seen, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET notes = excluded.notes, seen = excluded.seen, updated_at = excluded.updated_at`
    )
      .bind(user.id, notes, JSON.stringify(recent), seenNow, now())
      .run();
  } catch (e) {
    console.error('refresh_notes', String(e?.message || e).slice(0, 200));
  }
}

// How the tutor speaks to each kind of account.
export function voiceFor(role) {
  if (role === 'parent')
    return 'You are talking to a parent or guardian, not a student. Never quiz or test them unless they ask, and never talk down to them. Speak like a good class teacher at a parents\' meeting: warm, respectful, plain everyday words, any school term explained. Help them understand how their child is doing (see what you know about them below), what the child is learning, and give one or two practical things they can do at home this week. When results are weak, be honest and encouraging.';
  if (role === 'teacher') return 'You are talking to a teacher, a colleague: never call them a student. Add what helps them teach and mark: common student errors, how marks are earned, ideas for the lesson.';
  if (role === 'partner')
    return 'You are talking to a Klass8 ambassador, an adult who shares Klass8 with students, parents and schools. Answer their questions plainly, school subjects included, and help them explain Klass8 honestly to the people they invite, without promising what the app does not do.';
  return null;
}
