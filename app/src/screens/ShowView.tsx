import {
  useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore,
  type ReactNode, type RefObject,
} from 'react';
import type { Command, ShowCommand } from '../core/commandReader';
import { commands, quotePhrase } from '../core/phrases';
import type { ShowControl } from '../core/slideController';
import { collectTopicWords, findSlides, type Match, type SlideText } from '../core/topicSearch';
import { usePhone } from '../phone/usePhone';
import { changeSettings, useSettings } from '../settings';
import { commandForKey, isKeyTaken } from '../show/keys';
import { formatTime, useTimer } from '../show/useTimer';
import { useGestures } from '../show/useGestures';
import { useVoice } from '../show/useVoice';
import { UNKNOWN } from '../speech/grammar';
import { CameraPanel } from './CameraPanel';
import { Countdown } from './Countdown';
import { MicPanel } from './MicPanel';
import { PhonePanel } from './PhonePanel';
import { getLanguage, t, voice as spokenWords } from '../languages';

interface Report {
  said: string;
  did: string;
  /** Yellow when something happened, quiet when nothing did. */
  acted: boolean;
}

/** Normal speech does not replace the last command's result for this long. */
const HOLD_RESULT_MS = 4000;
const LONGEST_QUOTE = 90;

/** Long speech is cut from the front, because the command is at the end. */
function quote(text: string): string {
  const words = text.replaceAll(UNKNOWN, '…').replace(/…(?: …)+/g, '…');
  return t('“{text}”', { text: words.length > LONGEST_QUOTE ? `…${words.slice(-LONGEST_QUOTE)}` : words });
}

/** What a show needs, whether the slides are ours or in PowerPoint. */
interface Props {
  name: string;
  /** Speaker notes, one for each slide. */
  notes: string[];
  texts: SlideText[];
  control: ShowControl;
  renderSlide(slide: number, isCurrent: boolean): ReactNode;
  /** Runs after every change on the big screen. */
  onChanged?(byVoice: boolean): void;
  /** Filled with a function for keys pressed in another window of the show. */
  keyFromElsewhere?: RefObject<((key: string) => void) | null>;
  /** Extra panel in the side column. */
  children?: ReactNode;
  onEnd(): void;
}

