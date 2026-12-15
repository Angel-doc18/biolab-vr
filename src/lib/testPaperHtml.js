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


// ---------- GCE past papers, as the GCE prints them ----------
// Black on white, Times, the Board's header, the questions numbered as
// printed, and the page photo under a question that uses a figure (each page
// once).
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
export function durationWords(minutes) {
  if (!minutes) return '';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const words = { 15: 'fifteen', 30: 'thirty', 45: 'forty-five' }[m] || String(m);
  if (!h) return `${words[0].toUpperCase()}${words.slice(1)} minutes`;
  return `${NUM[h] || h} hour${h > 1 ? 's' : ''}${m ? ` ${words} minutes` : ''}`;
}
const GCE_CSS = `${CSS}
.gce{text-align:center;padding-bottom:6pt;border-bottom:2.2pt double #000}
.board{font-size:13.5pt;font-weight:bold;text-transform:uppercase;letter-spacing:.3pt}
.exam{font-size:12pt;margin-top:2pt}
.gmeta{width:100%;border-collapse:collapse;margin:7pt 0 2pt;font-size:12pt}.gmeta td{padding:2pt 0;border:none;vertical-align:top}.gmeta td.r{text-align:right}
.gtitle{font-size:14pt;font-weight:bold;text-transform:uppercase;text-align:center;margin:6pt 0 2pt}
.fig{display:block;max-width:100%;max-height:430px;margin:6pt auto 2pt;border:.5pt solid #000}
.copy{text-align:center;font-size:8.5pt;margin-top:10pt}`;

function gceHeader(pack, title) {
  const level = pack.level === 'A' ? 'Advanced Level' : 'Ordinary Level';
  // a Klass8 practice paper never carries the Board's name
  const practice = pack.kind === 'practice';
  return `<div class="gce">
<div class="board">${practice ? 'Klass8 practice paper' : 'The Cameroon General Certificate of Education Board'}</div>
<div class="exam">${practice ? `In the format of the GCE ${level} examination` : 'General Certificate of Education Examination'}</div>
</div>
<table class="gmeta"><tr><td><b>${esc(`${pack.session ? `${pack.session} ` : ''}${pack.year}`).toUpperCase()}</b></td><td class="r"><b>${esc(level).toUpperCase()}</b></td></tr>
<tr><td><b>Subject title:</b> ${esc(pack.subjectTitle || '')}</td><td class="r"><b>Paper No.:</b> ${esc(pack.paper)}</td></tr>
${pack.minutes ? `<tr><td colspan="2"><b>Time allowed:</b> ${esc(durationWords(pack.minutes))}</td></tr>` : ''}</table>
<div class="gtitle">${esc(title)}</div>`;
}

