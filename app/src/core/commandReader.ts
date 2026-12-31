/**
 * Command reader: turns heard words into commands.
 *
 * It only acts on "Hey Favor" followed by a known command. It knows nothing
 * about microphones, speech engines or slides, so each can change on its own.
 */

import { voice } from '../languages';
import { plain, toWords } from '../languages/voice';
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

/** The wake phrase as words, in the spelling that speech engines use. */
export const wakeWords = (wakePhrase: string): string[] =>
  toWords(wakePhrase).map((word) => voice().spelling[word] ?? word);

/** One word is too easy to say by accident, above all "favor" in church. */
export const isGoodWakePhrase = (wakePhrase: string): boolean =>
  toWords(wakePhrase).length >= 2;

function isWakeAt(words: string[], at: number, wake: string[]): boolean {
  const { wakeSounds } = voice();
  return wake.every((expected, i) => {
    const word = words[at + i];
    if (word === undefined) return false;
    return plain(word) === plain(expected) || (wakeSounds[expected]?.includes(word) ?? false);
  });
}

export const readsAsWake = (words: string[], wakePhrase: string): boolean => {
  const wake = wakeWords(wakePhrase);
  return words.length === wake.length && isWakeAt(words, 0, wake);
};

/** Long enough for the longest command, such as "start a five minute timer". */
const longestCommand = () => Math.max(...voice().say.map((say) => toWords(say).length));

/**
 * Splits speech at every wake phrase. Words before the first one are dropped.
 * `confidences` has one number for each word, when the engine gives them.
 * `learned` has the words that the engine writes for this presenter's voice.
 */
export function readSpeech(
  text: string,
  wakePhrase = voice().wakePhrase,
  confidences: number[] = [],
  learned: Learned[] = [],
): Segment[] {
  const words = toWords(text);
  const wake = wakeWords(wakePhrase);
  const commandWords = longestCommand();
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
      if (segment && segment.rest.length <= commandWords && words[i] !== 'unk') {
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

const LONGEST_TIMER = 180;
const LONGEST_TOPIC_WORDS = 6;
/** Commands without a number or a topic. The first match wins. */
const SIMPLE = ['next', 'back', 'first', 'last', 'black', 'resume'] as const;

export function matchCommand(heard: string[]): Command | null {
  const { patterns, please, readNumber } = voice();
  const words = heard.filter((word) => !please.includes(word));
  const phrase = words.map(plain).join(' ');

  const find = patterns.find.exec(phrase);
  if (find) {
    // "unk" is a sound the offline engine does not know. The topic ends there.
    const start = words.length - find[1].split(' ').length;
    const topic = words.slice(start).join(' ').split(' unk')[0].split(' ').slice(0, LONGEST_TOPIC_WORDS).join(' ');
    return topic === 'unk' ? null : { type: 'find', topic };
  }
  if (patterns['stop-timer'].test(phrase)) return { type: 'stop-timer' };
  const timer = patterns.timer.exec(phrase);
  if (timer) {
    const minutes = readNumber(timer.slice(1).find(Boolean)!.split(' '));
    return minutes && minutes <= LONGEST_TIMER ? { type: 'timer', minutes } : null;
  }

  const goto = patterns.goto.exec(phrase);
  if (goto) {
    const slide = readNumber(goto[1].split(' '));
    // Not a number in "diapo suivante", where the kind of slide comes last.
    if (slide !== null) return { type: 'goto', slide };
  }
  const type = SIMPLE.find((simple) => patterns[simple].test(phrase));
  return type ? { type } : null;
}
