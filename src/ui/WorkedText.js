// A line of working on the board. Short ones (a sum, a formula, one sentence)
// stay bold. Long written answers are set like a page of notes: normal weight,
// the part (a), (b)(i) in bold above, and the points and numbered steps each on
// their own line with room between them.
import { T, V } from './kit';

const PART = /^\(([a-z])\)(?:\s*\(([ivx]+)\))?\s*|^\(([a-z])\(([ivx]+)\)\)\s*/;

// A dash is a point only before a word: "- 3x = 6" and "- x + 2" keep their minus.
const POINT = /^•\s+|^-\s+(?!(?:sin|cos|tan|log|ln)\b)[(“"']?[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ’'-]+(?=[\s,:;.)"”’]|$)(?!\s*[=+*/×÷<>])/;

// → { part: '(a)(i)' | '', lines: [{ mark: '•' | '3.' | '', text }] }
export function workedLines(text) {
  const s = String(text || '').trim();
  const m = PART.exec(s);
  const part = m ? `(${m[1] || m[3]})${m[2] || m[4] ? `(${m[2] || m[4]})` : ''}` : '';
  const lines = s
    .slice(m ? m[0].length : 0)
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const n = /^(\d{1,2}[.)])\s+/.exec(x);
      if (n) return { mark: n[1], text: x.slice(n[0].length) };
      return POINT.test(x) ? { mark: '•', text: x.replace(/^[-•]\s+/, '') } : { mark: '', text: x };
    });
  return { part, lines };
}
export const isLong = (text) => String(text || '').length > 120 || (String(text || '').match(/\n/g) || []).length > 2;

export function WorkedText({ text, color, size = 16, lineHeight = 25 }) {
  const { part, lines } = workedLines(text);
  const line = { color, fontSize: size, lineHeight };
  return (
    <V style={{ gap: 7 }}>
      {!!part && (
        <T c="font-body-lg" style={[line, { fontWeight: '700' }]} selectable>
          {part}
        </T>
      )}
      {lines.map((l, i) =>
        l.mark ? (
          <V key={i} style={{ flexDirection: 'row', gap: 8 }}>
            <T c="font-body-md" style={[line, { minWidth: l.mark === '•' ? 10 : 20 }]}>
              {l.mark}
            </T>
            <T c="font-body-md" style={[line, { flex: 1 }]} selectable>
              {l.text}
            </T>
          </V>
        ) : (
          <T key={i} c="font-body-md" style={line} selectable>
            {l.text}
          </T>
        )
      )}
    </V>
  );
}
