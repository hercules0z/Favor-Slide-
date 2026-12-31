/**
 * Learns how one presenter's voice sounds to the speech engine.
 *
 * The engine itself does not change. When it writes "a fever next slide" for this
 * presenter's "Hey Favor, next slide", the app remembers that those words mean the
 * command. Only words are kept, never sound.
 */
import { matchCommand, readsAsWake, toWords, wakeWords } from './commandReader';
import { COMMANDS, NORMAL_SPEECH, OTHER_WORDINGS } from './phrases';

export interface Learned {
  /** Stands for the wake phrase, for the command after it, or for both together. */
  part: 'wake' | 'command' | 'both';
  heard: string;
  /** The command in words the reader knows. Empty for the wake phrase alone. */
  means: string;
}

/** Words of a phrase as speech engines write them: "5" becomes "five". */
export const spoken = (say: string) => toWords(say.replace('5', 'five'));

// A learned phrase made only of these would move slides during normal speech.
const COMMON = new Set(
  `a about after all also am an and any are as at be because been before but by can come could
  day did do does down for from get go going good had has have he hello her here hey hi him his
  how i if im in into is it its just know let like look lord make man many may me more my new no
  not now of oh okay on one or our out over people please right said say see she so some take
  than that the their them then there these they thing think this time to two up us very want
  was way we well were what when where which who will with would yeah yes you your unk`.split(/\s+/),
);
const NORMAL = new Set(NORMAL_SPEECH);
const WORDINGS = [...COMMANDS.map(({ say }) => say), ...OTHER_WORDINGS].map((say) =>
  spoken(say).join(' '),
);

const isUnusual = (words: string[]) =>
  words.some((word) => !COMMON.has(word)) && !words.includes('unk') && !NORMAL.has(words.join(' '));

const sameCommand = (a: string[], b: string[]) => {
  const command = matchCommand(a);
  return command !== null && JSON.stringify(command) === JSON.stringify(matchCommand(b));
};

/** What to remember when `text` was written for "wake phrase + say". Null if it is unsafe. */
export function learnFrom(text: string, say: string, wakePhrase: string): Learned | null {
  const words = toWords(text);
  const wanted = spoken(say);
  const wake = wakeWords(wakePhrase);
  if (!soundsAlike(words, [...wake, ...wanted])) return null;

  // The command was clear, so what came before it was the wake phrase.
  for (let i = 1; i < words.length; i++) {
    if (!sameCommand(words.slice(i), wanted)) continue;
    const heard = words.slice(0, i);
    const isSafe = heard.length >= 2 && isUnusual(heard) && !readsAsWake(heard, wakePhrase);
    return isSafe ? { part: 'wake', heard: heard.join(' '), means: '' } : null;
  }

  if (readsAsWake(words.slice(0, wake.length), wakePhrase)) {
    let heard = words.slice(wake.length);
    let means = wanted;
    // Learn "go to slide" for every number, not only for the one in the exercise.
    if (matchCommand(wanted)?.type === 'goto' && heard.length > 1 && heard.at(-1) === wanted.at(-1)) {
      heard = heard.slice(0, -1);
      means = wanted.slice(0, -1);
    }
    const phrase = heard.join(' ');
    const isSafe =
      heard.length > 0 &&
      isUnusual(heard) &&
      !matchCommand(heard) &&
      !WORDINGS.some((wording) => `${wording} `.startsWith(`${phrase} `));
    return isSafe ? { part: 'command', heard: phrase, means: means.join(' ') } : null;
  }

  const isSafe = words.length >= 3 && isUnusual(words);
  return isSafe ? { part: 'both', heard: words.join(' '), means: wanted.join(' ') } : null;
}

/** Removes repeats, and words that would have to mean two different commands. */
export function tidy(learned: Learned[]): Learned[] {
  const byHeard = new Map<string, Learned | null>();
  for (const item of learned) {
    const key = `${item.part}:${item.heard}`;
    const known = byHeard.get(key);
    byHeard.set(key, known === undefined || known?.means === item.means ? item : null);
  }
  return [...byHeard.values()].filter((item) => item !== null);
}

/** False for a cough, or for talking to somebody else during the exercise. */
export function soundsAlike(heard: string[], wanted: string[]): boolean {
  const [a, b] = [heard.join(''), wanted.join('')];
  return distance(a, b) / Math.max(a.length, b.length) <= 0.6;
}

/** How many letters must change to turn one text into the other. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}
