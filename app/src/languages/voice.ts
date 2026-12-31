import type { Command } from '../core/commandReader';

/** What the app must know to understand spoken commands in one language. */
export interface Voice {
  wakePhrase: string;
  /** The wake phrase's words as the speech engine writes them, when that is different. */
  spelling: Record<string, string>;
  /** Other ways the engine writes a wake word. Kept short: each is a chance for a mistake. */
  wakeSounds: Record<string, string[]>;
  /** The main wording of each command, in the order of COMMAND_ORDER. */
  say: string[];
  /** Searching needs words from the slides, so the voice check cannot ask for it. */
  searchExample: string;
  searchWordings: string[];
  /** Every other wording the patterns accept. The offline engine listens for these. */
  otherWordings: string[];
  /**
   * Normal speech must have somewhere to go, or the engine squeezes it into a command.
   * Several of these are near misses of the wake phrase on purpose.
   */
  normalSpeech: string[];
  /** Everyday words. A learned phrase made only of these would move slides by mistake. */
  commonWords: string[];
  /** Words that say nothing about a slide's topic. */
  smallWords: string[];
  /** Phrases that may be about to become another command. */
  canGrow: string[];
  /** Said out of politeness, and skipped. */
  please: string[];
  /**
   * Tested on words without accents. "find", "goto" and "timer" have a group
   * for the topic or the number.
   */
  patterns: Record<Command['type'], RegExp>;
  /** All number words the engine should listen for. */
  numberWords: string[];
  /** "five": how the 5 in the examples is spoken. */
  five: string;
  /** Reads a number from the start of the words, without accents. */
  readNumber(words: string[]): number | null;
  /** Lets "firewall" find "firewalls". */
  stem(word: string): string;
}

export const COMMAND_ORDER: Command[] = [
  { type: 'next' },
  { type: 'back' },
  { type: 'black' },
  { type: 'resume' },
  { type: 'goto', slide: 5 },
  { type: 'last' },
  { type: 'first' },
  { type: 'timer', minutes: 5 },
  { type: 'stop-timer' },
];

/** Lower case words, with their accents. "unk" is a sound the offline engine does not know. */
export function toWords(text: string): string[] {
  return text
    .normalize('NFKC')
    .toLowerCase()
    // French joins short words to the next one: "l'écran" is "écran".
    .replace(/(?<!\p{L})(?:[cdjlmnst]|qu)['’](?=\p{L})/gu, '')
    .replace(/['’\u0640]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/** Without accents, and with one spelling for Arabic letters that people often mix. */
export const plain = (word: string): string =>
  word
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('ß', 'ss')
    .replaceAll('ى', 'ي')
    .replaceAll('ة', 'ه')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660));

const HIGHEST = 300;

/** Makes a number reader from the ways to say each number, up to 300. */
export function numbersFrom(ways: (n: number) => string[]) {
  const values = new Map<string, number>();
  const spoken = new Set<string>();
  let longest = 1;
  for (let n = 0; n <= HIGHEST; n++) {
    for (const way of ways(n)) {
      const words = toWords(way);
      words.forEach((word) => spoken.add(word));
      longest = Math.max(longest, words.length);
      const key = words.map(plain).join(' ');
      if (!values.has(key)) values.set(key, n);
    }
  }
  return {
    numberWords: [...spoken],
    readNumber(words: string[]): number | null {
      if (/^\d{1,4}$/.test(words[0] ?? '')) return Number(words[0]);
      for (let length = Math.min(longest, words.length); length > 0; length--) {
        const value = values.get(words.slice(0, length).join(' '));
        if (value !== undefined) return value;
      }
      return null;
    },
  };
}
