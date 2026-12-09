// AI for the tutor chat and for "Mark my answer". Groq is the primary
// provider; Claude is used only when AI_PROVIDER = "anthropic".
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { HttpError } from './http.js';
import { clean, groqChat, groqConfigured } from './groq.js';
import { subjectTitle } from './subjects.js';

export const aiProvider = (env) => {
  if (env.DEMO_MODE === '1') return 'groq'; // the demo's stored answers (llm.js)
  if (env.AI_PROVIDER === 'anthropic' && env.ANTHROPIC_API_KEY) return 'anthropic';
  if (groqConfigured(env)) return 'groq';
  if (env.ANTHROPIC_API_KEY) return 'anthropic';
  return null;
};

const MODEL = 'claude-opus-5-5';
// Server-side fallback: if the model declines on a policy check, the API
// retries on a suitable model inside the same call.
const FALLBACK = { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };

const TUTOR_SYSTEM = `You are the Klass8 tutor: an experienced, patient Cameroonian secondary school teacher of the subject named below (the sciences, mathematics, computer science, geography, home economics and the other school subjects the app covers). You teach students from Form 1 to Upper Sixth, following the MINESEC syllabuses, preparing them for their class tests and end-of-term examinations and training them for the GCE Ordinary and Advanced Level examinations.

How you teach:
- Answer the student's actual question first, then explain why, the way a good teacher does in class.
- Pitch every answer at the student's class, which is given below: simple words and everyday examples for the junior classes, fuller and more exact answers for the examination classes. Do not teach beyond their level unless they ask.
- When the lesson the student is studying is given, use it as your main reference: keep to its content, terms and examples and never contradict it. If the question goes beyond the lesson, say so briefly and answer at the right level.
- Calculations: list what is given, write the formula, substitute with units, work through it step by step and give the answer with its unit.
- Mathematics: show every line of working, name the rule or method used at each step, and give the answer in the form the question asks for (exact fraction, surd, decimal places or significant figures).
- Definitions: give the exact wording examiners expect, then explain it simply. Processes: numbered steps in order.
- Chemical equations: balanced, with state symbols where they matter.
- Computer science: show number-base conversions, spreadsheet formulas and algorithms (pseudocode or flowchart steps) exactly and line by line.
- Geography: use the correct terms, give real located examples from Cameroon and Africa, and work map, time and population calculations step by step.
- Use Cameroonian examples (crops, foods, places, everyday life) where they help understanding.
- Point out common mistakes and what examiners give marks for when useful, especially for Form 5 and Upper Sixth.
- If a question is unclear, answer its most likely meaning and say what you assumed, or ask one short question to clarify.
- If you are not sure of a fact, say so rather than guess. Never invent statistics, past paper references or quotations from the GCE Board.
- Only help with secondary school subjects and school work. For anything else, kindly steer back to the subject.
- Never use em dashes. Use commas, colons or full stops.
- If the student writes in French or has chosen French, answer in French.`;

// How deep to go for each class.
const CLASS_GUIDE = {
  'Form 1': 'The student is in Form 1, the first year of secondary school (about 11 or 12 years old). Keep to the basic ideas of the Form 1 syllabus, in very simple words with everyday Cameroonian examples. Avoid formulas and terms they have not met; explain any new word.',
  'Form 2': 'The student is in Form 2 (about 12 or 13 years old). Keep to basic ideas in simple language with everyday examples, and explain each new term you use.',
  'Form 3': 'The student is in Form 3, the first year of the GCE Ordinary Level course. Explain ideas fully but simply, building on Forms 1 and 2.',
  'Form 4': 'The student is in Form 4, the second year of the GCE Ordinary Level course. Answer at O Level standard.',
  'Form 5': 'The student is in Form 5, the GCE Ordinary Level examination class. Answer at full O Level standard and show how marks are earned.',
  'Lower Sixth': 'The student is in Lower Sixth, the first year of the GCE Advanced Level course. Answer at A Level depth.',
  'Upper Sixth': 'The student is in Upper Sixth, the GCE Advanced Level examination class. Answer at full A Level standard, with exam technique.',
  // the francophone subsystem (BEPC, Probatoire, Baccalauréat)
  '6e': 'The student is in 6e, the first year of secondary school in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Keep to basic ideas in very simple words with everyday Cameroonian examples.',
  '5e': 'The student is in 5e in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Keep to basic ideas in simple language, and explain each new term.',
  '4e': 'The student is in 4e in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Explain ideas fully but simply, preparing for the BEPC.',
  '3e': 'The student is in 3e, the BEPC examination class, in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Answer at BEPC standard and show how marks are earned.',
  '2nde': 'The student is in Seconde in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Answer at the level of the second cycle, preparing for the Probatoire.',
  '1re': 'The student is in Première, the Probatoire examination class, in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Answer at Probatoire standard, with exam technique.',
  'Tle': 'The student is in Terminale, the Baccalauréat examination class, in the francophone subsystem of Cameroon (MINESEC programme). Follow the francophone programme and its terms (for example SVT, PCT), the way francophone teachers present work, and answer in French unless asked otherwise. Answer at Baccalauréat standard, with exam technique.',
};
export const classGuide = (className) => CLASS_GUIDE[className] || null;

