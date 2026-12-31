/**
 * Command reader: turns heard words into commands.
 *
 * It only acts on "Hey Favor" followed by a known command. It knows nothing
 * about microphones, speech engines or slides, so each can change on its own.
 */

import type { Learned } from './voiceTraining';

/** Commands that change what is showing. */
export type ShowCommand =
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'goto'; slide: number }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'black' }
  | { type: 'resume' }
  | { type: 'timer'; minutes: number }
  | { type: 'stop-timer' };

export type Command = ShowCommand | { type: 'find'; topic: string };

/** The words that followed one "Hey Favor", and the command they make, if any. */
export interface Segment {
  rest: string[];
  command: Command | null;
  /** How sure the engine is, from 0 to 1. It is 1 when the engine does not say. */
  confidence: number;
}

export const DEFAULT_WAKE_PHRASE = 'Hey Favor';

const HEY = new Set(['hey', 'hay', 'hei', 'hi']);

// Spellings that speech engines return for "Favor". Kept short on purpose:
// every extra word is another chance for a slide to move by mistake.
const FAVOR = new Set([
  'favor', 'favour', 'favors', 'favours', 'flavor', 'flavour', 'faver', 'fever',
]);

export function toWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** The wake phrase as words, in the spelling that speech engines use. */
export const wakeWords = (wakePhrase: string): string[] =>
  toWords(wakePhrase).map((word) => (word === 'favour' ? 'favor' : word));

/** One word is too easy to say by accident, above all "favor" in church. */
export const isGoodWakePhrase = (wakePhrase: string): boolean =>
  toWords(wakePhrase).length >= 2;

function isWakeAt(words: string[], at: number, wake: string[]): boolean {
  return wake.every((expected, i) => {
    const word = words[at + i];
    if (expected === 'hey') return HEY.has(word);
    if (expected === 'favor') return FAVOR.has(word);
    return word === expected;
  });
}

export const readsAsWake = (words: string[], wakePhrase: string): boolean => {
  const wake = wakeWords(wakePhrase);
  return words.length === wake.length && isWakeAt(words, 0, wake);
};

/** Long enough for the longest command, "start a five minute timer". */
const COMMAND_WORDS = 5;

/**
 * Splits speech at every wake phrase. Words before the first one are dropped.
 * `confidences` has one number for each word, when the engine gives them.
 * `learned` has the words that the engine writes for this presenter's voice.
 */
export function readSpeech(
  text: string,
  wakePhrase = DEFAULT_WAKE_PHRASE,
  confidences: number[] = [],
  learned: Learned[] = [],
): Segment[] {
  const words = toWords(text);
  const wake = wakeWords(wakePhrase);
  const segments: { rest: string[]; sure: number[] }[] = [];
  for (let i = 0; i < words.length; i++) {
    const both = isWakeAt(words, i, wake) ? null : findLearned(words, i, 'both', learned);
    const wakeLength = isWakeAt(words, i, wake) ? wake.length : learnedWakeLength(words, i, learned);
    if (both) {
      const { length } = both.heard.split(' ');
      segments.push({ rest: both.means.split(' '), sure: confidences.slice(i, i + length) });
      i += length - 1;
    } else if (wakeLength > 0) {
      segments.push({ rest: [], sure: confidences.slice(i, i + wakeLength) });
      i += wakeLength - 1;
    } else {
      const segment = segments.at(-1);
      segment?.rest.push(words[i]);
      if (segment && segment.rest.length <= COMMAND_WORDS && words[i] !== 'unk') {
        segment.sure.push(confidences[i] ?? 1);
      }
    }
  }
  return segments.map(({ rest: heard, sure }) => {
    const rest = correct(heard, learned);
    return { rest, command: matchCommand(rest), confidence: Math.min(1, ...sure) };
  });
}

/** The longest learned words of one kind that start at this place. */
function findLearned(words: string[], at: number, part: Learned['part'], learned: Learned[]) {
  const text = `${words.slice(at).join(' ')} `;
  return learned
    .filter((item) => item.part === part && text.startsWith(`${item.heard} `))
    .sort((a, b) => b.heard.length - a.heard.length)
    .at(0);
}

/** Learned words count as the wake phrase only when a command follows at once. */
function learnedWakeLength(words: string[], at: number, learned: Learned[]): number {
  const wake = findLearned(words, at, 'wake', learned);
  if (!wake) return 0;
  const { length } = wake.heard.split(' ');
  return matchCommand(correct(words.slice(at + length), learned)) ? length : 0;
}

