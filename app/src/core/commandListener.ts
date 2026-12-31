import type { Heard } from '../speech/SpeechEngine';
import type { Learned } from './voiceTraining';
import {
  DEFAULT_WAKE_PHRASE, readSpeech, type Command, type Segment,
} from './commandReader';

export interface ListenerEvents {
  /** A command was heard. Fires once for each time it is spoken. */
  onCommand(command: Command, heard: string, confidence: number): void;
  /** A command was heard, but the engine was not sure enough to act on it. */
  onUnsure(heard: string): void;
  /** "Hey Favor" was heard and we are waiting for a command. */
  onWake(): void;
  /** Nothing followed "Hey Favor" in time. */
  onWakeExpired(): void;
  /** "Hey Favor" was followed by words that are not a command. */
  onUnknown(heard: string): void;
  /** Normal speech, without "Hey Favor". */
  onIgnored(heard: string): void;
}

export interface ListenerOptions {
  wakePhrase: string;
  /** Finished speech below this confidence is not acted on. */
  minConfidence: number;
  /** Act on steady guesses, before the engine is sure. Faster, a little less careful. */
  useGuesses: boolean;
  /** What the engine writes for this presenter's voice. */
  learned: Learned[];
}

/** How long "Hey Favor" waits for a command. */
export const WAKE_WINDOW_MS = 3000;
/**
 * Speech engines revise their guess while someone is still speaking. We act on
 * a guess only once it has stayed the same this long. Numbers wait longer,
 * because "slide 2" may be about to become "slide 20". So do single words, because
 * "next" may be about to become "next week", and other phrases that can grow.
 */
export const SETTLE_MS = 500;
export const SETTLE_UNSURE_MS = 900;
/** How long a command already acted on is remembered if the engine re-splits speech. */
const CARRY_MS = 1500;

/** Could more words turn this into another command? "Go back" may become "go back to slide 3". */
function canGrow(command: Command, rest: string[]): boolean {
  const phrase = rest.join(' ');
  return (
    rest.length === 1 ||
    command.type === 'goto' ||
    command.type === 'find' ||
    phrase === 'go back' ||
    phrase === 'show the slide'
  );
}

interface Utterance {
  id: string;
  /** Starts within the wait after an earlier "Hey Favor". */
  continued: boolean;
  /** How many "Hey Favor"s in this utterance are already dealt with. */
  handled: number;
  settling: { key: string; due: number; act: () => void; timer: ReturnType<typeof setTimeout> } | null;
}

/** Applies the timing rules to a stream of heard speech. */
export class CommandListener {
  private current: Utterance | null = null;
  private wakeTimer: ReturnType<typeof setTimeout> | null = null;
  private carry = { count: 0, until: 0 };

  private readonly options: ListenerOptions;

  constructor(
    private readonly events: ListenerEvents,
    options: Partial<ListenerOptions> = {},
  ) {
    this.options = {
      wakePhrase: DEFAULT_WAKE_PHRASE,
      minConfidence: 0,
      useGuesses: true,
      learned: [],
      ...options,
    };
  }

  hear({ id, alternatives, isFinal, confidences = [] }: Heard): void {
    if (!alternatives[0]?.trim()) return;

    let utterance = this.current;
    if (utterance?.id !== id) {
      const carried = Date.now() < this.carry.until ? this.carry.count : 0;
      this.carry = { count: 0, until: 0 };
      utterance = { id, continued: this.wakeTimer !== null, handled: carried, settling: null };
      this.current = utterance;
      this.clearWake();
    }

    const { text, segments } = this.pickReading(utterance, alternatives, confidences);
    if (isFinal) this.hearFinal(utterance, text, segments);
    else this.hearGuess(utterance, text, segments);
  }

  /** Forget everything in progress, for example when the microphone is muted. */
  reset(): void {
    if (this.current) this.stopSettling(this.current);
    this.current = null;
    this.carry = { count: 0, until: 0 };
    this.clearWake();
  }