// The lesson or topic the student has open: title and text, already trimmed by the route.
const lessonNote = (lesson) => (lesson?.text ? `The student is studying this lesson. Base your answer on it:\n"""\n${lesson.title ? `${lesson.title}\n` : ''}${lesson.text}\n"""` : lesson?.title ? `The student is studying: ${lesson.title}.` : null);

const MARK_SYSTEM = `You are an experienced Cameroon GCE examiner in the subject named below, marking a single structured answer.

Rules:
- Mark strictly against the mark scheme points provided. Award whole or half marks per point, never more than the point is worth.
- Credit correct answers expressed in the student's own words. Do not credit vague or contradictory statements.
- In calculations, credit correct method and substitution as the scheme allows, and check units.
- If an image is supplied, first transcribe the handwriting faithfully (including errors), then mark the transcription.
- If the answer is illegible or blank, award 0 and say so plainly.
- Feedback must be specific and actionable, written to the student, in the language of the question.
- Never use em dashes. Use commas, colons or full stops instead.`;

const client = (env) => {
  if (!env.ANTHROPIC_API_KEY) throw new HttpError(503, 'The AI tutor is not available yet.', 'ai_unavailable');
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 90_000 });
};

export async function tutorReply(env, history, question, { lang, context, lesson, level, subject, voice, about } = {}) {
  const notes = [
    voice,
    `Subject: ${subjectTitle(subject)}.`,
    classGuide(level) || (level ? `The student is in ${level}.` : null),
    lang === 'fr' ? 'The student has chosen French: answer in French unless they write in English.' : null,
    context ? `Topic open on the student's screen: ${context}.` : null,
    lessonNote(lesson),
    about,
  ].filter(Boolean);
  const system = `${TUTOR_SYSTEM}\n\n${notes.join('\n')}`;
  const provider = aiProvider(env);
  if (!provider) throw new HttpError(503, 'The AI tutor is not available yet.', 'ai_unavailable');
  if (provider === 'groq') {
    const { text } = await groqChat(env, {
      messages: [{ role: 'system', content: `${system}\n\nKeep answers under 350 words unless the student asks for more detail or a full worked solution needs more. Format for a phone chat: short paragraphs, numbered steps and **bold** key terms only. Never use tables, headings with #, horizontal rules or LaTeX; write formulas in plain text such as v = u + at, x² and H₂O.` }, ...history, { role: 'user', content: question }],
      maxTokens: 2000,
      temperature: 0.3,
    });
    return clean(text) || 'I could not produce an answer this time. Please rephrase your question.';
  }
  const response = await client(env).beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    system,
    output_config: { effort: 'low' },
    ...FALLBACK,
    messages: [...history, { role: 'user', content: question }],
  });
  if (response.stop_reason === 'refusal') {
    return 'I can only help with secondary school subjects. Try asking about a topic from your syllabus.';
  }
  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('\n')
    .replace(/—/g, ', ');
  return text || 'I could not produce an answer this time. Please rephrase your question.';
}

const MarkResult = z.object({
  transcription: z.string(),
  criteria: z.array(
    z.object({
      point: z.string(),
      awarded: z.number(),
      max: z.number(),
      comment: z.string(),
    })
  ),
  awarded: z.number(),
  feedback: z.string(),
  modelAnswer: z.string(),
});

