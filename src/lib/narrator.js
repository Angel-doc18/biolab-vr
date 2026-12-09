// Reads a list of short texts aloud one after another and reports which one is
// being spoken, so the screen can highlight the label or step it belongs to.
// say() reads a single text and reports it under a key, so its button can
// show that it is playing.
import { useCallback, useEffect, useRef, useState } from 'react';
import { speak, stop as stopVoice, voiceSession, warmVoice } from './voice';

export function useNarrator(lang = 'en') {
  const [index, setIndex] = useState(-1);
  const [saying, setSaying] = useState(null);
  const run = useRef(0);
  // the text being said and the sentence in it, to carry on from after a pause
  const spot = useRef(null); // { index, piece, quick }

  const stop = useCallback(() => {
    run.current += 1;
    spot.current = null;
    stopVoice();
    setIndex(-1);
    setSaying(null);
  }, []);

  // segments: [{ text, key }]; starts at `from` and calls onEnd after the last one.
  // session: the voice of an explanation this one carries on from (for example
  // the lesson before its diagram), so the voice stays the same. after: the
  // text spoken next (or a function giving it), asked for ahead of time.
  // Returns the session, for whatever follows. fromPiece and quickFirst start
  // the first text at a sentence (as where() gave it), to carry on after a
  // pause or a question.
  const play = useCallback(
    (segments, { from = 0, fromPiece = 0, quickFirst, onEnd, session = voiceSession(), after } = {}) => {
      stopVoice();
      run.current += 1;
      const mine = run.current;
      setSaying(null);
      const say = (i) => {
        if (mine !== run.current) return;
        if (i >= segments.length) {
          spot.current = null;
          setIndex(-1);
          onEnd?.();
          return;
        }
        setIndex(i);
        const next = i + 1 < segments.length ? segments[i + 1].text : typeof after === 'function' ? after() : after;
        const first = i === from;
        // The first words of a new explanation start with a short piece.
        const quick = first ? (quickFirst ?? !session.heard) : false;
        spot.current = { index: i, piece: first ? fromPiece : 0, quick };
        speak(segments[i].text, {
          lang,
          session,
          quick,
          fromPiece: first ? fromPiece : 0,
          onPiece: (k) => mine === run.current && spot.current && (spot.current.piece = k),
          next,
          onDone: () => say(i + 1),
          // Another part of the screen started speaking.
          onStopped: () => mine === run.current && setIndex(-1),
          onError: () => mine === run.current && setIndex(-1),
        });
      };
      say(from);
      return session;
    },
    [lang]
  );

  // A single text, for example a reading just taken (keep: false) or a result.
  const say = useCallback(
    (text, { keep = true, key = 'say' } = {}) => {
      stopVoice();
      run.current += 1;
      const mine = run.current;
      setIndex(-1);
      setSaying(key);
      const end = () => mine === run.current && setSaying(null);
      speak(text, { lang, keep, quick: true, onDone: end, onStopped: end, onError: end });
    },
    [lang]
  );

  useEffect(() => {
    warmVoice();
    return () => {
      run.current += 1;
      stopVoice();
    };
  }, []);

  // Where the reading is: { index, piece, quick }, or null when nothing plays.
  const where = useCallback(() => (spot.current ? { ...spot.current } : null), []);

  return { index, playing: index >= 0, saying, play, stop, say, where };
}