/** The control view on the laptop. */
export function ShowView(props: Props) {
  const { name, notes, texts, control, renderSlide, onChanged, keyFromElsewhere, onEnd } = props;
  const settings = useSettings();
  const timer = useTimer();
  const { slide, black, countdownEnds } = useSyncExternalStore(
    control.subscribe,
    control.getShowing,
  );
  const [report, setReport] = useState<Report>({
    said: t('Ready'),
    did: t('What Favor hears will show here'),
    acted: false,
  });
  const [matches, setMatches] = useState<Match[]>([]);
  const topicWords = useMemo(() => collectTopicWords(texts), [texts]);
  const holdUntil = useRef(0);

  const say = useCallback((next: Report, hold = true) => {
    if (!hold && Date.now() < holdUntil.current) return;
    holdUntil.current = hold ? Date.now() + HOLD_RESULT_MS : 0;
    setReport(next);
  }, []);

  const runShow = async (command: ShowCommand, said: string, byVoice: boolean, did?: string) => {
    setMatches([]);
    try {
      const { changed, message } = await control.run(command);
      if (changed) {
        onChanged?.(byVoice);
        if (command.type !== 'timer' && command.type !== 'stop-timer') timer.startOnce();
      }
      say({ said, did: changed ? (did ?? message) : message, acted: changed });
    } catch (error) {
      console.error(error);
      say({
        said,
        did: error instanceof Error ? t(error.message) : t('That did not work'),
        acted: false,
      });
    }
  };

  const find = (topic: string, said: string, byVoice: boolean) => {
    const found = findSlides(topic, texts);
    if (found.length === 1) {
      const [{ slide: number }] = found;
      void runShow({ type: 'goto', slide: number }, said, byVoice, t('Found it on slide {n}', { n: number }));
      return;
    }
    // The big screen stays as it is until the presenter chooses.
    setMatches(found);
    say({
      said,
      did: found.length > 1 ? t('Found {n} slides. Choose one', { n: found.length }) : t('No slide about “{topic}”', { topic }),
      acted: false,
    });
  };

  const run = (command: Command, said: string, byVoice: boolean) => {
    if (command.type === 'find') find(command.topic, said, byVoice);
    else void runShow(command, said, byVoice);
  };

  const runKey = (key: string) => {
    const command = commandForKey(key, control.getShowing().black);
    if (command) run(command, t('Keyboard'), false);
  };

  useEffect(() => {
    if (keyFromElsewhere) keyFromElsewhere.current = runKey;
  });

  const phone = usePhone((command) => run(command, t('Phone'), false));

  const voice = useVoice(
    {
      onCommand: (command, heard) => run(command, quote(heard), true),
      onUnsure: (heard) =>
        say({ said: quote(heard), did: t('Not sure enough. Please say it again'), acted: false }),
      onWake: () => say({ said: t('“{text}”', { text: `${settings.wakePhrase}…` }), did: t('Waiting for a command'), acted: false }),
      onWakeExpired: () =>
        say({ said: t('“{text}”', { text: `${settings.wakePhrase}…` }), did: t('No command heard'), acted: false }),
      onUnknown: (heard) =>
        say({ said: quote(heard), did: t('Not a command Favor knows'), acted: false }),
      onIgnored: (heard) =>
        say(
          {
            // The offline engine only knows our phrases, so its words for other speech are wrong.
            said: settings.listening === 'laptop' ? t('Normal speech') : quote(heard),
            did: t('Ignored, no “{wake}”', { wake: settings.wakePhrase }),
            acted: false,
          },
          false,
        ),
    },
    settings,
    { topicWords, phoneSound: phone.sound },
  );

  const camera = useGestures({
    onReady: () => say({ said: t('Open hand'), did: t('Waiting for a sign'), acted: false }),
    onExpired: () => say({ said: t('Open hand'), did: t('No sign seen'), acted: false }),
    onSign: (sign) =>
      run({ type: sign === 'black' && control.getShowing().black ? 'resume' : sign }, t('Hand sign'), false),
  });

  // Turning the phone's microphone on is the presenter's yes to listening.
  const { start: startVoice } = voice;
  useEffect(() => {
    if (phone.sound) startVoice();
  }, [phone.sound, startVoice]);

  const { send: sendToPhone, isHere: isPhoneHere } = phone;
  const isListening = voice.status.state === 'listening';
  useEffect(() => {
    if (isPhoneHere) sendToPhone({ type: 'state', language: getLanguage(), name, slide, total: control.total, black, isListening, ...report });
  }, [isPhoneHere, sendToPhone, name, slide, control, black, isListening, report]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isKeyTaken(event) || !commandForKey(event.key)) return;
      event.preventDefault();
      runKey(event.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Ask before a reload or a closed tab ends the talk.
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, []);

  useScreenAwake();

  const end = () => {
    voice.stop();
    camera.stop();
    phone.close();
    onEnd();
  };

  return (
    <div className="presenter">
      <header>
        <h1>{name}</h1>
        <TalkTimer timer={timer} minutes={settings.talkMinutes} />
        <button type="button" className="button navy" onClick={end}>
          {t('End show')}
        </button>
      </header>

      <div className="presenter-columns">
        <section aria-label={t('Current slide')} className="stage">
          <div className="current-slide">
            {renderSlide(slide, true)}
            <Countdown ends={countdownEnds} />
            {black && (
              <p className="black-note">
                {t('The audience sees a black screen.')}{' '}
                {t('Say “{wake}”', { wake: `${settings.wakePhrase}, ${spokenWords().say[3]}` })}
              </p>
            )}
          </div>

          <div role="status" className={report.acted ? 'heard acted' : 'heard'}>
            <div className="said">{report.said}</div>
            <div className="did">{report.did}</div>
          </div>

          {matches.length > 0 && (
            <ul className="matches" aria-label={t('Slides found')}>
              {matches.map((match) => (
                <li key={match.slide}>
                  <button
                    type="button"
                    className="button navy"
                    onClick={() =>
                      run({ type: 'goto', slide: match.slide }, t('Slide {n} button', { n: match.slide }), false)
                    }
                  >
                    {match.slide}. {match.title}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div>
            <h2>{t('What you can say')}</h2>
            <ul className="phrases dark">
              {commands().map(({ say: words }) => (
                <li key={words}>{quotePhrase(settings.wakePhrase, words)}</li>
              ))}
              <li>{quotePhrase(settings.wakePhrase, spokenWords().searchExample)}</li>
            </ul>
          </div>
        </section>

        <aside>
          <section className="moves">
            <h2>
              {t('Slide {n} of {total}', { n: slide, total: control.total })}
            </h2>
            <div className="back-next">
              <button
                type="button"
                className="button navy"
                onClick={() => run({ type: 'back' }, t('Back button'), false)}
              >
                {t('Back')}
              </button>
              <button
                type="button"
                className="button navy"
                onClick={() => run({ type: black ? 'resume' : 'black' }, t('Screen button'), false)}
              >
                {black ? t('Resume') : t('Black')}
              </button>
              <button
                type="button"
                className="button white"
                onClick={() => run({ type: 'next' }, t('Next button'), false)}
              >
                {t('Next')}
              </button>
            </div>
            <SlideNumbers
              total={control.total}
              slide={slide}
              onPick={(n) => run({ type: 'goto', slide: n }, t('Slide {n} button', { n }), false)}
            />
            {texts.some(({ text }) => text.trim()) && (
              <form
                className="find"
                role="search"
                onSubmit={(event) => {
                  event.preventDefault();
                  const topic = String(new FormData(event.currentTarget).get('topic')).trim();
                  if (topic) run({ type: 'find', topic }, t('Find “{topic}”', { topic }), false);
                }}
              >
                <input type="search" name="topic" aria-label={t('Find a slide by its words')} placeholder={t('Find a slide')} />
                <button type="submit" className="button navy">
                  {t('Find')}
                </button>
              </form>
            )}
          </section>

          <MicPanel
            status={voice.status}
            level={voice.level}
            settings={settings}
            isPhone={phone.sound !== null}
            onStart={voice.start}
            onStop={voice.stop}
          />

          <CameraPanel status={camera.status} onStart={camera.start} onStop={camera.stop} />

          {props.children}

          <section aria-label={t('Next slide')}>
            <h2>{t('Next slide')}</h2>
            {slide < control.total ? (
              <div className="next-slide">
                {renderSlide(slide + 1, false)}
              </div>
            ) : (
              <p>{t('End of slides')}</p>
            )}
          </section>

          {notes.some(Boolean) && (
            <section className="notes" aria-label={t('Your notes')} tabIndex={0}>
              <h2>{t('Your notes')}</h2>
              <p>{notes[slide - 1] || t('No notes for this slide')}</p>
            </section>
          )}

          <PhonePanel phone={phone} />
        </aside>
      </div>
    </div>
  );
}

interface TalkTimerProps {
  timer: ReturnType<typeof useTimer>;
  minutes: number;
}

function TalkTimer({ timer, minutes }: TalkTimerProps) {
  const isOver = minutes > 0 && timer.seconds >= minutes * 60;
  return (
    <div className="talk-timer">
      <span role="timer" className={isOver ? 'time over' : 'time'}>
        {formatTime(timer.seconds)}
      </span>
      <label>
        {t('of')}
        <input
          type="number"
          min={0}
          max={300}
          aria-label={t('Length of the talk in minutes, 0 for no limit')}
          value={minutes}
          onChange={(event) =>
            changeSettings({
              talkMinutes: Math.min(300, Math.max(0, Math.round(event.target.valueAsNumber || 0))),
            })
          }
        />
        {t('minutes')}
      </label>
      <button type="button" className="button navy" onClick={timer.toggle}>
        {timer.running ? t('Pause timer') : t('Start timer')}
      </button>
    </div>
  );
}

function SlideNumbers(props: { total: number; slide: number; onPick(slide: number): void }) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Braces matter: newer Chrome returns a promise here, which React would treat as a cleanup.
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [props.slide]);
  return (
    <div className="slide-numbers">
      {Array.from({ length: props.total }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          ref={n === props.slide ? current : undefined}
          type="button"
          aria-label={t('Go to slide {n}', { n })}
          aria-current={n === props.slide || undefined}
          onClick={() => props.onPick(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/** Stops the laptop from going to sleep during a talk, where the browser allows it. */
function useScreenAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let active = true;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const got = await navigator.wakeLock?.request('screen');
        if (active) lock = got;
        else void got?.release();
      } catch {
        // Refused, for example on low battery. The talk goes on without it.
      }
    };
    void request();
    // The browser drops the lock whenever the window is hidden.
    document.addEventListener('visibilitychange', request);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}