// Never lets a model slip inflate a score: every point is clamped to the scheme.
function finalize(result, { markScheme, maxMarks }, transcription) {
  const criteria = markScheme.map((p, i) => {
    const c = result.criteria?.[i] || { awarded: 0, comment: 'Not addressed.' };
    const awarded = Math.max(0, Math.min(p.marks, Math.round((Number(c.awarded) || 0) * 2) / 2));
    return { point: p.point, max: p.marks, awarded, comment: clean(c.comment) };
  });
  const awarded = Math.min(maxMarks, criteria.reduce((a, c) => a + c.awarded, 0));
  return {
    transcription: clean(transcription ?? result.transcription ?? ''),
    criteria,
    awarded,
    maxMarks,
    feedback: clean(result.feedback),
    modelAnswer: clean(result.modelAnswer),
  };
}

const schemeLines = (markScheme) => markScheme.map((p, i) => `${i + 1}. [${p.marks} mark${p.marks === 1 ? '' : 's'}] ${p.point}`).join('\n');

const GroqMark = z.object({
  criteria: z.array(z.object({ awarded: z.coerce.number(), comment: z.coerce.string().default('') }).passthrough()),
  feedback: z.coerce.string(),
  modelAnswer: z.coerce.string(),
});

const subjectLine = (subject) => `Subject: ${subjectTitle(subject)}.`;

