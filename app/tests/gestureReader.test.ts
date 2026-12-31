import { expect, test } from 'vitest';
import { GestureReader, type Hand } from '../src/core/gestureReader';
// @ts-ignore The build scripts are plain JavaScript.
import { withoutReports } from '../scripts/copy-gesture-assets.mjs';

const hand = (sign: string, change: Partial<Hand> = {}): Hand => ({ sign, score: 0.8, x: 0.5, y: 0.4, size: 0.15, ...change });

/** Plays [sign, milliseconds] steps at ten looks a second. "-" is no hand. */
function play(steps: [string | ((i: number) => Hand | null), number][]): string[] {
  const events: string[] = [];
  const reader = new GestureReader({
    onReady: () => events.push('ready'),
    onSign: (sign) => events.push(sign),
    onExpired: () => events.push('expired'),
  });
  let time = 0;
  for (const [what, length] of steps) {
    for (let i = 0; i < length / 100; i++) {
      reader.see(typeof what === 'function' ? what(i) : what === '-' ? null : hand(what), (time += 100));
    }
  }
  return events;
}

test.each([['Thumb_Up', 'next'], ['Thumb_Down', 'back'], ['Closed_Fist', 'black']])(
  'an open hand and then %s gives "%s", once', (sign, command) => {
    expect(play([['Open_Palm', 1300], [sign, 3000]])).toEqual(['ready', command]);
  },
);

test('a sign without an open hand does nothing', () => {
  expect(play([['Thumb_Up', 5000], ['-', 500], ['Closed_Fist', 5000]])).toEqual([]);
});

test('a short wave, or a hand that moves, does not get attention', () => {
  expect(play([['Open_Palm', 700], ['-', 500], ['Thumb_Up', 1000]])).toEqual([]);
  expect(play([[(i) => hand('Open_Palm', { x: 0.5 + 0.2 * Math.sin(i) }), 6000], ['Thumb_Up', 1000]])).toEqual([]);
});

test('a hand that closes to a fist on its way to a thumb is not a fist', () => {
  expect(play([['Open_Palm', 1300], ['Closed_Fist', 500], ['Thumb_Up', 600]])).toEqual(['ready', 'next']);
});

test('without a sign the attention ends', () => {
  expect(play([['Open_Palm', 1300], ['-', 5000], ['Thumb_Up', 1000]])).toEqual(['ready', 'expired']);
});

test('missed and unsure pictures do not break a sign', () => {
  const flicker = (sign: string) => (i: number) => (i % 3 === 1 ? null : i % 3 === 2 && i > 3 ? hand('None') : hand(sign));
  expect(play([[flicker('Open_Palm'), 1800], [flicker('Thumb_Up'), 1200]])).toEqual(['ready', 'next']);
  expect(play([[() => hand('Open_Palm', { score: 0.3 }), 3000]])).toEqual([]);
});

test('a slow laptop, with a look every 0.9 seconds, still understands a sign', () => {
  const events: string[] = [];
  const reader = new GestureReader({
    onReady: () => events.push('ready'), onSign: (sign) => events.push(sign), onExpired: () => events.push('expired'),
  });
  ['Open_Palm', 'Open_Palm', 'Open_Palm', 'Thumb_Up', 'Thumb_Up'].forEach((sign, i) => reader.see(hand(sign), i * 900));
  expect(events).toEqual(['ready', 'next']);
});

test('our copy of MediaPipe refuses a version whose reports it does not know', () => {
  expect(() => withoutReports('something new')).toThrow('MediaPipe has changed');
});
