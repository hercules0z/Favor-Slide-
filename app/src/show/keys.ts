import type { ShowCommand } from '../core/commandReader';

// Clickers also send PageUp and PageDown, so they work too.
const KEYS: Record<string, ShowCommand> = {
  ArrowRight: { type: 'next' },
  PageDown: { type: 'next' },
  ' ': { type: 'next' },
  ArrowLeft: { type: 'back' },
  PageUp: { type: 'back' },
  Home: { type: 'first' },
  End: { type: 'last' },
};

/** B or a full stop turns the screen black and back, as in PowerPoint. Clickers use them too. */
const BLACK_KEYS = ['b', 'B', '.'];

export function commandForKey(key: string, isBlack = false): ShowCommand | undefined {
  if (BLACK_KEYS.includes(key)) return { type: isBlack ? 'resume' : 'black' };
  return Object.hasOwn(KEYS, key) ? KEYS[key] : undefined;
}

/** True when the key belongs to something else, such as a focused button. */
export function isKeyTaken(event: KeyboardEvent): boolean {
  if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return true;
  const target = event.target as HTMLElement;
  if (target.closest?.('select, input, textarea')) return true;
  return event.key === ' ' && Boolean(target.closest?.('button, a'));
}