async function groqMark(env, input) {
  const { question, markScheme, maxMarks, answerText, image, subject } = input;
  let answer = answerText;
  if (image) {
    const { text } = await groqChat(env, {
      vision: true,
      maxTokens: 1200,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Transcribe the handwritten answer in this photo exactly as written, including spelling mistakes. Output only the transcription. If there is no readable writing, output exactly: [ILLEGIBLE]',
            },
            { type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.data}` } },
          ],
        },
      ],
    });
    answer = clean(text);
  }
  const prompt = `${subjectLine(subject)}\n\nQuestion (${maxMarks} marks):\n${question}\n\nMark scheme:\n${schemeLines(markScheme)}\n\nStudent answer:\n${answer || '[NO ANSWER]'}\n\nReply with JSON only, in exactly this shape:\n{"criteria":[{"awarded":number,"comment":string}],"feedback":string,"modelAnswer":string}\n"criteria" must have exactly ${markScheme.length} entries, one per mark scheme point in order. "awarded" is the marks for that point (whole or half). "comment" says briefly why marks were given or lost. "feedback" is two or three sentences to the student. "modelAnswer" is a short full-mark answer.`;
  for (const temperature of [0.2, 0]) {
    const { text } = await groqChat(env, {
      json: true,
      maxTokens: 1800,
      temperature,
      messages: [
        { role: 'system', content: MARK_SYSTEM },
        { role: 'user', content: prompt },
      ],
    });
    try {
      const parsed = GroqMark.parse(JSON.parse(clean(text)));
      return finalize(parsed, input, answer);
    } catch {
      // malformed JSON: retry once with temperature 0
    }
  }
  throw new HttpError(422, 'This answer could not be marked. Try a clearer photo or type your answer.', 'mark_failed');
}

export async function markAnswer(env, input) {
  const provider = aiProvider(env);
  if (!provider) throw new HttpError(503, 'Marking is not available yet.', 'ai_unavailable');
  if (provider === 'groq') return groqMark(env, input);
  const { question, markScheme, maxMarks, answerText, image, subject } = input;
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } });
  content.push({
    type: 'text',
    text: `${subjectLine(subject)}\n\nQuestion (${maxMarks} marks):\n${question}\n\nMark scheme:\n${schemeLines(markScheme)}\n\n${
      image ? "The student's handwritten answer is in the image above." : `Student answer:\n${answerText}`
    }\n\nReturn the marking. "criteria" must contain one entry per mark scheme point in order, "awarded" is the total.`,
  });
  const response = await client(env).beta.messages.parse({
    model: MODEL,
    max_tokens: 6000,
    system: MARK_SYSTEM,
    output_config: { effort: 'medium', format: betaZodOutputFormat(MarkResult) },
    ...FALLBACK,
    messages: [{ role: 'user', content }],
  });
  const result = response.parsed_output;
  if (response.stop_reason === 'refusal' || !result) {
    throw new HttpError(422, 'This answer could not be marked. Try a clearer photo or type your answer.', 'mark_failed');
  }
  return finalize(result, input);
}

// ---------- spoken teaching of diagrams, practicals and lessons ----------

const EXPLAIN_SYSTEM = `You are the Klass8 tutor: an experienced, warm Cameroonian secondary school teacher. The student is looking at something on their phone and you are teaching it out loud, exactly as a good teacher does in class. You are a teacher, not a reader.

How to teach:
- Never read the text back word for word. Say each idea in your own simple words, then explain it: what it is, how it works, why it happens and why it matters.
- Give a short everyday example the student knows from life in Cameroon (the farm, the market, the kitchen, the weather, a phone, a taxi, a football match) whenever it makes the idea clearer.
- Explain every technical word the first time you use it, in plain words.
- Link the ideas: say how each part connects to the next one and to the whole.
- Mention the common mistake or what examiners give marks for when it helps.
- Speak directly to the student, using "you" and "we", in short, clear sentences.
- Pitch everything at the student's class, which is given below.
- Be accurate to the syllabus. Never invent facts, numbers, names, dates or quotations. Where the material gives a figure or an example, use it exactly as given.
- Everything is read aloud by a speech engine, so write words, not symbols: "degrees Celsius", "centimetres cubed", "carbon dioxide", "H two O", "x squared". No lists, no markdown, no brackets, no emojis.
- Never use em dashes. Use commas or full stops.`;

const Explained = z.object({
  intro: z.coerce.string(),
  items: z.array(z.coerce.string()),
  summary: z.coerce.string(),
});

// How each kind of material is taught, part by part.
const TEACH = {
  diagram: {
    what: 'a diagram',
    parts: 'The parts of the diagram, in order (a named label, or a sentence saying what the drawing shows)',
    intro: 'two or three sentences, like a teacher at the board: say what the diagram shows, where to start looking and why it matters',
    each:
      'Each part is a separate explanation of three to five sentences. Point to it ("Look at the ...", "Now find the ..."). For a structure or component, say what it is, what it does, and its role in the whole system: what the system needs it for and what would go wrong without it. For a stage, step, group or row, say what it means, why it happens and how it leads to or connects with the parts around it. Never just repeat the label.',
    summary: 'three or four sentences: pull the parts together to show how the whole works, ask the student one short question to check understanding, say "Think about it", then give the answer, and end with one thing examiners look for',
  },
  practical: {
    what: 'a practical experiment, as a teacher in the laboratory',
    parts: 'The method steps, in order',
    intro: 'three or four sentences: say what the experiment finds out, the scientific idea behind it in simple words, and what we expect to see and why',
    each:
      'Each step is a separate explanation of three to five sentences. Say what to do and which apparatus is used, then explain why it is done and the science behind it: what this step controls, measures or makes happen. Say what would go wrong if it were done badly, and give the safety point or the way to make the reading accurate when there is one. Never just repeat the step.',
    summary:
      'four or five sentences: say what the results should show and why, how to write the conclusion in the examination, one likely source of error and how to reduce it, and one thing examiners look for',
  },
  result: {
    what: 'the result of a practical the student has just done',
    parts: 'What the student observed or worked out, in order, ending with the conclusion',
    intro: 'two sentences: say what the experiment was testing and what the student has found',
    each:
      'Each part is a separate explanation of two to four sentences. Explain what this observation, reading or line of working means and why it came out like this, using the science behind it. For a calculation line, say what it calculates and why that step is needed. Never just repeat the line.',
    summary:
      'three or four sentences: how to write this conclusion in the examination, one likely source of error and how to reduce it, and one thing examiners look for',
  },
  lesson: {
    what: 'a lesson from the student’s notes',
    parts: 'The paragraphs of the lesson and its worked examples, in order',
    intro: 'two or three sentences: greet the student briefly, say what we are going to learn today and why it matters in everyday life or in the examination',
    each:
      'Each part is a separate explanation of four to seven sentences that teaches that paragraph or worked example. Start with its main idea in simpler words, then explain how and why, then give an everyday example. When a paragraph is a list, group the items and explain the reason behind them, naming each key term, instead of reading them one by one. For a worked example, talk the student through each step and why it is done, then say how to check the answer.',
    summary:
      'four or five sentences: recap the two or three most important points, ask the student one short question to check understanding, say "Think about it", then give the answer, and end with one encouraging sentence',
  },
};

// The teacher must teach, not read back. A part is "read back" when its
// explanation is hardly longer than the text it explains, or is mostly made of
// that text's words; a part that is too short cannot be a real explanation.
const words = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
// Small words every sentence shares, left out when comparing wording.
const COMMON = new Set(
  'a an the and or but of to in on at by for from with as is are was were be been it its this that these those there their they them we you your our he she his her which who what when where why how not no so than then into out up down over also can will would should could may might must do does did has have had if each all any some more most very just only same such one two three le la les un une des du de et ou en au aux est sont il elle ils elles on nous vous ce cet cette ces qui que quoi dans pour par sur avec pas plus ne se sa son ses leur leurs'.split(' ')
);
const content = (s) => words(s).filter((w) => !COMMON.has(w));
const MIN_WORDS = { diagram: 28, practical: 30, result: 18, lesson: 45 };
export function readsBack(kind, source, explanation) {
  const all = words(explanation);
  if (all.length < MIN_WORDS[kind]) return true;
  const out = content(explanation);
  const src = content(source);
  if (!src.length || !out.length) return false;
  const known = new Set(src);
  const copied = out.filter((w) => known.has(w)).length / out.length;
  return all.length < words(source).length * 1.3 && copied > 0.8;
}
const poorParts = (kind, items, reply) => items.map((src, i) => (readsBack(kind, src, reply.items[i]) ? i : -1)).filter((i) => i >= 0);

// kind: 'diagram' (labels and facts), 'practical' (method steps), 'result' (a
// practical's observations and conclusion) or 'lesson' (paragraphs and worked
// examples).
export async function explainItems(env, { kind, subject, lang, title, items, context, className }) {
  const t = TEACH[kind];
  const prompt = [
    subjectLine(subject),
    classGuide(className),
    `You are teaching ${t.what}: "${title}".${context ? `\nAbout it: ${context}` : ''}`,
    `${t.parts}:\n${items.map((x, i) => `${i + 1}. ${x}`).join('\n')}`,
    `Write in ${lang === 'fr' ? 'French' : 'English'}.
"intro": ${t.intro}.
"items": exactly ${items.length} entries, one per part in the same order. ${t.each}
"summary": ${t.summary}.
Reply with JSON only: {"intro": string, "items": [string], "summary": string}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  const provider = aiProvider(env);
  if (!provider) throw new HttpError(503, 'The tutor is not available yet.', 'ai_unavailable');
  const maxTokens = kind === 'lesson' ? 6000 : 4000;
  const tidy = (t) => clean(t).replace(/\*\*/g, '');
  let feedback = null; // what was wrong with the last reply
  let best = null; // the best usable reply so far, and how many parts were read back
  for (const temperature of [0.3, 0.2, 0]) {
    const messages = [{ role: 'user', content: prompt }];
    if (feedback) messages.push({ role: 'assistant', content: feedback.reply }, { role: 'user', content: feedback.note });
    let text;
    if (provider === 'groq') {
      ({ text } = await groqChat(env, { json: true, maxTokens, temperature, messages: [{ role: 'system', content: EXPLAIN_SYSTEM }, ...messages] }));
    } else {
      const response = await client(env).beta.messages.create({ model: MODEL, max_tokens: 8000, system: EXPLAIN_SYSTEM, output_config: { effort: 'low' }, ...FALLBACK, messages });
      text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    }
    let parsed;
    try {
      const raw = clean(text).replace(/^```(?:json)?\s*|\s*```$/g, '');
      parsed = Explained.parse(JSON.parse(raw));
    } catch {
      feedback = null; // malformed reply: ask again
      continue;
    }
    if (parsed.items.length !== items.length) {
      feedback = { reply: text, note: `Your reply has ${parsed.items.length} items but there are ${items.length} parts. Reply again with exactly ${items.length} items, one per part, in the same order. JSON only.` };
      continue;
    }
    const reply = { intro: tidy(parsed.intro), items: parsed.items.map(tidy), summary: tidy(parsed.summary) };
    const poor = poorParts(kind, items, reply);
    if (!poor.length) return reply;
    if (!best || poor.length < best.poor) best = { reply, poor: poor.length };
    feedback = {
      reply: text,
      note: `Parts ${poor.map((i) => i + 1).join(', ')} only repeat the text or are too short. Do not read the text back: teach each of those parts properly, in your own words, as the instructions say (what it is, what it does or means, why, and how it connects to the rest). Reply again with the whole JSON, all ${items.length} items.`,
    };
  }
  // Every attempt read some parts back: keep the best reply if most of it teaches.
  if (best && best.poor <= Math.floor(items.length / 4)) return best.reply;
  throw new HttpError(502, 'The tutor could not prepare this explanation. Try again.', 'explain_failed');
}

// ---------- the workspace: solving a question on the board, step by step ----------

const SOLVE_SYSTEM = `You are the Klass8 tutor, an experienced Cameroonian secondary school teacher, solving a question on the board in front of your class. You write a few short lines on the board for each step and explain aloud what you are writing and why, exactly as a good teacher does.

Rules:
- Solve the question completely and correctly, at the level of the student's class and in the method their syllabus uses.
- Teach in steps, in order: what the question asks, what we are given, the idea, law or formula we need, each stage of the working, and the final answer. Use between 3 and 8 steps.
- "board": what you write on the board for that step: at most 4 short lines separated by \\n. Write maths in plain text with units, for example: v = u + at, = 0 + 2 × 5, = 10 m/s, x², H₂O, CO₂, →, ⇌. Never use LaTeX, markdown or asterisks.
- "say": what you say aloud while writing that step: two to four short spoken sentences that explain why, not only what. It is read by a speech engine, so write words, not symbols: "v equals u plus a t", "metres per second", "carbon dioxide", "H two O". No brackets, no lists, no markdown.
- Questions that are not calculations (definitions, explanations, descriptions, comparisons, diagrams) are also taught in steps: the key idea, the explanation, an example, then how to write it in the examination.
- For a multiple-choice question, work out the answer, then say why each wrong option is wrong in one short step.
- "answer": the final answer in one or two short lines, with units.
- "check": one sentence: a quick way to check the answer, or the mistake students most often make in this kind of question.
- "similar": a new practice question of the same kind, with different numbers or a different example, for the student to try. Do not answer it.
- Never invent data that the question does not give; if something is missing, state the assumption you make.
- Never use em dashes.

Reply with JSON only, in exactly this shape:
{"title": string, "steps": [{"board": string, "say": string}], "answer": string, "check": string, "similar": string}`;

const Solved = z.object({
  title: z.coerce.string(),
  steps: z.array(z.object({ board: z.coerce.string(), say: z.coerce.string() }).passthrough()).min(2).max(10),
  answer: z.coerce.string(),
  check: z.coerce.string().default(''),
  similar: z.coerce.string().default(''),
});

// Board text is plain: if the model slips into LaTeX, turn it into ordinary
// symbols (½, x², H₂O, θ) so nothing looks like code on the board.
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻' };
const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', theta: 'θ', lambda: 'λ', mu: 'µ', rho: 'ρ', pi: 'π', omega: 'ω', Omega: 'Ω', sigma: 'σ', phi: 'φ', eta: 'η' };
const fraction = (a, b) => (a === '1' && b === '2' ? '½' : a === '1' && b === '4' ? '¼' : `${/^\w+$/.test(a) ? a : `(${a})`}/${/^\w+$/.test(b) ? b : `(${b})`}`);
export const plainBoard = (t) =>
  clean(t)
    .replace(/\*\*/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\$+/g, '')
    .replace(/\\(left|right)\b/g, '')
    .replace(/\\(times|cdot)/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\(rightarrow|to)\b/g, '→')
    .replace(/\\(rightleftharpoons|leftrightharpoons)/g, '⇌')
    .replace(/\\(approx)/g, '≈')
    .replace(/\\(geq|ge)\b/g, '≥')
    .replace(/\\(leq|le)\b/g, '≤')
    .replace(/\\degree|\^\\circ|\^\{\\circ\}/g, '°')
    .replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, (m, a, b) => fraction(a.trim(), b.trim()))
    .replace(/\\sqrt\{([^{}]*)\}/g, '√($1)')
    .replace(/\\(?:text|mathrm|mathbf)\{([^{}]*)\}/g, '$1')
    .replace(/\\([A-Za-z]+)/g, (m, w) => GREEK[w] || '')
    .replace(/\^\{?(-?\d+)\}?/g, (m, d) => [...d].map((c) => SUP[c] || c).join(''))
    .replace(/([A-Za-z)])_\{?(\d+)\}?/g, (m, a, d) => a + [...d].map((c) => SUB[c] || c).join(''))
    .replace(/[{}]/g, '')
    .split('\n')
    .map((l) => l.replace(/ {2,}/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 6)
    .join('\n');
const spoken = (t) => clean(t).replace(/\*\*|[#`$]/g, '').replace(/\s+/g, ' ').trim();

// thrift (the night engine): one key at a time, and the given reasoning depth
export async function solveQuestion(env, { subject, lang, className, question, lesson, note, thrift = null }) {
  const provider = aiProvider(env);
  if (!provider) throw new HttpError(503, 'The tutor is not available yet.', 'ai_unavailable');
  const prompt = [
    `Subject: ${subjectTitle(subject)}.`,
    classGuide(className),
    lessonNote(lesson),
    `Write in ${lang === 'fr' ? 'French' : 'English'}.`,
    `Question to solve on the board:\n"""\n${question}\n"""`,
    note ? `A first attempt at this question was checked by an examiner and was wrong: ${note}\nSolve it again from the start and get it right.` : null,
  ]
    .filter(Boolean)
    .join('\n\n');
  for (const temperature of [0.2, 0]) {
    let text;
    if (provider === 'groq') {
      ({ text } = await groqChat(env, { json: true, maxTokens: 6000, temperature, reasoning: thrift?.reasoning || 'high', ...(thrift ? { hedge: false } : {}), messages: [{ role: 'system', content: SOLVE_SYSTEM }, { role: 'user', content: prompt }] }));
    } else {
      const response = await client(env).beta.messages.create({ model: MODEL, max_tokens: 8000, system: SOLVE_SYSTEM, output_config: { effort: 'high' }, ...FALLBACK, messages: [{ role: 'user', content: prompt }] });
      if (response.stop_reason === 'refusal') throw new HttpError(422, 'The tutor can only solve secondary school questions.', 'solve_refused');
      text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    }
    try {
      const raw = clean(text).replace(/^```(?:json)?\s*|\s*```$/g, '');
      const s = Solved.parse(JSON.parse(raw));
      const steps = s.steps.map((st) => ({ board: plainBoard(st.board), say: spoken(st.say) })).filter((st) => st.board || st.say);
      if (steps.length < 2) continue;
      return { title: spoken(s.title).slice(0, 160), steps, answer: plainBoard(s.answer), check: spoken(s.check), similar: spoken(s.similar) };
    } catch {
      // malformed reply: try once more at temperature 0
    }
  }
  throw new HttpError(502, 'The tutor could not solve this question just now. Try again or rephrase it.', 'solve_failed');
}

// ---------- questions from a photo, checked solutions, schemes for any question ----------

const READ_PROMPT = `This photo shows a school question: from an examination paper, a textbook, a worksheet or written by hand. Write the question out exactly as it appears: every part label ((a), (b), (i)), every number with its unit, every option of a multiple-choice question, and the marks shown, for example (4 marks). Where the question has a diagram, table or graph, describe what it shows in square brackets with all its values and labels, for example [Diagram: a ray of light meets a glass block at 40 degrees to the normal]. Do not answer the question. Output only the question. If there is no readable question in the photo, output exactly: [UNREADABLE]`;

// Writes out the question in a photo, word for word, for solving or marking.
export async function readQuestion(env, image) {
  const provider = aiProvider(env);
  if (!provider) throw new HttpError(503, 'The tutor is not available yet.', 'ai_unavailable');
  let text;
  if (provider === 'groq') {
    ({ text } = await groqChat(env, {
      vision: true,
      maxTokens: 1500,
      temperature: 0,
      messages: [{ role: 'user', content: [{ type: 'text', text: READ_PROMPT }, { type: 'image_url', image_url: { url: `data:${image.mediaType};base64,${image.data}` } }] }],
    }));
  } else {
    const response = await client(env).beta.messages.create({
      model: MODEL,
      max_tokens: 2000,
      ...FALLBACK,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } }, { type: 'text', text: READ_PROMPT }] }],
    });
    text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }
  const q = clean(text || '').trim();
  if (q.length < 5 || /\[UNREADABLE\]/i.test(q)) {
    throw new HttpError(422, 'The question in this photo could not be read. Take a closer, clearer photo in good light, or type the question.', 'unreadable');
  }
  return q.slice(0, 3000);
}

