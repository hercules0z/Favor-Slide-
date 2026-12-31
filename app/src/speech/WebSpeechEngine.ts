import { isDesktop } from '../desktop';
import type { SpeechEngine, SpeechEvents } from './SpeechEngine';
import { t } from '../languages';

// The parts of the Web Speech API we use. Chrome still prefixes the name.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: RecognitionEvent) => void) | null;
  start(): void;
  abort(): void;
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
type RecognitionClass = new () => Recognition;

function findRecognition(): RecognitionClass | undefined {
  const w = window as unknown as Record<string, RecognitionClass | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** The online service belongs to Chrome. The Windows app has the name of it, but no access. */
export const isWebSpeechSupported = (): boolean =>
  !isDesktop && findRecognition() !== undefined;

const BLOCKED: Record<string, string> = {
  'not-allowed':
    'The browser blocked the microphone. Allow it from the icon beside the web address, then turn it on again.',
  'service-not-allowed': 'This browser does not allow its speech service here. Try Chrome.',
  'audio-capture': 'No microphone was found. Plug one in, then turn it on again.',
  'language-not-supported': 'This accent is not available. Choose another one.',
};

const FIRST_RETRY_MS = 250;
const LONGEST_RETRY_MS = 5000;

/** Speech recognition from the browser. Chrome may send the sound to its own service. */
export class WebSpeechEngine implements SpeechEngine {
  private recognition: Recognition | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryMs = FIRST_RETRY_MS;
  private session = 0;

  constructor(
    private readonly lang: string,
    private readonly events: SpeechEvents,
  ) {}

  start(): void {
    if (this.recognition) return;
    this.events.onStatus({ state: 'starting' });
    this.open();
  }

  stop(): void {
    this.close();
    this.events.onStatus({ state: 'off' });
  }

  private close(): void {
    clearTimeout(this.retryTimer);
    const old = this.recognition;
    this.recognition = null;
    if (!old) return;
    old.onstart = old.onend = old.onerror = old.onresult = null;
    old.abort();
  }

  private open(): void {
    const Recognition = findRecognition();
    if (!Recognition) {
      this.events.onStatus({
        state: 'blocked',
        message: t('This browser cannot listen. Open Favor Slides in Chrome to use your voice.'),
      });
      return;
    }

    const session = ++this.session;
    const recognition = new Recognition();
    this.recognition = recognition;
    recognition.lang = this.lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 4;

    let networkFailed = false;
    recognition.onstart = () => {
      // After a network failure, wait for real speech before saying all is well.
      if (this.retryMs === FIRST_RETRY_MS) this.events.onStatus({ state: 'listening' });
    };
    recognition.onresult = (event) => {
      this.retryMs = FIRST_RETRY_MS;
      this.events.onStatus({ state: 'listening' });
      this.report(session, event);
    };
    recognition.onerror = ({ error }) => {
      if (BLOCKED[error]) {
        this.close();
        this.events.onStatus({ state: 'blocked', message: t(BLOCKED[error]) });
      } else if (error === 'network') {
        networkFailed = true;
        this.events.onStatus({ state: 'reconnecting' });
      }
      // "no-speech" and "aborted" are normal. onend follows and we start again.
    };
    // Browsers end a session after silence or about a minute. Keep listening.
    recognition.onend = () => {
      if (networkFailed) this.retryMs = Math.min(this.retryMs * 2, LONGEST_RETRY_MS);
      else this.retryMs = FIRST_RETRY_MS;
      this.retryTimer = setTimeout(() => this.open(), this.retryMs);
    };

    try {
      recognition.start();
    } catch {
      this.close();
      this.events.onStatus({
        state: 'blocked',
        message: t('The microphone did not start. Turn it on again.'),
      });
    }
  }

  private report(session: number, event: RecognitionEvent): void {
    // Chrome can split one guess over several results, so join them.
    let guess = '';
    let guessIndex = -1;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        const alternatives = Array.from(result, (option) => option.transcript);
        this.events.onHeard({ id: `${session}-${i}`, alternatives, isFinal: true });
      }
    }
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) continue;
      if (guessIndex < 0) guessIndex = i;
      guess += ` ${result[0].transcript}`;
    }
    if (guessIndex >= 0) {
      this.events.onHeard({ id: `${session}-${guessIndex}`, alternatives: [guess], isFinal: false });
    }
  }
}
