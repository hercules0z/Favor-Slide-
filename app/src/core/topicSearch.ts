import { toWords } from './commandReader';

export interface SlideText {
  title: string;
  /** All words on the slide, with the title. */
  text: string;
}

export interface Match {
  slide: number;
  title: string;
}

const SMALL_WORDS = new Set(
  ('a an and are as at be but by can do for from had has have how i in is it its my of on or our ' +
    'so that the their them then they this to was we what when where which who will with you your ' +
    'slide slides about unk').split(' '),
);

/** Lets "firewall" find "firewalls", and "policy" find "policies". */
function stem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(?:s|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

const topicWordsOf = (text: string) => toWords(text).filter((word) => !SMALL_WORDS.has(word));

/**
 * Finds the slides that hold the most words of the topic. One result can be shown
 * at once. Several must be offered to the presenter.
 */
export function findSlides(topic: string, slides: SlideText[]): Match[] {
  const wanted = [...new Set(topicWordsOf(topic).map(stem))];
  if (wanted.length === 0) return [];

  const count = (text: string) => {
    const words = new Set(toWords(text).map(stem));
    return wanted.filter((word) => words.has(word)).length;
  };
  const scored = slides.map(({ title, text }, i) => ({
    match: { slide: i + 1, title: title || `Slide ${i + 1}` },
    inText: count(text),
    inTitle: count(title),
  }));
  const most = Math.max(...scored.map(({ inText }) => inText));
  if (most === 0) return [];
  const best = scored.filter(({ inText }) => inText === most);
  // A slide called "Firewalls" is the slide about firewalls, even if others mention them.
  const byTitle = best.filter(({ inTitle }) => inTitle === most);
  return (byTitle.length === 1 ? byTitle : best).map(({ match }) => match);
}

const MOST_WORDS = 400;

/** Words the offline engine should listen for, most useful first. Titles matter most. */
export function collectTopicWords(slides: SlideText[]): string[] {
  const words = new Set<string>();
  for (const text of [...slides.map(({ title }) => title), ...slides.map(({ text }) => text)]) {
    for (const word of topicWordsOf(text)) {
      // The engine knows words, not digits, and short scraps cause mistakes.
      if (word.length < 3 || /\d/.test(word)) continue;
      words.add(word);
      words.add(stem(word));
    }
  }
  return [...words].slice(0, MOST_WORDS);
}
