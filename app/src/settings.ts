import { useSyncExternalStore } from 'react';
import type { Learned } from './core/voiceTraining';
import { isLanguage, LANGUAGES, setLanguage, voice, type Language } from './languages';

export type Sensitivity = 'careful' | 'normal' | 'easy';

export interface Settings {
  /** For the menus and for the voice commands. */
  language: Language;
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
  /** What Favor learned in the voice training. It belongs to one language and wake phrase. */
  training: { language?: Language; wakePhrase: string; learned: Learned[] } | null;
  /** The presenter chose "Not now" for this version, until this time. */
  updateLater: { version: string; until: number } | null;
}

const DEFAULTS: Settings = {
  language: 'en',
  wakePhrase: voice().wakePhrase,
  sensitivity: 'normal',
  listening: 'laptop',
  accent: 'en-US',
  talkMinutes: 45,
  voiceChecked: false,
  training: null,
  updateLater: null,
};

const NOTHING: Learned[] = [];

/** Always the same array for the same settings, so that listening is not restarted. */
export const learnedFor = ({ training, language, wakePhrase }: Settings): Learned[] =>
  training?.wakePhrase === wakePhrase && (training.language ?? 'en') === language
    ? training.learned
    : NOTHING;

const KEY = 'favor-slides-settings';
const watchers = new Set<() => void>();

function load(): Settings {
  try {
    const saved: Settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    return isLanguage(saved.language) ? saved : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let current = load();
setLanguage(current.language);

export function changeSettings(change: Partial<Settings>): void {
  current = { ...current, ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage is full or turned off. The change still counts until the page closes.
  }
  watchers.forEach((watcher) => watcher());
}

/** Another language also has its own wake phrase and accents. */
export function changeLanguage(language: Language): void {
  setLanguage(language);
  const { accents } = LANGUAGES.find(({ id }) => id === language)!;
  changeSettings({ language, wakePhrase: voice().wakePhrase, accent: Object.keys(accents)[0] });
}

export const useSettings = (): Settings =>
  useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => current,
  );
