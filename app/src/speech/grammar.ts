import { wakeWords } from '../core/commandReader';
import { voice } from '../languages';
import { spoken, type Learned } from '../core/voiceTraining';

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
  const { say, otherWordings, searchWordings, normalSpeech, numberWords } = voice();
  const searches = topicWords.length > 0 ? searchWordings : [];
  const commands = [
    ...say,
    ...otherWordings,
    ...searches,
    ...heardAs('command'),
    // The model knows number words, not digits.
  ].map((wording) => spoken(wording).join(' '));
  return [
    ...new Set([
      ...wakes,
      ...wakes.flatMap((wake) => commands.map((command) => `${wake} ${command}`)),
      ...heardAs('both'),
      ...commands,
      ...numberWords,
      ...topicWords,
      ...normalSpeech,
      UNKNOWN,
    ]),
  ];
}
