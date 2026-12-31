import { describe, expect, it } from 'vitest';
import { readSpeech } from '../src/core/commandReader';
import { buildGrammar } from '../src/speech/grammar';

const commandIn = (text: string) => readSpeech(text)[0]?.command ?? null;
const next = { type: 'next' };
const back = { type: 'back' };
const first = { type: 'first' };
const last = { type: 'last' };
const black = { type: 'black' };
const resume = { type: 'resume' };
const goto = (slide: number) => ({ type: 'goto', slide });

describe('commands from the specification', () => {
  it.each([
    ['Hey Favor, next slide', next],
    ['Hey Favor, next', next],
    ['Hey Favor, go forward', next],
    ['Hey Favor, go back', back],
    ['Hey Favor, previous slide', back],
    ['Hey Favor, back', back],
    ['Hey Favor, go to slide 5', goto(5)],
    ['Hey Favor, slide 5', goto(5)],
    ['Hey Favor, open slide 5', goto(5)],
    ['Hey Favor, black screen', black],
    ['Hey Favor, hide the screen', black],
    ['Hey Favor, resume', resume],
    ['Hey Favor, show the slide', resume],
    ['Hey Favor, first slide', first],
    ['Hey Favor, go to the start', first],
    ['Hey Favor, last slide', last],
    ['Hey Favor, go to the end', last],
    ['Hey Favor, start a 5-minute timer', { type: 'timer', minutes: 5 }],
    ['Hey Favor, 5-minute timer', { type: 'timer', minutes: 5 }],
    ['Hey Favor, start a twenty five minute timer', { type: 'timer', minutes: 25 }],
    ['Hey Favor, stop the timer', { type: 'stop-timer' }],
    ['Hey Favor, show the slide about firewalls', { type: 'find', topic: 'firewalls' }],
    ['Hey Favor, find firewalls', { type: 'find', topic: 'firewalls' }],
    ['Hey Favor, find fake login pages [unk] the', { type: 'find', topic: 'fake login pages' }],
  ])('%s', (text, command) => expect(commandIn(text)).toEqual(command));
});

describe('how speech engines write things', () => {
  it.each([
    ['hey favour next slide', next],
    ['Hey, flavor. Next slide.', next],
    ['hey favor next slide please', next],
    ['so that is all hey favor next slide', next],
    ['hey favor next slide now here we see a firewall', next],
    ['hey favor go to the next slide', next],
    ['hey favor go to slide five', goto(5)],
    ['hey favor go to slide twenty-one', goto(21)],
    ['hey favor go to slide forty', goto(40)],
    ['hey favor go to slide one hundred and five', goto(105)],
    ['hey favor go to slide to', goto(2)],
    ['hey favor slide for', goto(4)],
    ['hey favor go back to slide 3', goto(3)],
    ['hey favor go to slide 5 thank you', goto(5)],
  ])('%s', (text, command) => expect(commandIn(text)).toEqual(command));
});

describe('speech that must not move a slide', () => {
  it.each([
    'on the next slide we will see',
    'next slide',
    'go to slide 5',
    'favor next slide',
    'do me a favor next slide',
    'the Lord gave them favor and they went back',
    'hey favor',
    'hey favor next week we have a test',
    'hey favor back in those days',
    'hey favor slide to the left',
    'hey favor go to slide',
    'hey favor go back to',
    'hey favor go back 2 slides',
    'hey favor on the next slide we will see',
    'black screen',
    'the first slide showed the start',
    'find firewalls',
    'hey favor find',
    'hey favor find [unk]',
    'hey favor show the slide about',
    'hey favor start a timer',
    'hey favor start a 500 minute timer',
    'show the slide about firewalls',
    'hey favor next [unk]',
  ])('%s', (text) => expect(commandIn(text)).toBeNull());
});

it('finds each "Hey Favor" in long speech', () => {
  const found = readSpeech('hey favor next slide and hey favor go back');
  expect(found.map((segment) => segment.command)).toEqual([next, back]);
});

it('accepts another wake phrase, and then only that one', () => {
  expect(readSpeech('ok slides next slide', 'OK Slides')[0].command).toEqual(next);
  expect(readSpeech('hey favor next slide', 'OK Slides')).toEqual([]);
  expect(readSpeech('hey favor next slide', 'Hey Favour')[0].command).toEqual(next);
});

it('is only as sure as the least sure word of the command', () => {
  const [found] = readSpeech('so hey favor go back', 'Hey Favor', [0.1, 0.9, 0.8, 0.6, 1]);
  expect(found.confidence).toBe(0.6);
});

it('teaches the offline engine every wording, all of which are commands', () => {
  const wordings = buildGrammar('Hey Favor').filter((phrase) => phrase.startsWith('hey favor '));
  const unread = wordings.filter((phrase) => !commandIn(phrase));
  // These need a number or a topic around them.
  expect(unread.every((phrase) => /(slide( number|about)?|slide about|start a|minute timer|find)$/.test(phrase))).toBe(true);
  expect(wordings.length).toBeGreaterThan(20);
});
