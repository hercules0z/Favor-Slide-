import { useSyncExternalStore } from 'react';
import { DEFAULT_WAKE_PHRASE } from './core/commandReader';
import type { Learned } from './core/voiceTraining';

export type Sensitivity = 'careful' | 'normal' | 'easy';

export interface Settings {
  wakePhrase: string;
  sensitivity: Sensitivity;
  /** "laptop" listens without internet. "online" uses the browser's own service. */
  listening: 'laptop' | 'online';
  /** Accent for online listening. */
  accent: string;
  /** Planned length of a talk. 0 means no limit. */
  talkMinutes: number;
  /** The presenter has finished, or chosen to pass, the voice check. */
  voiceChecked: boolean;
  /** What Favor learned in the voice training. It belongs to one wake phrase. */
  training: { wakePhrase: string; learned: Learned[] } | null;
}

const DEFAULTS: Settings = {
  wakePhrase: DEFAULT_WAKE_PHRASE,
  sensitivity: 'normal',
  listening: 'laptop',
  accent: 'en-US',
  talkMinutes: 45,
  voiceChecked: false,
  training: null,
};

const NOTHING: Learned[] = [];

/** Always the same array for the same settings, so that listening is not restarted. */
export const learnedFor = ({ training, wakePhrase }: Settings): Learned[] =>
  training?.wakePhrase === wakePhrase ? training.learned : NOTHING;

const KEY = 'favor-slides-settings';
const watchers = new Set<() => void>();

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

let current = load();

export function changeSettings(change: Partial<Settings>): void {
  current = { ...current, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage is full or turned off. The change still counts until the page closes.
  }
  watchers.forEach((watcher) => watcher());
}

export const useSettings = (): Settings =>
  useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => current,
  );
