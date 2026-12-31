import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  CommandListener, type ListenerOptions, SETTLE_MS, SETTLE_UNSURE_MS, WAKE_WINDOW_MS,
} from '../src/core/commandListener';

const setup = (options?: Partial<ListenerOptions>) => {
  const log: string[] = [];
  const listener = new CommandListener({
    onCommand: (c) => log.push(c.type === 'goto' ? `goto ${c.slide}` : c.type),
    onWake: () => log.push('wake'),
    onWakeExpired: () => log.push('expired'),
    onUnknown: () => log.push('unknown'),
    onIgnored: () => log.push('ignored'),
    onUnsure: () => log.push('unsure'),
  }, options);
  const say = (isFinal: boolean) => (id: string, ...alternatives: string[]) =>
    listener.hear({ id, alternatives, isFinal });
  return { log, listener, guess: say(false), final: say(true) };
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('acts at once on final speech', () => {
  const { log, final } = setup();
  final('1', 'hey favor next slide');
  expect(log).toEqual(['next']);
});

it('acts on a steady guess, and not again when it becomes final', () => {
  const { log, guess, final } = setup();
  guess('1', 'hey favor next slide');
  expect(log).toEqual([]);
  vi.advanceTimersByTime(SETTLE_MS);
  expect(log).toEqual(['next']);
  guess('1', 'hey favor next slide now here');
  vi.advanceTimersByTime(5000);
  final('1', 'hey favor next slide now here we see');
  expect(log).toEqual(['next']);
});

it('waits for the whole number', () => {
  const { log, guess, final } = setup();
  guess('1', 'hey favor go to slide 2');
  vi.advanceTimersByTime(SETTLE_UNSURE_MS - 100);
  guess('1', 'hey favor go to slide 20');
  vi.advanceTimersByTime(SETTLE_UNSURE_MS);
  final('1', 'hey favor go to slide 20');
  expect(log).toEqual(['goto 20']);
});

it('drops a guess that stops being a command', () => {
  const { log, guess, final } = setup();
  guess('1', 'hey favor next');
  guess('1', 'hey favor next week we');
  vi.advanceTimersByTime(5000);
  final('1', 'hey favor next week we rest');
  expect(log).toEqual(['unknown']);
});

it('accepts a command after a short pause', () => {
  const { log, final } = setup();
  final('1', 'hey favor');
  vi.advanceTimersByTime(2000);
  final('2', 'next slide');
  expect(log).toEqual(['wake', 'next']);
});

it('accepts "Hey Favor" said again after a pause', () => {
  const { log, final } = setup();
  final('1', 'hey favor');
  final('2', 'hey favor next slide');
  expect(log).toEqual(['wake', 'next']);
});

it('gives up 3 seconds after "Hey Favor" alone', () => {
  const { log, guess, final } = setup();
  final('1', 'hey favor');
  vi.advanceTimersByTime(WAKE_WINDOW_MS);
  final('2', 'next slide');
  expect(log).toEqual(['wake', 'expired', 'ignored']);

  guess('3', 'hey favor');
  vi.advanceTimersByTime(WAKE_WINDOW_MS);
  guess('3', 'hey favor next slide');
  vi.advanceTimersByTime(5000);
  final('3', 'hey favor next slide');
  expect(log).toEqual(['wake', 'expired', 'ignored', 'wake', 'expired']);
});

it('acts once when one guess is finalised in two parts', () => {
  const { log, guess, final } = setup();
  guess('1', 'and that is the point hey favor next slide');
  vi.advanceTimersByTime(SETTLE_MS);
  final('1', 'and that is the point');
  final('2', 'hey favor next slide');
  expect(log).toEqual(['next']);
});

it('acts twice when a command is said twice', () => {
  const { log, final } = setup();
  final('1', 'hey favor next slide hey favor next slide');
  final('2', 'hey favor next slide');
  expect(log).toEqual(['next', 'next', 'next']);
});

it('uses another guess when the best one has no command', () => {
  const { log, final } = setup();
  final('1', 'hey fervor next slide', 'hey favor next slide');
  expect(log).toEqual(['next']);
});

it('forgets everything when muted', () => {
  const { log, listener, guess } = setup();
  guess('1', 'hey favor next slide');
  listener.reset();
  vi.advanceTimersByTime(5000);
  expect(log).toEqual([]);
});

it('does not act when the engine is not sure enough', () => {
  const { log, listener } = setup({ minConfidence: 0.5 });
  const alternatives = ['hey favor resume'];
  listener.hear({ id: '1', alternatives, isFinal: true, confidences: [1, 1, 0.3] });
  listener.hear({ id: '2', alternatives, isFinal: true, confidences: [1, 1, 0.7] });
  expect(log).toEqual(['unsure', 'resume']);
});

it('waits for finished speech when guesses are not trusted', () => {
  const { log, guess, final } = setup({ useGuesses: false });
  guess('1', 'hey favor next slide');
  vi.advanceTimersByTime(5000);
  expect(log).toEqual([]);
  final('1', 'hey favor next slide');
  expect(log).toEqual(['next']);
});

it('keeps the pause rule with another wake phrase', () => {
  const { log, final } = setup({ wakePhrase: 'OK my slides' });
  final('1', 'ok my slides');
  final('2', 'go back');
  expect(log).toEqual(['wake', 'back']);
});

it('waits longer after one word, which may be the start of something else', () => {
  const { log, guess } = setup();
  guess('1', 'hey favor next');
  vi.advanceTimersByTime(SETTLE_MS + 100);
  guess('1', 'hey favor next week');
  vi.advanceTimersByTime(5000);
  expect(log).toEqual([]);
});

it('does not take the start of a search for "show the slide"', () => {
  const { log, guess, final } = setup();
  guess('1', 'hey favor show the slide');
  vi.advanceTimersByTime(SETTLE_MS + 100);
  guess('1', 'hey favor show the slide about');
  vi.advanceTimersByTime(5000);
  final('1', 'hey favor show the slide about firewalls');
  expect(log).toEqual(['find']);
});

it('acts on steady guesses even when the browser slows its timers', () => {
  const { log, guess } = setup();
  guess('1', 'hey favor next slide');
  // The clock moves on, but no timer has fired.
  vi.setSystemTime(Date.now() + SETTLE_MS);
  guess('1', 'hey favor next slide');
  expect(log).toEqual(['next']);
  vi.advanceTimersByTime(5000);
  expect(log).toEqual(['next']);
});
