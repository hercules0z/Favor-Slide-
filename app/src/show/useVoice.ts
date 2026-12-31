import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CommandListener, type ListenerEvents, type ListenerOptions,
} from '../core/commandListener';
import { learnedFor, type Sensitivity, type Settings } from '../settings';
import type { SpeechEngine, SpeechStatus } from '../speech/SpeechEngine';
import { buildGrammar } from '../speech/grammar';
import { VoskEngine } from '../speech/VoskEngine';
import { WebSpeechEngine } from '../speech/WebSpeechEngine';

type Rules = Omit<ListenerOptions, 'wakePhrase' | 'learned'>;

const RULES: Record<Sensitivity, Rules> = {
  careful: { minConfidence: 0.9, useGuesses: false },
  normal: { minConfidence: 0.5, useGuesses: true },
  easy: { minConfidence: 0, useGuesses: true },
};

/** The voice check hears everything, so that it can measure how sure the engine is. */
export const MEASURE: Rules = { minConfidence: 0, useGuesses: false };

interface VoiceOptions {
  rules?: Rules;
  /** Words from the slides, so that topics can be heard. Keep the same array between draws. */
  topicWords?: string[];
  /** Sound from a phone, used in place of the laptop's microphone. */
  phoneSound?: MediaStream | null;
}

/** Connects microphone, speech engine and command reader to a screen. */
export function useVoice(
  events: ListenerEvents,
  settings: Settings,
  { rules, topicWords, phoneSound = null }: VoiceOptions = {},
) {
  const { wakePhrase, sensitivity, listening, accent } = settings;
  const learned = learnedFor(settings);
  const [status, setStatus] = useState<SpeechStatus>({ state: 'off' });
  const [level, setLevel] = useState(0);
  const running = useRef<{ engine: SpeechEngine; listener: CommandListener } | null>(null);
  const latest = useRef(events);
  useEffect(() => {
    latest.current = events;
  });

  const stop = useCallback(() => {
    running.current?.listener.reset();
    running.current?.engine.stop();
    running.current = null;
  }, []);

  const start = useCallback(() => {
    stop();
    const listener = new CommandListener(
      {
        onCommand: (...args) => latest.current.onCommand(...args),
        onUnsure: (heard) => latest.current.onUnsure(heard),
        onWake: () => latest.current.onWake(),
        onWakeExpired: () => latest.current.onWakeExpired(),
        onUnknown: (heard) => latest.current.onUnknown(heard),
        onIgnored: (heard) => latest.current.onIgnored(heard),
      },
      { wakePhrase, learned, ...(rules ?? RULES[sensitivity]) },
    );
    const speechEvents = {
      onHeard: listener.hear.bind(listener),
      onStatus: setStatus,
      onLevel: setLevel,
    };
    const engine =
      // The online service can only hear the laptop's own microphone.
      listening === 'laptop' || phoneSound
        ? new VoskEngine(buildGrammar(wakePhrase, topicWords, learned), speechEvents, phoneSound)
        : new WebSpeechEngine(accent, speechEvents);
    running.current = { engine, listener };
    engine.start();
  }, [accent, learned, listening, phoneSound, rules, sensitivity, stop, topicWords, wakePhrase]);

  // Never leave the microphone on after the screen closes or a setting changes.
  useEffect(() => stop, [stop, start]);

  return { status, level, start, stop };
}
