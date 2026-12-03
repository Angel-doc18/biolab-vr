// The test paper and marking guide pages (HTML for the PDF): black on white,
// Times, a boxed header. No app imports, so the pages can also be checked
// outside the app.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const lines = (s) => esc(s).replace(/\n/g, '<br/>');
const TERMS = { en: ['First term', 'Second term', 'Third term'], fr: ['Premier trimestre', 'Deuxième trimestre', 'Troisième trimestre'] };

export function durationText(minutes, fr) {
  if (!minutes) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (fr) return [h ? `${h} h` : null, m ? `${h ? String(m).padStart(2, '0') : m} min` : null].filter(Boolean).join(' ');
  return [h ? `${h} hour${h > 1 ? 's' : ''}` : null, m ? `${m} minutes` : null].filter(Boolean).join(' ');
}

export const CSS = `
@page{size:A4;margin:15mm 15mm 17mm 15mm}
*{box-sizing:border-box}
body{font-family:"Times New Roman",Times,serif;color:#000;background:#fff;font-size:12pt;line-height:1.45;margin:0}
.head{border:1.5pt solid #000;padding:9pt 11pt 8pt;text-align:center}
.school{font-size:15pt;font-weight:bold;text-transform:uppercase;letter-spacing:.4pt}
.title{font-size:12.5pt;font-weight:bold;text-transform:uppercase;margin-top:3pt;letter-spacing:.3pt}
.meta{width:100%;margin-top:7pt;border-top:.75pt solid #000;padding-top:5pt;font-size:11.5pt;border-collapse:collapse}
.meta td{padding:1.5pt 0;text-align:left;vertical-align:top;border:none}.meta td.r{text-align:right}
.cand{margin:10pt 0 2pt;font-size:11.5pt}
.instr{margin:4pt 0 8pt;padding-bottom:6pt;border-bottom:.75pt solid #000;font-size:11.5pt}
.sec{width:100%;margin:12pt 0 7pt;border-bottom:.75pt solid #000;font-weight:bold;text-transform:uppercase;font-size:12pt;border-collapse:collapse}
.sec td{padding:0 0 2pt;border:none}.sec td.r{text-align:right}
.q{width:100%;border-collapse:collapse;margin:0 0 9pt;page-break-inside:avoid}
.q td{vertical-align:top;padding:0;border:none}.q td.n{width:24pt;font-weight:bold}.q td.m{width:62pt;text-align:right;font-weight:bold;white-space:nowrap}
.opts{width:100%;border-collapse:collapse;margin-top:3pt}.opts td{width:50%;padding:1pt 6pt 1pt 0;vertical-align:top;border:none}
.opt{padding:1pt 0}
.part{width:100%;border-collapse:collapse;margin-top:3pt}.part td{vertical-align:top;padding:0;border:none}.part td.l{width:24pt}.part td.m{width:44pt;text-align:right;white-space:nowrap}
.end{text-align:center;margin-top:18pt;font-weight:bold;letter-spacing:1pt}
.key{width:100%;border-collapse:collapse;margin:4pt 0 6pt}.key td{border:.75pt solid #000;padding:4pt 6pt;text-align:center;width:20%}
.guide{width:100%;border-collapse:collapse;margin:4pt 0 10pt;page-break-inside:avoid}.guide th,.guide td{border:.75pt solid #000;padding:4pt 6pt;text-align:left;vertical-align:top}.guide th{font-weight:bold}.guide td.m,.guide th.m{width:52pt;text-align:center}
.gq{font-weight:bold;margin:10pt 0 3pt}`;

function headerHtml(h, L, fr, title) {
  const term = h.term ? TERMS[fr ? 'fr' : 'en'][h.term - 1] : '';
  const left = [
    [L('Subject', 'Matière'), h.subjectName],
    [L('Term', 'Trimestre'), [term, h.sequence ? `${L('Sequence', 'Séquence')} ${h.sequence}` : ''].filter(Boolean).join(', ')],
  ];
  const right = [
    [L('Class', 'Classe'), h.className],
    [L('Duration', 'Durée'), durationText(h.minutes, fr)],
  ];
  const cell = ([k, v]) => (v ? `<b>${esc(k)}:</b> ${esc(v)}` : '');
  return `<div class="head">
<div class="school">${esc(h.school)}</div>
<div class="title">${esc(title)}</div>
<table class="meta"><tr><td>${cell(left[0])}</td><td class="r">${cell(right[0])}</td></tr><tr><td>${cell(left[1])}</td><td class="r">${cell(right[1])}</td></tr></table>
</div>`;
}

const testTitleOf = (h, L) =>
  h.sequence ? `${L('Sequence', 'Séquence')} ${h.sequence} ${L('test', 'évaluation')}` : h.term ? `${L('End of term', 'Fin de trimestre')} ${L('test', 'évaluation')}` : L('Test', 'Évaluation');

const marksText = (n, L) => `${n} ${n === 1 ? L('mark', 'point') : L('marks', 'points')}`;
const qMarks = (q) => (q.kind === 'mcq' ? q.marks || 1 : q.marks || (q.parts || []).reduce((a, p) => a + (p.marks || 0), 0) || 0);

