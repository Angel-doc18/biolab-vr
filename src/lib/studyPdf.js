// The downloadable PDF of what the AI gives, wherever it gives it: a study
// chat (every question solved, with what it asks, the working step by step,
// graphs and the answer; notes explained; revision quizzes with their answers
// at the end; written answers with the question they answer; marked work), a
// board solution from the Workspace, the tutor's answers and a marked answer.
// Clean and printable, in Klass8 colours.
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { graphSvg } from './graphModel';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const lines = (s) => esc(s).replace(/\n/g, '<br/>');

const CSS = `
body{font-family:Arial,Helvetica,sans-serif;color:#101b36;margin:28px 30px;font-size:12.5px;line-height:1.5}
.brand{font-size:20px;font-weight:800;color:#02287b}.brand span{color:#fbac02}
h1{font-size:19px;margin:6px 0 2px}.sub{color:#4e5b77;margin-bottom:18px}
h2{font-size:15px;color:#02287b;margin:22px 0 6px;border-bottom:2px solid #e5ebf7;padding-bottom:4px}
.q{background:#f5f7fb;border-radius:8px;padding:10px 12px;margin:6px 0 10px;white-space:normal}
.lbl{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.5px;color:#4e5b77;margin:10px 0 3px}
.step{margin:8px 0;padding-left:30px;position:relative;page-break-inside:avoid}
.n{position:absolute;left:0;top:0;width:20px;height:20px;border-radius:10px;background:#02287b;color:#fff;font-size:11px;font-weight:700;text-align:center;line-height:20px}
.board{font-family:'Courier New',monospace;background:#fff;border:1px solid #dfe5ee;border-radius:6px;padding:6px 8px;margin-bottom:3px}
.say{color:#33405c}
.why{color:#02287b;font-weight:600;margin:2px 0}
.concept{background:#fff;border:1px solid #dfe5ee;border-radius:8px;padding:8px 10px;margin:5px 0;page-break-inside:avoid}
.ans{border:2px solid #02287b;border-radius:8px;padding:8px 10px;margin:10px 0;font-weight:700;page-break-inside:avoid}
.tip{color:#4e5b77;font-size:11.5px;margin:4px 0}
.graph{margin:6px 0;page-break-inside:avoid}
table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #dfe5ee;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f5f7fb}
ul{margin:4px 0 8px 18px;padding:0}.foot{margin-top:26px;color:#4e5b77;font-size:10.5px;border-top:1px solid #e5ebf7;padding-top:8px}
.block{page-break-inside:avoid}
.asked{border-left:3px solid #fbac02;background:#fffaf0;border-radius:0 8px 8px 0;padding:8px 12px;margin:18px 0 8px;page-break-inside:avoid}
.asked .lbl{margin-top:0;color:#8a5a00}
.prose p{margin:0 0 8px}.prose h3{font-size:13.5px;color:#02287b;margin:14px 0 4px}.prose ol{margin:4px 0 8px 20px;padding:0}.prose li{margin:2px 0}
.prose code{font-family:'Courier New',monospace;background:#f5f7fb;border-radius:4px;padding:0 3px}
.score{display:flex;align-items:baseline;gap:8px;background:#f5f7fb;border-radius:8px;padding:10px 12px;margin:8px 0 10px}
.score b{font-size:20px;color:#02287b}.score span{color:#4e5b77}
.ok{color:#1b7a3d;font-weight:700}.part{color:#8a5a00;font-weight:700}.no{color:#b3261e;font-weight:700}
td.m{width:64px;text-align:center;white-space:nowrap}`;