function correct(rest: string[], learned: Learned[]): string[] {
  if (matchCommand(rest)) return rest;
  const found = findLearned(rest, 0, 'command', learned);
  if (!found) return rest;
  const { length } = found.heard.split(' ');
  // One word must stand alone, as with "next".
  if (length === 1 && rest.length > 1) return rest;
  return [...found.means.split(' '), ...rest.slice(length)];
}

const GOTO = /^(?:go |open )?(?:back )?(?:to )?(?:the )?slide (?:number )?(.+)$/;

// The full phrases may be followed by more speech, because presenters keep
// talking: "Hey Favor, next slide. Now here we see..."
const NEXT = /^(?:go |move )?(?:to )?(?:the )?next slide\b|^go forward\b/;
const BACK =
  /^(?:go |move )?(?:back )?(?:to )?(?:the )?previous slide\b|^go back\b(?! (?:to|two|three|four|five|\d+)\b)/;

// One-word commands must stand alone, so "Hey Favor, next week..." is ignored.
const NEXT_ALONE = /^next$/;
const BACK_ALONE = /^(?:back|previous)$/;

const FIRST = /^(?:go )?(?:to )?(?:the )?first slide\b|^go to the start\b/;
const LAST = /^(?:go )?(?:to )?(?:the )?last slide\b|^go to the end\b/;
const BLACK = /^black screen\b|^hide the screen\b/;
const RESUME = /^resume\b|^show the slide\b(?! about\b)/;
const FIND = /^(?:show (?:me )?the slide about|find(?: the slide about)?) (.+)$/;
const TIMER = /^(?:start |set )?(?:an? )?(.+?) minutes? timer\b/;
const STOP_TIMER = /^stop (?:the )?timer\b/;

const LONGEST_TIMER = 180;
const LONGEST_TOPIC_WORDS = 6;

export function matchCommand(words: string[]): Command | null {
  const phrase = words.filter((word) => word !== 'please').join(' ');

  const find = FIND.exec(phrase);
  if (find) {
    // "unk" is a sound the offline engine does not know. The topic ends there.
    const topic = find[1].split(' unk')[0].split(' ').slice(0, LONGEST_TOPIC_WORDS).join(' ');
    return topic === 'unk' ? null : { type: 'find', topic };
  }
  if (STOP_TIMER.test(phrase)) return { type: 'stop-timer' };
  const timer = TIMER.exec(phrase);
  if (timer) {
    const minutes = readNumber(timer[1].split(' '));
    return minutes && minutes <= LONGEST_TIMER ? { type: 'timer', minutes } : null;
  }

  const goto = GOTO.exec(phrase);
  if (goto) {
    const slide = readNumber(goto[1].split(' '));
    return slide === null ? null : { type: 'goto', slide };
  }
  if (NEXT.test(phrase) || NEXT_ALONE.test(phrase)) return { type: 'next' };
  if (BACK.test(phrase) || BACK_ALONE.test(phrase)) return { type: 'back' };
  if (FIRST.test(phrase)) return { type: 'first' };
  if (LAST.test(phrase)) return { type: 'last' };
  if (BLACK.test(phrase)) return { type: 'black' };
  if (RESUME.test(phrase)) return { type: 'resume' };
  return null;
}

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60,
  seventy: 70, eighty: 80, ninety: 90,
};
// "Slide two" is often written "slide to". Trusted only as the last word.
const SOUNDS_LIKE: Record<string, number> = { won: 1, to: 2, too: 2, for: 4, ate: 8 };

/** Reads a number from the start of the words: "5", "five", "twenty one". */
export function readNumber(words: string[]): number | null {
  const [first] = words;
  if (first === undefined) return null;
  if (/^\d{1,4}$/.test(first)) return Number(first);
  if (words.length === 1 && Object.hasOwn(SOUNDS_LIKE, first)) return SOUNDS_LIKE[first];

  const small = readBelowHundred(words);
  const next = words[small?.used ?? 1];
  const hundreds = first === 'a' ? 1 : small?.value;
  if (next === 'hundred' && hundreds !== undefined && hundreds > 0 && hundreds < 10) {
    let after = words.slice((small?.used ?? 1) + 1);
    if (after[0] === 'and') after = after.slice(1);
    return hundreds * 100 + (readBelowHundred(after)?.value ?? 0);
  }
  return small?.value ?? null;
}

function readBelowHundred(words: string[]): { value: number; used: number } | null {
  const [first, second] = words;
  if (first === undefined) return null;
  if (Object.hasOwn(ONES, first)) return { value: ONES[first], used: 1 };
  if (!Object.hasOwn(TENS, first)) return null;
  const unit = second !== undefined && Object.hasOwn(ONES, second) ? ONES[second] : 0;
  return unit >= 1 && unit <= 9
    ? { value: TENS[first] + unit, used: 2 }
    : { value: TENS[first], used: 1 };
}
