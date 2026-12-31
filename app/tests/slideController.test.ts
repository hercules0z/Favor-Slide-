import { expect, it, vi } from 'vitest';
import { SlideController } from '../src/core/slideController';

it('moves forward, back and to a number', () => {
  const slides = new SlideController(6);
  expect(slides.run({ type: 'next' })).toEqual({ changed: true, message: 'Moved to slide 2' });
  slides.run({ type: 'goto', slide: 5 });
  slides.run({ type: 'back' });
  expect(slides.getShowing().slide).toBe(4);
});

it('stays put at the ends and for missing slides', () => {
  const slides = new SlideController(2);
  const watcher = vi.fn();
  slides.subscribe(watcher);
  expect(slides.run({ type: 'back' }).message).toBe('This is the first slide');
  expect(slides.run({ type: 'goto', slide: 40 }).message).toBe('There is no slide 40');
  expect(slides.run({ type: 'goto', slide: 0 }).message).toBe('There is no slide 0');
  expect(watcher).not.toHaveBeenCalled();
  slides.run({ type: 'next' });
  expect(slides.run({ type: 'next' }).message).toBe('This is the last slide');
  expect(watcher).toHaveBeenCalledTimes(1);
});

it('goes black and comes back to the same slide', () => {
  const slides = new SlideController(6);
  slides.run({ type: 'goto', slide: 3 });
  slides.run({ type: 'black' });
  expect(slides.getShowing()).toMatchObject({ slide: 3, black: true });
  expect(slides.run({ type: 'resume' }).message).toBe('Back on slide 3');
  expect(slides.run({ type: 'resume' }).changed).toBe(false);
});

it('shows a slide again when moving while black', () => {
  const slides = new SlideController(6);
  slides.run({ type: 'black' });
  expect(slides.run({ type: 'first' }).changed).toBe(true);
  expect(slides.getShowing()).toMatchObject({ slide: 1, black: false });
  slides.run({ type: 'last' });
  expect(slides.getShowing().slide).toBe(6);
});

it('keeps the countdown while slides move', () => {
  vi.useFakeTimers({ now: 1000 });
  const slides = new SlideController(6);
  expect(slides.run({ type: 'stop-timer' }).changed).toBe(false);
  slides.run({ type: 'timer', minutes: 5 });
  slides.run({ type: 'next' });
  expect(slides.getShowing()).toEqual({ slide: 2, black: false, countdownEnds: 301_000 });
  slides.run({ type: 'stop-timer' });
  expect(slides.getShowing().countdownEnds).toBeNull();
  vi.useRealTimers();
});
