import { wakeWords } from '../core/commandReader';
import { COMMANDS, NORMAL_SPEECH, OTHER_WORDINGS, SEARCH_WORDINGS } from '../core/phrases';
import { spoken, type Learned } from '../core/voiceTraining';

const NUMBERS = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
  'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred',
];

/** What the engine returns for a sound that is none of the phrases. */
export const UNKNOWN = '[unk]';

/**
 * The phrases the offline engine listens for. Topic words come from the slides,
 * learned words from the presenter's voice training.
 */
export function buildGrammar(
  wakePhrase: string,
  topicWords: string[] = [],
  learned: Learned[] = [],
): string[] {
  const heardAs = (part: Learned['part']) =>
    learned.filter((item) => item.part === part).map(({ heard }) => heard);
  const wakes = [wakeWords(wakePhrase).join(' '), ...heardAs('wake')];
  const searches = topicWords.length > 0 ? SEARCH_WORDINGS : [];
  const commands = [
    ...COMMANDS.map(({ say }) => say),
    ...OTHER_WORDINGS,
    ...searches,
    ...heardAs('command'),
    // The model knows number words, not digits.
  ].map((say) => spoken(say).join(' '));
  return [
    ...new Set([
      ...wakes,
      ...wakes.flatMap((wake) => commands.map((command) => `${wake} ${command}`)),
      ...heardAs('both'),
      ...commands,
      ...NUMBERS,
      ...topicWords,
      ...NORMAL_SPEECH,
      UNKNOWN,
    ]),
  ];
}