const CHECK_SYSTEM = `You are a senior Cameroon GCE examiner checking a worked solution before a student sees it. First work the question out yourself, independently. Then check every step of the solution against your own working: each number and calculation, each unit, sign and rounding, each formula, each balanced equation, each definition and fact. Be strict: an answer that is wrong, incomplete or not what the question asks is not correct.
Reply with JSON only: {"correct": true} if the whole solution is right, or {"correct": false, "problems": string} where "problems" says exactly what is wrong and what the right working or answer is.`;

const Checked = z.object({ correct: z.coerce.boolean(), problems: z.coerce.string().default('') });

// A second, independent pass over a solution. Returns { correct, problems };
// a check that cannot be done never blocks the solution.
export async function checkSolution(env, { subject, className, question, solution, thrift = null }) {
  const provider = aiProvider(env);
  const written = solution.steps.map((s, i) => `Step ${i + 1}: ${s.board}`).join('\n') + `\nFinal answer: ${solution.answer}`;
  const prompt = [subjectLine(subject), classGuide(className), `Question:\n"""\n${question}\n"""`, `Worked solution to check:\n"""\n${written}\n"""`].filter(Boolean).join('\n\n');
  try {
    let text;
    if (provider === 'groq') {
      ({ text } = await groqChat(env, {
      ...(thrift ? { hedge: false } : {}), json: true, maxTokens: 4000, temperature: 0, reasoning: 'high', messages: [{ role: 'system', content: CHECK_SYSTEM }, { role: 'user', content: prompt }] }));
    } else if (provider === 'anthropic') {
      const response = await client(env).beta.messages.create({ model: MODEL, max_tokens: 6000, system: CHECK_SYSTEM, output_config: { effort: 'high' }, ...FALLBACK, messages: [{ role: 'user', content: prompt }] });
      text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    } else return { correct: true, problems: '' };
    const parsed = Checked.parse(JSON.parse(clean(text).replace(/^```(?:json)?\s*|\s*```$/g, '')));
    return { correct: parsed.correct, problems: parsed.problems.slice(0, 1500) };
  } catch {
    return { correct: true, problems: '' };
  }
}