  /** Prefers the engine's best guess, unless only a later guess has a command. */
  private pickReading(utterance: Utterance, alternatives: string[], confidences: number[]) {
    const { wakePhrase, learned } = this.options;
    const before = utterance.continued ? `${wakePhrase} ` : '';
    const sureBefore = before ? before.trim().split(/\s+/).map(() => 1) : [];
    const readings = alternatives.map((text) => ({
      text: text.trim(),
      segments: readSpeech(before + text, wakePhrase, [...sureBefore, ...confidences], learned),
    }));
    return (
      readings.find(({ segments }) =>
        segments.some((segment, i) => i >= utterance.handled && segment.command),
      ) ?? readings[0]
    );
  }

  private hearGuess(utterance: Utterance, text: string, segments: Segment[]): void {
    segments.forEach(({ rest, command }, i) => {
      if (i < utterance.handled) return;
      const isLast = i === segments.length - 1;

      if (!isLast) {
        // Leave it for the finished speech when guesses are not trusted.
        if (!this.options.useGuesses) return;
        // Another "Hey Favor" came after it, so this one is complete.
        utterance.handled = i + 1;
        if (command && this.options.useGuesses) this.fire(utterance, command, text);
        return;
      }

      if (rest.length === 0) {
        this.stopSettling(utterance);
        if (!this.wakeTimer) {
          this.events.onWake();
          this.startWake(() => {
            utterance.handled = i + 1;
          });
        }
        return;
      }

      this.clearWake();
      if (!command || !this.options.useGuesses) {
        this.stopSettling(utterance);
        return;
      }
      const isUnsure = canGrow(command, rest);
      const key = `${i}:${isUnsure}:${JSON.stringify(command)}`;
      if (utterance.settling?.key === key) {
        // Browsers slow timers down in covered windows, but guesses keep coming.
        if (Date.now() >= utterance.settling.due) utterance.settling.act();
        return;
      }
      this.stopSettling(utterance);
      const wait = isUnsure ? SETTLE_UNSURE_MS : SETTLE_MS;
      const act = () => {
        utterance.handled = i + 1;
        this.fire(utterance, command, text);
      };
      utterance.settling = { key, act, due: Date.now() + wait, timer: setTimeout(act, wait) };
    });
    // The engine changed its mind and there is no "Hey Favor" any more.
    if (segments.length <= utterance.handled) {
      this.stopSettling(utterance);
      this.clearWake();
    }
  }

  private hearFinal(utterance: Utterance, text: string, segments: Segment[]): void {
    this.stopSettling(utterance);
    this.current = null;

    if (segments.length === 0 && utterance.handled === 0) this.events.onIgnored(text);

    segments.forEach(({ rest, command, confidence }, i) => {
      if (i < utterance.handled) return;
      if (command) {
        this.clearWake();
        if (confidence >= this.options.minConfidence) {
          this.events.onCommand(command, text, confidence);
        } else {
          this.events.onUnsure(text);
        }
      } else if (rest.length > 0) {
        this.clearWake();
        this.events.onUnknown(text);
      } else if (i === segments.length - 1 && !this.wakeTimer) {
        // The command may come in the next utterance, after a short pause.
        this.events.onWake();
        this.startWake();
      }
    });

    // One guess can be finalised as two utterances. Do not act twice.
    const extra = utterance.handled - segments.length;
    if (extra > 0) this.carry = { count: extra, until: Date.now() + CARRY_MS };
  }

  private fire(utterance: Utterance, command: Command, text: string): void {
    this.stopSettling(utterance);
    this.events.onCommand(command, text, 1);
  }

  private stopSettling(utterance: Utterance): void {
    if (utterance.settling) clearTimeout(utterance.settling.timer);
    utterance.settling = null;
  }

  private startWake(onExpire?: () => void): void {
    this.wakeTimer = setTimeout(() => {
      this.wakeTimer = null;
      onExpire?.();
      this.events.onWakeExpired();
    }, WAKE_WINDOW_MS);
  }

  private clearWake(): void {
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    this.wakeTimer = null;
  }
}
