import { expect, test } from 'vitest';
import { readSpeech } from '../src/core/commandReader';
import { learnFrom, tidy, type Learned } from '../src/core/voiceTraining';
import { buildGrammar } from '../src/speech/grammar';

const WAKE = 'Hey Favor';
const learn = (text: string, say: string) => learnFrom(text, say, WAKE);
const commandIn = (text: string, learned: Learned[]) =>
  readSpeech(text, WAKE, [], learned)[0]?.command ?? null;

test('learns how the wake phrase sounds, for every command', () => {
  const lesson = learn('a fiver go back', 'go back')!;
  expect(lesson).toEqual({ part: 'wake', heard: 'a fiver', means: '' });
  expect(commandIn('a fiver go to slide twelve', [lesson])).toEqual({ type: 'goto', slide: 12 });
  // Without a command after it, it is normal speech.
  expect(readSpeech('it costs a fiver at the shop', WAKE, [], [lesson])).toEqual([]);
});

test('learns how a command sounds, only after the wake phrase', () => {
  const lesson = learn('hey favor next light', 'next slide')!;
  expect(lesson).toEqual({ part: 'command', heard: 'next light', means: 'next slide' });
  expect(commandIn('hey favor next light', [lesson])).toEqual({ type: 'next' });
  expect(commandIn('the next light is red', [lesson])).toBeNull();
});

test('one number teaches all numbers', () => {
  const lesson = learn('hey favor go to sly five', 'go to slide 5')!;
  expect(commandIn('hey favor go to sly nine', [lesson])).toEqual({ type: 'goto', slide: 9 });
});

test('learns a whole phrase when no part of it was clear', () => {
  const lesson = learn('hey papa next life', 'next slide')!;
  expect(lesson.part).toBe('both');
  expect(commandIn('so hey papa next life', [lesson])).toEqual({ type: 'next' });
  expect(commandIn('hey papa how are you', [lesson])).toBeNull();
});

test('does not learn words that people use in normal speech', () => {
  expect(learn('on the next slide', 'next slide')).toBeNull();
  expect(learn('a favor next slide', 'next slide')).toBeNull();
  expect(learn('hey pastor next slide', 'next slide')).toBeNull();
  expect(learn('hey favor go to', 'go to slide 5')).toBeNull();
});

test('does not learn from other talk or from another command', () => {
  expect(learn('what time are we eating tonight my friend', 'next slide')).toBeNull();
  expect(learn('hey favor last slide', 'first slide')).toBeNull();
});

test('drops words that would mean two commands', () => {
  const both = (means: string): Learned => ({ part: 'both', heard: 'hey papa lass lie', means });
  expect(tidy([both('last slide'), both('last slide')])).toHaveLength(1);
  expect(tidy([both('last slide'), both('first slide')])).toEqual([]);
});

test('the engine listens for the learned words', () => {
  const grammar = buildGrammar(WAKE, [], [
    { part: 'wake', heard: 'a fiver', means: '' },
    { part: 'command', heard: 'next light', means: 'next slide' },
    { part: 'both', heard: 'hey papa black skin', means: 'black screen' },
  ]);
  for (const phrase of ['a fiver next light', 'hey favor next light', 'a fiver go back', 'hey papa black skin']) {
    expect(grammar).toContain(phrase);
  }
});