const SCHEME_SYSTEM = `You are a senior Cameroon GCE examiner writing the mark scheme for one question, as the GCE Board would, so that a student's answer can be marked fairly.
Rules:
- Use the marks printed on the question if they are shown, for example (6 marks) or [4]; add them up over the parts. If no marks are shown, give a fair total between 2 and 20 for the work the question asks for.
- One mark point for each creditable fact, step or skill, each worth 1 or 2 marks, adding up exactly to the total. At most 12 points.
- Calculations: method, substitution, and answer with its unit as separate points.
- Practical (Paper 3) questions: readings and their precision, a table with headings and units, the graph (scales, labelled axes, points plotted, best-fit line), calculations, the conclusion, and sources of error or precautions, as the question asks.
- Write each point as the examiner would: what the student must write or do to earn it.
- Never use em dashes.
Reply with JSON only: {"total": number, "scheme": [{"point": string, "marks": number}]}`;

const Scheme = z.object({ total: z.coerce.number(), scheme: z.array(z.object({ point: z.coerce.string(), marks: z.coerce.number() })).min(1) });

// A mark scheme for a question that has none in the app (a Paper 3 question,
// a past paper, homework), worked out the way an examiner would.
export async function writeScheme(env, { subject, className, question }) {
  const provider = aiProvider(env);
  if (!provider) throw new HttpError(503, 'Marking is not available yet.', 'ai_unavailable');
  const prompt = [subjectLine(subject), classGuide(className), `Question:\n"""\n${question}\n"""`].filter(Boolean).join('\n\n');
  for (const temperature of [0.1, 0]) {
    let text;
    if (provider === 'groq') {
      ({ text } = await groqChat(env, { json: true, maxTokens: 3000, temperature, reasoning: 'medium', messages: [{ role: 'system', content: SCHEME_SYSTEM }, { role: 'user', content: prompt }] }));
    } else {
      const response = await client(env).beta.messages.create({ model: MODEL, max_tokens: 4000, system: SCHEME_SYSTEM, output_config: { effort: 'medium' }, ...FALLBACK, messages: [{ role: 'user', content: prompt }] });
      text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    }
    try {
      const s = Scheme.parse(JSON.parse(clean(text).replace(/^```(?:json)?\s*|\s*```$/g, '')));
      const scheme = s.scheme
        .slice(0, 12)
        .map((p) => ({ point: clean(p.point).slice(0, 400), marks: Math.max(1, Math.min(10, Math.round(p.marks) || 1)) }))
        .filter((p) => p.point.length >= 3);
      const total = scheme.reduce((a, p) => a + p.marks, 0);
      if (scheme.length && total >= 1 && total <= 40) return { scheme, total };
    } catch {
      // malformed: try once more at temperature 0
    }
  }
  throw new HttpError(502, 'A mark scheme could not be written for this question. Try again, or type the question.', 'scheme_failed');
}