function questionHtml(q, i, L) {
  const m = q.kind === 'structured' && qMarks(q) ? `[${marksText(qMarks(q), L)}]` : '';
  let body = q.text ? `<div>${lines(q.text)}</div>` : '';
  if (q.kind === 'mcq') {
    const short = q.options.every((o) => String(o).length <= 38);
    body += short
      ? `<table class="opts">${q.options
          .reduce((rows, o, k) => (k % 2 ? rows[rows.length - 1].push(o) : rows.push([o]), rows), [])
          .map((r) => `<tr>${r.map((o) => `<td>${esc(o)}</td>`).join('')}${r.length < 2 ? '<td></td>' : ''}</tr>`)
          .join('')}</table>`
      : q.options.map((o) => `<div class="opt">${esc(o)}</div>`).join('');
  }
  body += (q.parts || [])
    .map((p) => `<table class="part"><tr><td class="l">(${esc(p.label)})</td><td>${lines(p.text)}</td><td class="m">${p.marks ? `[${p.marks}]` : ''}</td></tr></table>`)
    .join('');
  return `<table class="q"><tr><td class="n">${i}.</td><td>${body}</td><td class="m">${m}</td></tr></table>`;
}

const sections = (questions) => ({ mcq: questions.filter((q) => q.kind === 'mcq'), structured: questions.filter((q) => q.kind !== 'mcq') });

export function testHtml(paper, L, fr) {
  const h = paper.header || {};
  const { mcq, structured } = sections(paper.questions);
  const total = paper.questions.reduce((a, q) => a + qMarks(q), 0);
  const secRow = (name, n) => `<table class="sec"><tr><td>${esc(name)}</td><td class="r">${n ? `(${marksText(n, L)})` : ''}</td></tr></table>`;
  const both = mcq.length && structured.length;
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${CSS}</style></head><body>
${headerHtml(h, L, fr, testTitleOf(h, L))}
<div class="cand"><b>${L('Name', 'Nom')}:</b> ........................................................................ &nbsp;&nbsp; <b>${L('Total', 'Total')}:</b> ........ / ${total}</div>
<div class="instr"><b>${L('Instructions', 'Consignes')}:</b> ${esc(h.instructions || '')}</div>
${mcq.length ? `${both ? secRow(L('Section A: multiple choice', 'Partie A : questions à choix multiple'), mcq.reduce((a, q) => a + qMarks(q), 0)) : ''}${mcq.map((q, i) => questionHtml(q, i + 1, L)).join('')}` : ''}
${structured.length ? `${both ? secRow(L('Section B: structured questions', 'Partie B : questions structurées'), structured.reduce((a, q) => a + qMarks(q), 0)) : ''}${structured.map((q, i) => questionHtml(q, (both ? 0 : mcq.length) + i + 1, L)).join('')}` : ''}
<div class="end">${L('END OF PAPER', 'FIN DE L’ÉPREUVE')}</div>
</body></html>`;
}

// questions with their solutions (markingGuide for the written ones)
export function guideHtml(paper, L, fr) {
  const h = paper.header || {};
  const { mcq, structured } = sections(paper.questions);
  const both = mcq.length && structured.length;
  const keyRows = [];
  for (let i = 0; i < mcq.length; i += 5) keyRows.push(mcq.slice(i, i + 5).map((q, k) => `<td><b>${i + k + 1}.</b> ${esc(q.key || '?')}</td>`).join('') + '<td></td>'.repeat(Math.max(0, 5 - mcq.slice(i, i + 5).length)));
  const guideOf = (q, n) => {
    const g = q.solution?.markingGuide?.length ? q.solution.markingGuide : [{ point: q.solution?.answer || L('Not solved yet', 'Pas encore résolue'), marks: qMarks(q) || '' }];
    const total = qMarks(q);
    return `<div class="gq">${L('Question', 'Question')} ${n}${total ? ` (${marksText(total, L)})` : ''}</div>
<table class="guide"><tr><th>${L('Marking point', 'Élément de réponse')}</th><th class="m">${L('Marks', 'Points')}</th></tr>${g.map((p) => `<tr><td>${lines(p.point)}</td><td class="m">${esc(p.marks)}</td></tr>`).join('')}</table>`;
  };
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${CSS}</style></head><body>
${headerHtml(h, L, fr, `${L('Marking guide', 'Guide de correction')}: ${testTitleOf(h, L)}`)}
${mcq.length ? `<table class="sec"><tr><td>${esc(both ? L('Section A: answer key', 'Partie A : corrigé') : L('Answer key', 'Corrigé'))}</td><td class="r"></td></tr></table><table class="key">${keyRows.map((r) => `<tr>${r}</tr>`).join('')}</table>` : ''}
${structured.length ? `${both ? `<table class="sec"><tr><td>${esc(L('Section B: marking scheme', 'Partie B : barème'))}</td><td class="r"></td></tr></table>` : ''}${structured.map((q, i) => guideOf(q, (both ? 0 : mcq.length) + i + 1)).join('')}` : ''}
<div class="end">${L('END OF MARKING GUIDE', 'FIN DU GUIDE DE CORRECTION')}</div>
</body></html>`;
}

