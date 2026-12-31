import type { Voice } from './voice';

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
function readNumber(words: string[]): number | null {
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

/** Lets "firewall" find "firewalls", and "policy" find "policies". */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(?:s|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

export const voice: Voice = {
  wakePhrase: 'Hey Favor',
  spelling: { favour: 'favor' },
  wakeSounds: {
    hey: ['hay', 'hei', 'hi'],
    favor: ['favour', 'favors', 'favours', 'flavor', 'flavour', 'faver', 'fever'],
  },
  say: [
    'next slide', 'go back', 'black screen', 'resume', 'go to slide 5', 'last slide',
    'first slide', 'start a 5-minute timer', 'stop the timer',
  ],
  searchExample: 'show the slide about…',
  searchWordings: ['show the slide about', 'show me the slide about', 'find'],
  otherWordings: [
    'next', 'go forward', 'go to the next slide', 'back', 'previous', 'previous slide',
    'go back to slide', 'go to slide', 'slide', 'slide number', 'open slide',
    'hide the screen', 'show the slide', 'go to the start', 'go to the end',
    'go to the first slide', 'go to the last slide', 'start a', 'minute timer', 'stop timer',
  ],
  normalSpeech: [
    'on the next slide we will', 'the last slide', 'the lord', 'a favor', 'found favor',
    'favorite', 'hey pastor', 'hey everybody', 'hey father', 'hey', 'and', 'the', 'we', 'you',
    'is', 'of', 'to', 'in', 'it', 'that', 'a', 'for', 'was', 'god', 'he', 'they', 'this', 'will',
    'so', 'not', 'have', 'are', 'say', 'somebody',
  ],
  commonWords: `a about after all also am an and any are as at be because been before but by can come could
    day did do does down for from get go going good had has have he hello her here hey hi him his
    how i if im in into is it its just know let like look lord make man many may me more my new no
    not now of oh okay on one or our out over people please right said say see she so some take
    than that the their them then there these they thing think this time to two up us very want
    was way we well were what when where which who will with would yeah yes you your`.split(/\s+/),
  smallWords: ('a an and are as at be but by can do for from had has have how i in is it its my of on or our ' +
    'so that the their them then they this to was we what when where which who will with you your ' +
    'slide slides about').split(' '),
  canGrow: ['go back', 'show the slide'],
  please: ['please'],
  // The full phrases may be followed by more speech, because presenters keep talking:
  // "Hey Favor, next slide. Now here we see..." One-word commands must stand alone, so
  // "Hey Favor, next week..." is ignored.
  patterns: {
    next: /^(?:go |move )?(?:to )?(?:the )?next slide\b|^go forward\b|^next$/,
    back: /^(?:go |move )?(?:back )?(?:to )?(?:the )?previous slide\b|^go back\b(?! (?:to|two|three|four|five|\d+)\b)|^(?:back|previous)$/,
    goto: /^(?:go |open )?(?:back )?(?:to )?(?:the )?slide (?:number )?(.+)$/,
    first: /^(?:go )?(?:to )?(?:the )?first slide\b|^go to the start\b/,
    last: /^(?:go )?(?:to )?(?:the )?last slide\b|^go to the end\b/,
    black: /^black screen\b|^hide the screen\b/,
    resume: /^resume\b|^show the slide\b(?! about\b)/,
    find: /^(?:show (?:me )?the slide about|find(?: the slide about)?) (.+)$/,
    timer: /^(?:start |set )?(?:an? )?(.+?) minutes? timer\b/,
    'stop-timer': /^stop (?:the )?timer\b/,
  },
  numberWords: [...Object.keys(ONES).slice(1), ...Object.keys(TENS).filter((word) => word !== 'fourty'), 'hundred'],
  five: 'five',
  readNumber,
  stem,
};