function solutionHtml(b, L) {
  const steps = (b.steps || [])
    .map(
      (s, i) =>
        `<div class="step"><div class="n">${i + 1}</div><div class="board">${lines(s.board)}</div>${s.why ? `<div class="why">${L('Because', 'Parce que')}: ${esc(s.why.replace(/^because[:,]?\s*/i, ''))}</div>` : ''}${s.say ? `<div class="say">${esc(s.say)}</div>` : ''}${s.graph ? `<div class="graph">${graphSvg(s.graph)}</div>` : ''}</div>`
    )
    .join('');
  const guide = b.markingGuide?.length
    ? `<div class="lbl">${L('Marking guide', 'Guide de correction')}</div><table><tr><th>${L('Point', 'Point')}</th><th>${L('Marks', 'Points')}</th></tr>${b.markingGuide.map((p) => `<tr><td>${esc(p.point)}</td><td>${p.marks}</td></tr>`).join('')}</table>`
    : '';
  return `<h2>${b.label ? `${L('Question', 'Question')} ${esc(b.label)}` : L('Question', 'Question')}</h2>
<div class="q">${lines(b.question)}</div>
${b.interpretation ? `<div class="lbl">${L('What the question asks', 'Ce que demande la question')}</div><div>${esc(b.interpretation)}</div>` : ''}
${b.concepts?.length ? `<div class="lbl">${L('The ideas behind it', 'Les notions en jeu')}</div>${b.concepts.map((c) => `<div class="concept"><b>${esc(c.name)}</b><br/>${lines(c.explanation)}</div>`).join('')}` : ''}
<div class="lbl">${L('Working', 'Résolution')}</div>${steps}
<div class="ans">${L('Answer', 'Réponse')}: ${lines(b.answer)}</div>
${b.others?.length ? `<div class="lbl">${L('Why not the others', 'Pourquoi pas les autres')}</div><ul>${b.others.map((w) => `<li><b>${esc(w.letter)}</b>: ${esc(w.why)}</li>`).join('')}</ul>` : ''}
${b.mistakes?.length ? `<div class="lbl">${L('Mistakes to avoid', 'Erreurs à éviter')}</div><ul>${b.mistakes.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
${b.realLife ? `<div class="tip"><b>${L('In real life', 'Dans la vie courante')}:</b> ${esc(b.realLife)}</div>` : ''}
${b.check ? `<div class="tip"><b>${L('Check', 'Vérification')}:</b> ${esc(b.check.replace(/^check[:,]?\s*/i, ''))}</div>` : ''}
${guide}
${b.similar ? `<div class="tip"><b>${L('Practice', 'Entraînement')}:</b> ${esc(b.similar)}</div>` : ''}`;
}

// Inline marks the AI may use: **bold** and `code` (the text is escaped first).
const inline = (t) =>
  esc(t)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
const BULLET = /^\s*([-•*])\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;

// A written answer, with its structure kept: headings ("# Title" or a short
// line ending with a colon), bulleted and numbered lists, tables and paragraphs.
function proseHtml(text) {
  const out = [];
  for (const block of String(text || '').replace(/\r/g, '').split(/\n{2,}/)) {
    const rows = block.split('\n').filter((l) => l.trim());
    let i = 0;
    while (i < rows.length) {
      const l = rows[i];
      if (/^\s*#{1,4}\s+/.test(l)) {
        out.push(`<h3>${inline(l.replace(/^\s*#{1,4}\s+/, ''))}</h3>`);
        i += 1;
      } else if (/^\s*\|.*\|\s*$/.test(l)) {
        const t = [];
        while (i < rows.length && /^\s*\|.*\|\s*$/.test(rows[i])) t.push(rows[i++]);
        const cells = t.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map((r) => r.trim().replace(/^\||\|$/g, '').split('|'));
        out.push(`<table>${cells.map((c, k) => `<tr>${c.map((x) => (k === 0 && t.length > 1 ? `<th>${inline(x.trim())}</th>` : `<td>${inline(x.trim())}</td>`)).join('')}</tr>`).join('')}</table>`);
      } else if (BULLET.test(l) || NUMBER.test(l)) {
        const numbered = NUMBER.test(l);
        const re = numbered ? NUMBER : BULLET;
        const items = [];
        while (i < rows.length && re.test(rows[i])) items.push(rows[i++].replace(re, ''));
        out.push(`<${numbered ? 'ol' : 'ul'}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${numbered ? 'ol' : 'ul'}>`);
      } else if (l.trim().length <= 80 && /:\s*$/.test(l) && i + 1 < rows.length) {
        out.push(`<h3>${inline(l.trim().replace(/:\s*$/, ''))}</h3>`);
        i += 1;
      } else {
        const para = [];
        while (i < rows.length && !BULLET.test(rows[i]) && !NUMBER.test(rows[i]) && !/^\s*(#{1,4}\s|\|)/.test(rows[i])) para.push(rows[i++]);
        out.push(`<p>${para.map(inline).join('<br/>')}</p>`);
      }
    }
  }
  return `<div class="prose">${out.join('')}</div>`;
}

// What the person asked, above the answer it got.
const askedHtml = (text, L) => (String(text || '').trim() ? `<div class="asked"><div class="lbl">${L('Question', 'Question')}</div>${lines(String(text).slice(0, 2500))}</div>` : '');

function textHtml(b, L, asked) {
  return `${askedHtml(asked, L)}${proseHtml(b.text)}`;
}

const fmt = (x) => (Number.isInteger(Number(x)) ? String(Number(x)) : Number(x).toFixed(1));
const scoreHtml = (got, total, L) => `<div class="score"><b>${fmt(got)} / ${fmt(total)}</b><span>${total ? Math.round((got / total) * 100) : 0}%</span><span>${L('Your mark', 'Votre note')}</span></div>`;
const markClass = (a, t) => (a >= t ? 'ok' : a > 0 ? 'part' : 'no');

// Answers to the revision questions of a chat, marked.
function markedAllHtml(b, L, asked) {
  const rows = (b.marks || [])
    .map((m) => {
      const said =
        m.type === 'mcq'
          ? `${m.answer ? `${L('You chose', 'Vous avez choisi')} ${esc(m.answer)}. ` : ''}${m.answer === m.correct ? L('Correct.', 'Correct.') : `${L('The answer is', 'La réponse est')} ${esc(m.correct)}.`} ${esc(m.explanation || '')}`
          : `${m.answer ? `<i>${esc(m.answer)}</i><br/>` : ''}${esc(m.feedback || '')}`;
      return `<tr class="block"><td class="m"><b>${m.n}</b></td><td>${said}</td><td class="m ${markClass(m.awarded, m.total)}">${fmt(m.awarded)}/${fmt(m.total)}</td></tr>`;
    })
    .join('');
  return `<h2>${L('Your answers, marked', 'Vos réponses, corrigées')}</h2>${askedHtml(asked, L)}${scoreHtml(b.got, b.total, L)}<table><tr><th>${L('No.', 'N°')}</th><th>${L('Marking', 'Correction')}</th><th>${L('Marks', 'Points')}</th></tr>${rows}</table>`;
}

// One answer marked against its scheme: the chat's older answers, and a
// marked answer from "Mark my answer" (question, the answer, each point).
function markedHtml(b, L) {
  const total = b.total ?? b.maxMarks;
  const criteria = (b.criteria || [])
    .map((c) => `<tr class="block"><td>${esc(c.point)}${c.comment && c.awarded < c.max ? `<div class="tip">${esc(c.comment)}</div>` : ''}</td><td class="m ${markClass(c.awarded, c.max)}">${fmt(c.awarded)}/${fmt(c.max)}</td></tr>`)
    .join('');
  return `<h2>${b.n ? `${L('Question', 'Question')} ${b.n}` : L('Your answer, marked', 'Votre réponse, corrigée')}</h2>
${b.question ? `<div class="q">${lines(b.question)}</div>` : ''}
${b.answer || b.transcription ? `<div class="lbl">${L('Your answer', 'Votre réponse')}</div><div>${lines(b.answer || b.transcription)}</div>` : ''}
${scoreHtml(b.awarded, total, L)}
${criteria ? `<div class="lbl">${L('Mark scheme', 'Barème')}</div><table><tr><th>${L('Point', 'Point')}</th><th>${L('Marks', 'Points')}</th></tr>${criteria}</table>` : ''}
${b.feedback ? `<div class="lbl">${L('What to improve', 'Ce qu’il faut améliorer')}</div>${proseHtml(b.feedback)}` : ''}
${b.modelAnswer ? `<div class="lbl">${L('Model answer', 'Réponse modèle')}</div><div class="concept">${lines(b.modelAnswer)}</div>` : ''}`;
}

function notesHtml(b, L) {
  return `<h2>${esc(b.title)}</h2>${b.summary ? `<p>${esc(b.summary)}</p>` : ''}
${(b.sections || [])
  .map((s) => `<div class="block"><div class="lbl">${esc(s.heading)}</div><div>${lines(s.explanation)}</div>${s.keyPoints?.length ? `<ul>${s.keyPoints.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}${s.example ? `<div class="tip"><b>${L('Example', 'Exemple')}:</b> ${esc(s.example)}</div>` : ''}</div>`)
  .join('')}
${b.keyTerms?.length ? `<div class="lbl">${L('Key terms', 'Termes clés')}</div><table>${b.keyTerms.map((k) => `<tr><td><b>${esc(k.term)}</b></td><td>${esc(k.meaning)}</td></tr>`).join('')}</table>` : ''}
${b.examTips?.length ? `<div class="lbl">${L('Exam tips', 'Conseils d’examen')}</div><ul>${b.examTips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
${b.teaching?.length ? `<div class="lbl">${L('Teaching these notes', 'Enseigner ces notes')}</div><ul>${b.teaching.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}`;
}

function quizHtml(b, L) {
  const qs = (b.questions || [])
    .map((q) =>
      q.type === 'mcq'
        ? `<div class="block"><p><b>${q.n}.</b> ${lines(q.text)}</p><div style="margin-left:16px">${q.options.map((o) => `<div>${esc(o)}</div>`).join('')}</div></div>`
        : `<div class="block"><p><b>${q.n}.</b> ${lines(q.text)} <i>(${q.marks} ${L('marks', 'points')})</i></p></div>`
    )
    .join('');
  const ans = (b.questions || [])
    .map((q) =>
      q.type === 'mcq'
        ? `<div class="block"><p><b>${q.n}. ${esc(q.answer)}</b>. ${esc(q.explanation)}</p></div>`
        : `<div class="block"><p><b>${q.n}.</b></p><table>${q.scheme.map((p) => `<tr><td>${esc(p.point)}</td><td>${p.marks}</td></tr>`).join('')}</table>${q.modelAnswer ? `<div class="tip"><b>${L('Model answer', 'Réponse modèle')}:</b> ${lines(q.modelAnswer)}</div>` : ''}</div>`
    )
    .join('');
  return `<h2>${esc(b.title)}</h2>${qs}<h2>${L('Answers and marking scheme', 'Réponses et barème')}</h2>${ans}`;
}

// The AI sometimes numbers its own headings ("1. ...") and starts every
// objective with "By the end of the lesson, students should be able to".
const plainHeading = (h) => String(h || '').replace(/^\s*(\d+|[ivx]+)[.)]\s+/i, '');
const objective = (o) => {
  const t = String(o || '').replace(/^\s*by the end of (the|this) lesson,?\s*(the )?(students|learners) (should|will) be able to:?\s*/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const list = (a, numbered) => (a?.length ? `<${numbered ? 'ol' : 'ul'}>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</${numbered ? 'ol' : 'ul'}>` : '');
const qa = (a, L, withAnswers = true) =>
  (a || []).map((x, i) => `<div class="block"><p><b>${i + 1}.</b> ${lines(x.question)}</p>${withAnswers ? `<div class="tip"><b>${L('Answer', 'Réponse')}:</b> ${lines(x.answer)}</div>` : ''}</div>`).join('');

function lessonNotesHtml(b, L) {
  return `<h2>${esc(b.title)}</h2>
${b.objectives?.length ? `<div class="lbl">${L('By the end of the lesson, students can', 'À la fin du cours, les élèves savent')}</div>${list(b.objectives.map(objective), true)}` : ''}
${b.introduction ? `<p>${lines(b.introduction)}</p>` : ''}
${(b.sections || []).map((s, i) => `<div class="block"><h3 style="font-size:13.5px;margin:12px 0 4px">${i + 1}. ${esc(plainHeading(s.heading))}</h3><div>${lines(s.content)}</div>${list(s.keyPoints)}${s.example ? `<div class="tip"><b>${L('Example', 'Exemple')}:</b> ${lines(s.example)}</div>` : ''}</div>`).join('')}
${b.diagrams?.length ? `<div class="lbl">${L('Diagrams to draw', 'Schémas à faire')}</div>${b.diagrams.map((d) => `<div class="concept"><b>${esc(d.title)}</b><br/>${lines(d.description)}</div>`).join('')}` : ''}
${b.summary ? `<div class="lbl">${L('Summary', 'Résumé')}</div><p>${lines(b.summary)}</p>` : ''}
${b.exercises?.length ? `<div class="lbl">${L('Exercises', 'Exercices')}</div>${qa(b.exercises, L)}` : ''}`;
}

function lessonPlanHtml(b, L) {
  const rows = (b.stages || [])
    .map((s) => `<tr><td><b>${esc(s.name)}</b><br/>${s.minutes} min</td><td>${lines(s.teacher)}</td><td>${lines(s.students)}</td><td>${lines(s.notes)}</td></tr>`)
    .join('');
  return `<h2>${L('Lesson plan', 'Fiche de préparation')}: ${esc(b.title)}</h2><div class="sub">${b.minutes} ${L('minutes', 'minutes')}</div>
<div class="lbl">${L('By the end of the lesson, students should be able to', 'À la fin du cours, les élèves devront savoir')}</div>${list(b.objectives.map(objective), true)}
${b.prerequisites ? `<div class="lbl">${L('Prerequisites', 'Prérequis')}</div><p>${lines(b.prerequisites)}</p>` : ''}
${b.materials?.length ? `<div class="lbl">${L('Teaching aids', 'Matériel didactique')}</div>${list(b.materials)}` : ''}
<div class="lbl">${L('The lesson', 'Le déroulement')}</div>
<table><tr><th>${L('Stage', 'Étape')}</th><th>${L('Teacher', 'Enseignant')}</th><th>${L('Students', 'Élèves')}</th><th>${L('Notes', 'Notes')}</th></tr>${rows}</table>
${b.evaluation?.length ? `<div class="lbl">${L('Evaluation', 'Évaluation')}</div>${qa(b.evaluation, L)}` : ''}
${b.homework ? `<div class="lbl">${L('Homework', 'Devoir')}</div><p>${lines(b.homework)}</p>` : ''}
${b.boardSummary ? `<div class="lbl">${L('Board summary', 'Résumé au tableau')}</div><div class="board">${lines(b.boardSummary)}</div>` : ''}`;
}

function summaryHtml(b, L) {
  return `<h2>${esc(b.title)}</h2><p>${lines(b.summary)}</p>
<div class="lbl">${L('Key points', 'Points clés')}</div>${list(b.keyPoints)}
${b.keyTerms?.length ? `<div class="lbl">${L('Key terms', 'Termes clés')}</div><table>${b.keyTerms.map((k) => `<tr><td><b>${esc(k.term)}</b></td><td>${esc(k.meaning)}</td></tr>`).join('')}</table>` : ''}
${b.examFocus?.length ? `<div class="lbl">${L('What examiners ask', 'Ce que demandent les examinateurs')}</div>${list(b.examFocus)}` : ''}`;
}

// The marking guide only: each question with its answer and marks.
function guideHtml(m, L) {
  const b = m.body;
  if (m.kind === 'solution')
    return `<div class="block"><h2>${b.label ? `${L('Question', 'Question')} ${esc(b.label)}` : L('Question', 'Question')}</h2><div class="q">${lines(b.question)}</div><div class="ans">${L('Answer', 'Réponse')}: ${lines(b.answer)}</div>${
      b.markingGuide?.length ? `<table><tr><th>${L('Point', 'Point')}</th><th>${L('Marks', 'Points')}</th></tr>${b.markingGuide.map((p) => `<tr><td>${esc(p.point)}</td><td>${p.marks}</td></tr>`).join('')}</table>` : ''
    }</div>`;
  if (m.kind === 'quiz') {
    const html = quizHtml(b, L);
    const at = html.indexOf('</h2>', html.indexOf('<h2>', 4));
    return `<h2>${esc(b.title)}: ${L('answers and marking scheme', 'réponses et barème')}</h2>${html.slice(at + 5)}`;
  }
  if (m.kind === 'lessonNotes' && b.exercises?.length) return `<h2>${esc(b.title)}: ${L('exercises', 'exercices')}</h2>${qa(b.exercises, L)}`;
  if (m.kind === 'lessonPlan' && b.evaluation?.length) return `<h2>${esc(b.title)}: ${L('evaluation', 'évaluation')}</h2>${qa(b.evaluation, L)}`;
  return '';
}

// A GCE paper's answers and worked solutions, numbered as the questions, with
// no question printed (variant 'answers'): the paper itself stays in the app.
const ANSWERS_CSS = `.key{border-collapse:collapse;margin:4px 0 18px}.key td{border:1px solid #c9d3e6;padding:4px 8px;text-align:center;font-variant-numeric:tabular-nums}.key td b{color:#02287b}
ol.steps{margin:6px 0 0 18px;padding:0}ol.steps li{margin:3px 0}.why{color:#4e5b77;font-size:11.5px;margin-top:6px}.held{color:#7a5a00}ul.others{margin:3px 0 0 18px;padding:0}ul.others li{margin:2px 0}`;
function answersHtml(m, L) {
  const b = m.body;
  if (m.kind !== 'solution') return '';
  const head = `<h2>${L('Question', 'Question')} ${esc(b.label || '')}</h2>`;
  if (b.held || !b.steps?.length) return `<div class="block">${head}<p class="held">${L('This answer is still being checked by our examiners. It appears here once it is confirmed.', 'Cette réponse est encore vérifiée par nos examinateurs. Elle apparaîtra ici une fois confirmée.')}</p></div>`;
  const steps = b.steps.map((s) => `<li>${lines(s.board)}${s.why ? `<div class="why">${esc(s.why)}</div>` : ''}</li>`).join('');
  const others = b.others?.length ? `<div class="why"><b>${L('Why not the others', 'Pourquoi pas les autres')}:</b></div><ul class="others">${b.others.map((w) => `<li><b>${esc(w.letter)}</b>: ${esc(w.why)}</li>`).join('')}</ul>` : '';
  return `<div class="block">${head}<div class="ans">${L('Answer', 'Réponse')}: ${lines(b.answer)}</div><ol class="steps">${steps}</ol>${others}</div>`;
}
function answerKey(messages, L) {
  const keyed = messages.filter((m) => m.kind === 'solution' && m.body.key);
  if (keyed.length < 5) return '';
  const cells = keyed.map((m) => `<td>${esc(m.body.label)} <b>${esc(m.body.key)}</b></td>`);
  const rows = [];
  for (let i = 0; i < cells.length; i += 10) rows.push(`<tr>${cells.slice(i, i + 10).join('')}</tr>`);
  return `<h2>${L('Answer key', 'Corrigé')}</h2><table class="key">${rows.join('')}</table>`;
}

// The students' copy: the questions only, with space to answer.
function testHtml(m, L, k) {
  const b = m.body;
  if (m.kind === 'solution') return `${k === 1 ? `<h2>${L('Questions', 'Questions')}</h2>` : ''}<div class="block"><p><b>${b.label ? esc(b.label) : k}.</b> ${lines(b.question)}</p></div>`;
  if (m.kind === 'quiz') {
    const html = quizHtml(b, L);
    return html.slice(0, html.indexOf('<h2>', 4));
  }
  if (m.kind === 'lessonNotes' && b.exercises?.length) return `<h2>${esc(b.title)}</h2>${qa(b.exercises, L, false)}`;
  return '';
}

const ONE = { solution: solutionHtml, notes: notesHtml, quiz: quizHtml, lessonNotes: lessonNotesHtml, lessonPlan: lessonPlanHtml, summary: summaryHtml, text: textHtml, marked_all: markedAllHtml, marked: markedHtml, mark: markedHtml };
// a greeting or a one line reply has nothing worth keeping in a document
const worthKeeping = (m) => m.kind !== 'text' || String(m.body?.text || '').trim().length > 160;

// variant: 'full' (everything), 'guide' (answers and marks only),
// 'test' (the questions only, for the students).
export function studyHtml({ title, messages, who, lang = 'en', variant = 'full' }) {
  const L = (en, fr) => (lang === 'fr' ? fr : en);
  let k = 0;
  // the person's message just before a written answer is the question it answers
  const askedBefore = (m) => {
    const at = messages.indexOf(m);
    const prev = at > 0 ? messages[at - 1] : null;
    return prev?.role === 'user' ? prev.body?.text : '';
  };
  const body = messages
    .filter((m) => m.role === 'assistant' && ONE[m.kind] && (messages.length <= 2 || worthKeeping(m)))
    .map((m) => (variant === 'answers' ? answersHtml(m, L) : variant === 'guide' ? guideHtml(m, L) : variant === 'test' ? testHtml(m, L, m.kind === 'solution' ? ++k : k) : ONE[m.kind](m.body, L, askedBefore(m))))
    .filter(Boolean)
    .join('');
  const lead = variant === 'answers' ? `<style>${ANSWERS_CSS}</style>${answerKey(messages, L)}` : '';
  if (variant !== 'full') title = `${title}: ${variant === 'answers' ? L('answers and solutions', 'réponses et solutions') : variant === 'guide' ? L('marking guide', 'guide de correction') : L('questions', 'questions')}`;
  const d = new Date().toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>
<div class="brand">Klass<span>8</span></div><h1>${esc(title)}</h1><div class="sub">${who ? `${esc(who)}, ` : ''}${d}</div>
${lead}${body || `<p>${L('Nothing solved or explained in this chat yet.', 'Rien de résolu ou d’expliqué dans cette discussion pour l’instant.')}</p>`}
<div class="foot">${L('Prepared with Klass8, the study app for secondary schools in Cameroon. Check important answers with your teacher.', 'Préparé avec Klass8, l’application d’étude des lycées et collèges du Cameroun. Vérifiez les réponses importantes avec votre enseignant.')}</div>
</body></html>`;
}

// The file's name: the chat's title, then Klass8.
const fileName = (title) => `${String(title || 'Study').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Study'} - Klass8.pdf`;

// On the web: html2pdf (loaded only when a PDF is asked for) turns the same
// document into a real PDF file that downloads; printing would only capture
// the screen.
const HTML2PDF = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
let loading = null;
export function loadHtml2pdf() {
  if (window.html2pdf) return Promise.resolve(window.html2pdf);
  loading =
    loading ||
    new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = HTML2PDF;
      el.async = true;
      el.onload = () => resolve(window.html2pdf);
      el.onerror = () => {
        loading = null;
        reject(new Error('The PDF could not be prepared. Check your connection and try again.'));
      };
      document.head.appendChild(el);
    });
  return loading;
}

// The document as html2pdf takes it: the page's styles scoped to one block
// of A4 width (no outer margin, so nothing runs past the page's edge).
export const webDocument = (args) => {
  const doc = new DOMParser().parseFromString(studyHtml(args), 'text/html');
  const css = `${CSS.replace(/(^|\})\s*body\{/g, '$1.k8doc{')}.k8doc{margin:0!important;box-sizing:border-box;width:100%;padding:2px 4px;background:#ffffff}.k8doc *{box-sizing:border-box;max-width:100%}`;
  return `<div class="k8doc"><style>${css}</style>${doc.body.innerHTML}</div>`;
};

async function downloadOnWeb(args) {
  const html2pdf = await loadHtml2pdf();
  await html2pdf()
    .set({
      margin: [10, 10, 12, 10],
      filename: fileName(args.title),
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: { scale: 2, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'], avoid: ['.step', '.ans', '.concept', '.block', '.q', 'tr', 'h2', 'p', 'li'] },
    })
    .from(webDocument(args), 'string')
    .save();
}

// Downloads (web) or shares (phone) the PDF of the given messages: a whole
// chat, or one solution with its question.
export async function shareStudyPdf(args) {
  if (Platform.OS === 'web') return downloadOnWeb(args);
  const { uri } = await Print.printToFileAsync({ html: studyHtml(args) });
  // a file named after the chat, not "Print-1234.pdf"
  let file = uri;
  try {
    const { File, Paths } = require('expo-file-system');
    const from = new File(uri);
    const to = new File(Paths.cache, fileName(args.title));
    if (to.exists) to.delete();
    from.move(to);
    file = from.uri;
  } catch {
    // keep the printed file's own name
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: args.title });
}
