import { expect, it } from 'vitest';
import { collectTopicWords, findSlides } from '../src/core/topicSearch';

const slide = (title: string, more = '') => ({ title, text: `${title} ${more}` });
const SLIDES = [
  slide('Network security basics', 'CSE 102'),
  slide('Threats on a campus network', 'Fake login pages. Shared passwords'),
  slide('Firewalls', 'Check traffic going in and out'),
  slide('Passwords that hold up', 'One password for each account. A firewall is not enough'),
  slide('School policies'),
];
const found = (topic: string) => findSlides(topic, SLIDES).map((match) => match.slide);

it('finds one slide by its words, whether one or many', () => {
  expect(found('traffic')).toEqual([3]);
  expect(found('fake login page')).toEqual([2]);
  expect(found('school policy')).toEqual([5]);
});

it('prefers the slide with the topic as its title', () => {
  expect(found('firewalls')).toEqual([3]);
  expect(found('the firewall')).toEqual([3]);
});

it('offers every slide when it cannot choose', () => {
  expect(found('network')).toEqual([1, 2]);
});

it('finds nothing for unknown or empty topics', () => {
  expect(found('volcanoes')).toEqual([]);
  expect(found('the of and')).toEqual([]);
  expect(findSlides('firewalls', [])).toEqual([]);
});

it('collects words to listen for, without small words and digits', () => {
  const words = collectTopicWords(SLIDES);
  expect(words).toEqual(expect.arrayContaining(['firewalls', 'firewall', 'traffic']));
  expect(words).not.toEqual(expect.arrayContaining(['the']));
  expect(words).not.toContain('102');
});
