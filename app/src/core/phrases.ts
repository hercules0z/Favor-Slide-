import type { Command } from './commandReader';

/** The main wording of each command, in the order the voice check asks for them. */
export const COMMANDS: { say: string; command: Command }[] = [
  { say: 'next slide', command: { type: 'next' } },
  { say: 'go back', command: { type: 'back' } },
  { say: 'black screen', command: { type: 'black' } },
  { say: 'resume', command: { type: 'resume' } },
  { say: 'go to slide 5', command: { type: 'goto', slide: 5 } },
  { say: 'last slide', command: { type: 'last' } },
  { say: 'first slide', command: { type: 'first' } },
  { say: 'start a 5-minute timer', command: { type: 'timer', minutes: 5 } },
  { say: 'stop the timer', command: { type: 'stop-timer' } },
];

/** Searching needs words from the slides, so the voice check cannot ask for it. */
export const SEARCH_EXAMPLE = 'show the slide about…';
export const SEARCH_WORDINGS = ['show the slide about', 'show me the slide about', 'find'];

/** Every other wording the command reader accepts. The offline engine listens for these. */
export const OTHER_WORDINGS = [
  'next', 'go forward', 'go to the next slide', 'back', 'previous', 'previous slide',
  'go back to slide', 'go to slide', 'slide', 'slide number', 'open slide',
  'hide the screen', 'show the slide', 'go to the start', 'go to the end',
  'go to the first slide', 'go to the last slide', 'start a', 'minute timer', 'stop timer',
];

// Normal speech must have somewhere to go, or the engine squeezes it into a command.
// Several of these are near misses of "Hey Favor" on purpose.
export const NORMAL_SPEECH = [
  'on the next slide we will', 'the last slide', 'the lord', 'a favor', 'found favor',
  'favorite', 'hey pastor', 'hey everybody', 'hey father', 'hey', 'and', 'the', 'we', 'you',
  'is', 'of', 'to', 'in', 'it', 'that', 'a', 'for', 'was', 'god', 'he', 'they', 'this', 'will',
  'so', 'not', 'have', 'are', 'say', 'somebody',
];

export const quotePhrase = (wakePhrase: string, say: string) => `“${wakePhrase}, ${say}”`;
