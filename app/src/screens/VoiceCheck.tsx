import { useState } from 'react';
import { isGoodWakePhrase, type Command } from '../core/commandReader';
import { COMMANDS, quotePhrase } from '../core/phrases';
import { MEASURE, useVoice } from '../show/useVoice';
import { changeSettings, useSettings, type Sensitivity } from '../settings';
import { UNKNOWN } from '../speech/grammar';
import { isWebSpeechSupported } from '../speech/WebSpeechEngine';
import { MicNotice, MicProblem } from './MicPanel';
import { VoiceBars } from './VoiceBars';

type Result = 'heard' | 'skipped';

/** Tries before a command counts as hard to hear. */
const EASY_AFTER_MISSES = 2;

interface Props {
  /** The presentation waiting to start, if the check came before one. */
  deckName: string | null;
  onHome(): void;
  onPresent(): void;
}

export function VoiceCheck({ deckName, onHome, onPresent }: Props) {
  const settings = useSettings();
  const { wakePhrase, sensitivity } = settings;
  const [results, setResults] = useState<Result[]>([]);
  const [misses, setMisses] = useState(0);
  const [hint, setHint] = useState('');
  /** The hardest moment so far decides the setting at the end. */
  const [hard, setHard] = useState(false);

  const current = COMMANDS[results.length];
  const isDone = !current;

  const finishStep = (result: Result, wasHard: boolean) => {
    const next = [...results, result];
    const anyHard = hard || wasHard;
    setResults(next);
    setMisses(0);
    setHint('');
    setHard(anyHard);
    if (next.length < COMMANDS.length) return;
    voice.stop();
    changeSettings({
      voiceChecked: true,
      sensitivity: anyHard ? 'easy' : sensitivity === 'easy' ? 'normal' : sensitivity,
    });
  };

  const miss = (message: string) => {
    setMisses((count) => count + 1);
    setHint(message);
  };

  const voice = useVoice(
    {
      onCommand: (command, _heard, confidence) => {
        if (!current) return;
        if (isSame(command, current.command)) {
          finishStep('heard', misses >= EASY_AFTER_MISSES || confidence < 0.5);
        } else {
          miss(`Favor heard “${describe(command)}”. Please say it again.`);
        }
      },
      onUnsure: () => {},
      onWake: () => setHint(`Favor heard “${wakePhrase}”. Now the command.`),
      onWakeExpired: () => miss('Say the whole phrase together.'),
      onUnknown: () => miss(`Favor heard “${wakePhrase}”, but not the command. Please say it again.`),
      onIgnored: (heard) => {
        const isOnlyNoise = heard.split(' ').every((word) => word === UNKNOWN);
        if (!isOnlyNoise) miss(`Favor did not hear “${wakePhrase}”. Please say it again.`);
      },
    },
    settings,
    { rules: MEASURE },
  );

  const isOn = voice.status.state === 'listening';
  const restart = () => {
    setResults([]);
    setMisses(0);
    setHint('');
    setHard(false);
    voice.start();
  };
  const heardCount = results.filter((result) => result === 'heard').length;

  return (
    <main className="check">
      <section className="check-say">
        <div>
          <p>{isDone ? 'The voice check is finished' : 'Say this in your normal speaking voice'}</p>
          <h1>{isDone ? 'You are ready' : quotePhrase(wakePhrase, current.say)}</h1>
          <p role="status" className="check-hint">
            {hint}
          </p>
        </div>
        <div>
          <MicProblem status={voice.status} />
          {isDone ? (
            <button type="button" className="button dark" onClick={restart}>
              Check again
            </button>
          ) : isOn ? (
            <div className="check-live">
              <VoiceBars level={settings.listening === 'laptop' ? voice.level : null} />
              <button
                type="button"
                className="button dark"
                onClick={() => finishStep('skipped', true)}
              >
                Skip this one
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="button dark"
                disabled={voice.status.state === 'starting'}
                onClick={voice.start}
              >
                {voice.status.state === 'starting' ? 'Getting ready…' : 'Turn on microphone'}
              </button>
              <MicNotice settings={settings} />
            </>
          )}
        </div>
      </section>

      <section className="check-side">
        <div>
          <h2>
            {heardCount} of {COMMANDS.length} heard
          </h2>
          <p className="quiet">
            Do this once in each new room. It checks your microphone and sets how easily Favor
            reacts.
          </p>
        </div>

        <ul className="check-list">
          {COMMANDS.map(({ say }, i) => {
            const state = results[i] ?? (i === results.length ? (isOn ? 'now' : 'next') : 'waiting');
            return (
              <li key={say} data-state={state}>
                <span>{say[0].toUpperCase() + say.slice(1)}</span>
                <span>{STATE_WORDS[state]}</span>
              </li>
            );
          })}
        </ul>

        <WakePhrase value={wakePhrase} />

        <label className="field">
          How easily Favor reacts
          <select
            value={sensitivity}
            onChange={(event) =>
              changeSettings({ sensitivity: event.target.value as Sensitivity })
            }
          >
            <option value="careful">Careful: fewer mistakes, a little slower</option>
            <option value="normal">Normal</option>
            <option value="easy">Easy: for noisy rooms or if commands are missed</option>
          </select>
        </label>

        {isWebSpeechSupported() && (
          <label className="field">
            Where listening happens
            <select
              value={settings.listening === 'laptop' ? 'laptop' : settings.accent}
              onChange={(event) =>
                changeSettings(
                  event.target.value === 'laptop'
                    ? { listening: 'laptop' }
                    : { listening: 'online', accent: event.target.value },
                )
              }
            >
              <option value="laptop">On this laptop, without internet</option>
              <optgroup label="Browser’s online service">
                <option value="en-US">Online, United States accent</option>
                <option value="en-GH">Online, Ghana accent</option>
                <option value="en-NG">Online, Nigeria accent</option>
                <option value="en-GB">Online, United Kingdom accent</option>
              </optgroup>
            </select>
          </label>
        )}

        <button
          type="button"
          className="button dark"
          onClick={() => {
            changeSettings({ voiceChecked: true });
            if (deckName) onPresent();
            else onHome();
          }}
        >
          {deckName ? 'Start presenting' : 'Done'}
        </button>
      </section>
    </main>
  );
}

function WakePhrase({ value }: { value: string }) {
  const [draft, setDraft] = useState(value);
  const isGood = isGoodWakePhrase(draft);
  return (
    <label className="field">
      What you say before a command
      <input
        type="text"
        value={draft}
        maxLength={30}
        aria-invalid={!isGood}
        aria-describedby="wake-help"
        onChange={(event) => {
          setDraft(event.target.value);
          if (isGoodWakePhrase(event.target.value)) {
            changeSettings({ wakePhrase: event.target.value.trim() });
          }
        }}
      />
      <span id="wake-help" className={isGood ? 'quiet' : 'field-problem'}>
        {isGood
          ? 'Use common English words, then check that Favor hears them.'
          : `Use at least two words. Favor still listens for “${value}”.`}
      </span>
    </label>
  );
}

const isSame = (a: Command, b: Command) => JSON.stringify(a) === JSON.stringify(b);

const describe = (command: Command) =>
  command.type === 'goto'
    ? `go to slide ${command.slide}`
    : command.type === 'timer'
      ? `start a ${command.minutes}-minute timer`
      : (COMMANDS.find((known) => known.command.type === command.type)?.say ?? '');

const STATE_WORDS = {
  heard: 'Heard',
  skipped: 'Skipped',
  now: 'Listening',
  next: 'Next',
  waiting: 'Waiting',
};
