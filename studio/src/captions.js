// Captions: each word gets a time inside its sentence's audio (in proportion
// to its length, with pauses at punctuation), then words are set in pages
// of at most two lines. The burned-in captions (ASS) light up word by word
// (amber); a plain .srt goes with every video.

// Word timings for one narration clip: [{ w, t0, t1 }] (seconds, from the clip's start)
export function wordTimes(text, seconds, { lead = 0.05, tail = 0.35 } = {}) {
  const words = String(text).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const weight = (w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[.!?]$/.test(w) ? 5 : /[,;:]$/.test(w) ? 2.5 : 0);
  const total = words.reduce((a, w) => a + weight(w), 0);
  const span = Math.max(0.2, seconds - lead - tail);
  let t = lead;
  return words.map((w) => {
    const d = (span * weight(w)) / total;
    const out = { w, t0: t, t1: t + d };
    t += d;
    return out;
  });
}

// Words into pages of at most `lines` lines of about `perLine` characters,
// never across a sentence end when it can be helped.
export function pages(words, { perLine = 22, lines = 2 } = {}) {
  const out = [];
  let page = [];
  let lineLen = 0;
  let lineNo = 1;
  const flush = () => {
    if (page.length) out.push(page);
    page = [];
    lineLen = 0;
    lineNo = 1;
  };
  for (const w of words) {
    const len = w.w.length + (lineLen ? 1 : 0);
    if (lineLen + len > perLine && lineLen) {
      if (lineNo >= lines) flush();
      else {
        lineNo += 1;
        lineLen = 0;
        w.br = true;
      }
    }
    page.push(w);
    lineLen += w.w.length + (lineLen ? 1 : 0);
    if (/[.!?]$/.test(w.w) && page.length >= 3) flush();
  }
  flush();
  return out;
}

const ts = (s) => {
  const t = Math.max(0, s);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = Math.floor(t % 60);
  const cs = Math.floor((t * 100) % 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
};
const srtTs = (s) => {
  const ms = Math.round(Math.max(0, s) * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const sec = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
};
const escAss = (t) => String(t).replace(/[{}\\]/g, '');

// segments: [{ at (seconds in the video), text, duration }]
export function allWords(segments) {
  return segments.flatMap((s) => wordTimes(s.text, s.duration).map((w) => ({ ...w, t0: w.t0 + s.at, t1: w.t1 + s.at })));
}

// Caption events for the burned-in subtitles: one event per page, with \k
// tags so the spoken word turns amber.
export function captionEvents(segments, { perLine, lines = 2, style = 'Cap' } = {}) {
  const ev = [];
  for (const s of segments) {
    const words = wordTimes(s.text, s.duration).map((w) => ({ ...w, t0: w.t0 + s.at, t1: w.t1 + s.at }));
    for (const pg of pages(words, { perLine, lines })) {
      const start = pg[0].t0 - 0.05;
      const end = pg[pg.length - 1].t1 + 0.25;
      let text = '';
      let cursor = start;
      for (const w of pg) {
        const gap = Math.max(0, Math.round((w.t0 - cursor) * 100));
        if (gap) text += `{\\k${gap}}`;
        text += `${w.br ? '\\N' : text ? ' ' : ''}{\\kf${Math.max(1, Math.round((w.t1 - w.t0) * 100))}}${escAss(w.w)}`;
        cursor = w.t1;
      }
      ev.push({ start, end, style, text: `{\\fad(120,120)}${text}` });
    }
  }
  return ev;
}

export function srt(segments) {
  let n = 0;
  const out = [];
  for (const s of segments) {
    const words = wordTimes(s.text, s.duration).map((w) => ({ ...w, t0: w.t0 + s.at, t1: w.t1 + s.at }));
    for (const pg of pages(words, { perLine: 42, lines: 2 })) {
      n += 1;
      const lines = [];
      let line = [];
      for (const w of pg) {
        if (w.br && line.length) {
          lines.push(line.join(' '));
          line = [];
        }
        line.push(w.w);
      }
      lines.push(line.join(' '));
      out.push(`${n}\n${srtTs(pg[0].t0)} --> ${srtTs(pg[pg.length - 1].t1 + 0.2)}\n${lines.join('\n')}\n`);
    }
  }
  return out.join('\n');
}

// An ASS file: play size, styles, events.
export function assFile({ width, height, styles, events }) {
  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...styles,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events.map((e) => `Dialogue: ${e.layer || 0},${ts(e.start)},${ts(e.end)},${e.style},,0,0,0,,${e.text}`),
    '',
  ].join('\n');
}

// ASS colours are &HAABBGGRR
export const assColor = (hex, alpha = 0) => {
  const h = hex.replace('#', '');
  return `&H${alpha.toString(16).padStart(2, '0').toUpperCase()}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toUpperCase();
};