export function gcePaperHtml(pack, subjectTitle) {
  const p = { ...pack, subjectTitle };
  const mcq = pack.questions.filter((q) => q.kind === 'mcq').length;
  const instructions =
    mcq === pack.questions.length
      ? 'Answer ALL the questions. Each question has four suggested answers, A, B, C and D. Choose the one you think is correct and record it on your answer sheet. Calculators may be used where the syllabus allows.'
      : 'Answer the questions as directed in each section. Write your answers clearly, showing your working where it is needed. The marks for each question or part are shown in brackets.';
  const seen = new Set();
  const fig = (q) => {
    if (!q.page || !(q.figure || q.diagram) || seen.has(q.page)) return '';
    const pg = (pack.pages || []).find((x) => x.n === q.page);
    if (!pg) return '';
    seen.add(q.page);
    return `<img class="fig" src="data:${pg.mime};base64,${pg.data}"/>`;
  };
  const body = pack.questions
    .map((q) => {
      const m = q.kind !== 'mcq' && q.marks ? `[${q.marks}]` : '';
      let b = q.text ? `<div>${lines(q.text)}</div>` : '';
      b += fig(q);
      if (q.kind === 'mcq') b += (q.options || []).map((o) => `<div class="opt">${esc(o)}</div>`).join('');
      b += (q.parts || []).map((pt) => `<table class="part"><tr><td class="l">(${esc(pt.label)})</td><td>${lines(pt.text)}</td><td class="m">${pt.marks ? `[${pt.marks}]` : ''}</td></tr></table>`).join('');
      return `<table class="q"><tr><td class="n">${esc(q.label)}.</td><td>${b}</td><td class="m">${m}</td></tr></table>`;
    })
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${GCE_CSS}</style></head><body>
${gceHeader(p, mcq === pack.questions.length ? 'Multiple choice question paper' : `Paper ${pack.paper}`)}
<div class="cand"><b>Candidate name:</b> .............................................................. &nbsp; <b>Candidate No.:</b> ......................</div>
<div class="instr"><b>INSTRUCTIONS TO CANDIDATES:</b> ${esc(instructions)}</div>
${body}
<div class="end">END OF PAPER</div>
<div class="copy">${pack.kind === 'practice' ? 'Written by Klass8 for practice' : 'Past paper copy from Klass8'}</div>
</body></html>`;
}

export function gceGuideHtml(pack, subjectTitle) {
  const p = { ...pack, subjectTitle };
  const mcq = pack.questions.filter((q) => q.kind === 'mcq');
  const structured = pack.questions.filter((q) => q.kind !== 'mcq');
  const rows = [];
  for (let i = 0; i < mcq.length; i += 5) rows.push(mcq.slice(i, i + 5).map((q) => `<td><b>${esc(q.label)}.</b> ${esc(q.key || '?')}</td>`).join('') + '<td></td>'.repeat(Math.max(0, 5 - mcq.slice(i, i + 5).length)));
  const scheme = structured
    .map((q) => {
      const g = q.solution?.markingGuide?.length ? q.solution.markingGuide : [{ point: q.solution?.answer || 'Not solved yet', marks: q.marks || '' }];
      return `<div class="gq">Question ${esc(q.label)}${q.marks ? ` (${q.marks} marks)` : ''}</div><table class="guide"><tr><th>Marking point</th><th class="m">Marks</th></tr>${g.map((x) => `<tr><td>${lines(x.point)}</td><td class="m">${esc(x.marks)}</td></tr>`).join('')}</table>`;
    })
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"/><style>${GCE_CSS}</style></head><body>
${gceHeader(p, 'Marking guide')}
${mcq.length ? `<table class="sec"><tr><td>Answer key</td><td class="r"></td></tr></table><table class="key">${rows.map((r) => `<tr>${r}</tr>`).join('')}</table>` : ''}
${structured.length ? `<table class="sec"><tr><td>Marking scheme</td><td class="r"></td></tr></table>${scheme}` : ''}
<div class="end">END OF MARKING GUIDE</div>
<div class="copy">Marking guide prepared by Klass8</div>
</body></html>`;
}

// The same paper for reading in the app: Klass8's watermark over every page,
// text that cannot be selected, sized for a phone screen.
const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="170"><text x="120" y="92" text-anchor="middle" transform="rotate(-28 120 85)" font-family="Arial,Helvetica,sans-serif" font-size="25" font-weight="700" fill="rgb(2,40,123)" fill-opacity="0.11">klass8.com</text></svg>`;
const VIEW_CSS = `html,body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
body{padding:14px 14px 28px;max-width:820px;margin:0 auto}
body::after{content:"";position:fixed;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:50;background-image:url("data:image/svg+xml,${encodeURIComponent(MARK_SVG)}");background-repeat:repeat}
img{-webkit-user-drag:none;pointer-events:none}`;
export function gceViewHtml(pack, subjectTitle) {
  // a paper still as its printed pages (not yet read by the night engine): the pages themselves
  // (or each question cut from the printed page): the printed images, each under its label
  const asPages = pack.questions.length > 0 && pack.questions.every((q) => q.page && !q.text);
  if (asPages) {
    const pageOf = (n) => (pack.pages || []).find((x) => x.n === n);
    const imgs = pack.questions
      .map((q) => {
        const pg = pageOf(q.page);
        return pg ? `<div class="lab">${esc(q.label)}</div><img class="pg" src="data:${pg.mime};base64,${pg.data}"/>` : '';
      })
      .join('');
    return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><style>body{margin:0;background:#fff}.lab{font:bold 13px Arial,sans-serif;color:#02287B;padding:10px 10px 4px}.pg{display:block;width:100%;margin:0 0 6px;border-bottom:1px solid #ddd}${VIEW_CSS}</style></head><body>${imgs}<div class="copy" style="text-align:center;font:12px Arial;padding:8px">Klass8, klass8.com. Read in the app only.</div></body></html>`;
  }
  return gcePaperHtml({ ...pack, pages: [] }, subjectTitle)
    .replace('<meta charset="utf-8"/>', '<meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>')
    .replace('</style>', `${VIEW_CSS}</style>`)
    .replace('Past paper copy from Klass8', 'Klass8, klass8.com. Read in the app only.');
}
