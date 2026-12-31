/** One piece of speech. Guesses for the same id replace each other until final. */
export interface Heard {
  id: string;
  /** What was said, best guess first. */
  alternatives: string[];
  isFinal: boolean;
  /** How sure the engine is of each word of the best guess, from 0 to 1. */
  confidences?: number[];
}

export type SpeechStatus =
  | { state: 'off' }
  | { state: 'starting' }
  | { state: 'listening' }
  /** Lost for now, and trying again by itself. */
  | { state: 'reconnecting' }
  /** Stopped until the presenter does something. */
  | { state: 'blocked'; message: string };

export interface SpeechEvents {
  onHeard(heard: Heard): void;
  onStatus(status: SpeechStatus): void;
  /** How loud the microphone is now, from 0 to 1. Not every engine can tell. */
  onLevel?(level: number): void;
  /** The microphone's sound, for the voice training. It is valid only during the call. */
  onSound?(piece: Float32Array): void;
}

/**
 * Any speech engine the app can use. VoskEngine listens on the laptop, without
 * internet. WebSpeechEngine uses the browser's own online service.
 */
export interface SpeechEngine {
  start(): void;
  stop(): void;
}
