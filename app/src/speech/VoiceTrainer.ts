import { matchCommand, readSpeech, wakeWords } from '../core/commandReader';
import { commands } from '../core/phrases';
import { t } from '../languages';
import { toWords } from '../languages/voice';
import { learnFrom, soundsAlike, spoken, tidy, type Learned } from '../core/voiceTraining';
import { buildGrammar } from './grammar';
import type { Heard, SpeechStatus } from './SpeechEngine';
import { VoskEngine } from './VoskEngine';
import { loadModel, openRecognizer, SAMPLE_RATE, type Recognizer } from './voskModel';

/** A phrase is finished after this many clear tries, or this many tries in all. */
const CLEAR_TRIES = 2;
const MOST_TRIES = 3;
/** The same limit as the "normal" setting in a show. */
const MIN_CONFIDENCE = 0.5;
const PIECE = 2000;
const LONGEST_SPEECH = SAMPLE_RATE * 8;

export interface TrainingState {
  phase: 'off' | 'listening' | 'thinking' | 'checking' | 'done';
  status: SpeechStatus;
  /** Which phrase is being practised. */
  step: number;
  /** How each try went, for every phrase so far. */
  tries: boolean[][];
  hint: string;
  /** How much of the last check is done, from 0 to 1. */
  progress: number;
  result: TrainingResult | null;
}

export interface TrainingResult {
  total: number;
  before: number;
  after: number;
  learned: Learned[];
}

interface Sample {
  sound: Float32Array;
  say: string;
  understood: boolean;
}

const START: TrainingState = {
  phase: 'off',
  status: { state: 'off' },
  step: 0,
  tries: [],
  hint: '',
  progress: 0,
  result: null,
};

/** Runs the voice training. The sound stays in memory and is dropped at the end. */
export class VoiceTrainer {
  private state = START;
  private readonly watchers = new Set<() => void>();
  private engine: VoskEngine | null = null;
  private samples: Sample[] = [];
  private learned: Learned[] = [];
  private pieces: Float32Array[] = [];
  private words: string[] = [];
  /** Writes down anything it hears, not only commands. */
  private writer: SoundReader | null = null;
  private run = 0;

  constructor(
    private readonly wakePhrase: string,
    private readonly onLevel: (level: number) => void,
    private readonly onResult: (result: TrainingResult) => void,
  ) {}

  getState = () => this.state;

  subscribe = (watcher: () => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  start = (): void => {
    this.close();
    this.samples = [];
    this.learned = [];
    this.forgetSpeech();
    this.change({ ...START, phase: 'listening' });
    this.engine = new VoskEngine(buildGrammar(this.wakePhrase), {
      onHeard: (heard) => void this.hear(heard),
      onStatus: (status) => this.change({ status }),
      onLevel: this.onLevel,
      onSound: (piece) => {
        if (this.state.phase !== 'listening') return;
        this.pieces.push(piece.slice());
        if (this.pieces.length * PIECE > LONGEST_SPEECH) this.pieces.shift();
      },
    });
    this.engine.start();
  };

  /** Stops everything, for example when the screen closes. */
  close = (): void => {
    this.run++;
    this.engine?.stop();
    this.engine = null;
    this.writer?.remove();
    this.writer = null;
  };

  skip = (): void => {
    if (this.state.phase === 'listening') this.nextStep();
  };

  finish = async (): Promise<void> => {
    this.engine?.stop();
    this.engine = null;
    const run = this.run;
    this.change({ phase: 'checking', hint: '', progress: 0 });
    const before = this.samples.filter(({ understood }) => understood).length;
    const result = { total: this.samples.length, before, after: before, learned: [] as Learned[] };
    const learned = tidy(this.learned);
    if (learned.length > 0) {
      // Play every try again, now with the learned words, to prove that they help.
      const reader = new SoundReader(
        openRecognizer(await loadModel(), buildGrammar(this.wakePhrase, [], learned)),
      );
      const useful = new Set<Learned>();
      let after = 0;
      for (const [i, { sound, say, understood }] of this.samples.entries()) {
        const { text, confidences } = await reader.read(sound);
        if (run !== this.run) return reader.remove();
        if (isRight(text, confidences, say, this.wakePhrase, learned)) {
          after++;
          if (!understood) {
            learned
              .filter(({ heard }) => ` ${toWords(text).join(' ')} `.includes(` ${heard} `))
              .forEach((item) => useful.add(item));
          }
        }
        this.change({ progress: (i + 1) / this.samples.length });
      }
      reader.remove();
      if (after > before) Object.assign(result, { after, learned: [...useful] });
    }
    this.samples = [];
    this.change({ phase: 'done', result });
    this.onResult(result);
  };

  private async hear({ alternatives: [text], isFinal, confidences = [] }: Heard): Promise<void> {
    if (!isFinal || !text || this.state.phase !== 'listening') return;
    const { say } = commands()[this.state.step];
    this.words.push(text);
    const all = toWords(this.words.join(' '));
    // A pause after "Hey Favor": the command is still coming.
    if (all.join(' ') === wakeWords(this.wakePhrase).join(' ')) return;

    const run = this.run;
    const sound = trimQuiet(this.pieces);
    // Sureness is known only for the last part. A pause before it does no harm.
    const known = [...all.slice(confidences.length).map(() => 1), ...confidences].slice(-all.length);
    const command = readSpeech(all.join(' '), this.wakePhrase)[0]?.command;
    if (isRight(all.join(' '), known, say, this.wakePhrase)) {
      this.addTry(sound, true);
      return;
    }
    const wanted = spoken(say);
    if (command && JSON.stringify(command) !== JSON.stringify(matchCommand(wanted))) {
      this.forgetSpeech();
      this.change({ hint: t('Favor heard a different command. Please say this one again.') });
      return;
    }

    this.change({ phase: 'thinking', hint: t('One moment…') });
    this.writer ??= new SoundReader(openRecognizer(await loadModel()));
    const written = (await this.writer.read(sound)).text;
    if (run !== this.run) return;
    this.change({ phase: 'listening' });
    if (!soundsAlike(toWords(written), [...wakeWords(this.wakePhrase), ...wanted])) {
      this.forgetSpeech();
      const isNoise = all.every((word) => word === 'unk');
      this.change({
        hint: isNoise ? '' : t('That was hard to hear. Say the whole phrase together, or skip it.'),
      });
      return;
    }
    const lesson = learnFrom(written, say, this.wakePhrase);
    const isOther = this.learned.some(
      ({ part, heard, means }) =>
        part === lesson?.part && heard === lesson.heard && means !== lesson.means,
    );
    if (isOther) {
      this.forgetSpeech();
      this.change({ hint: t('That sounded like an earlier command. Please say this one.') });
      return;
    }
    if (lesson) this.learned.push(lesson);
    this.addTry(sound, false);
  }

  private addTry(sound: Float32Array, understood: boolean): void {
    const { step } = this.state;
    this.samples.push({ sound, say: commands()[step].say, understood });
    const mine = [...(this.state.tries[step] ?? []), understood];
    const tries = [...this.state.tries];
    tries[step] = mine;
    this.forgetSpeech();
    this.change({
      tries,
      hint: understood ? t('Heard. Say it once more.') : t('Favor is learning. Say it again the same way.'),
    });
    if (mine.filter(Boolean).length >= CLEAR_TRIES || mine.length >= MOST_TRIES) this.nextStep();
  }

  private nextStep(): void {
    this.forgetSpeech();
    const step = this.state.step + 1;
    const tries = [...this.state.tries];
    tries[step - 1] ??= [];
    this.change({ step, tries, hint: '' });
    if (step === commands().length) void this.finish();
  }

  private forgetSpeech(): void {
    this.pieces = [];
    this.words = [];
  }

  private change(change: Partial<TrainingState>): void {
    this.state = { ...this.state, ...change };
    this.watchers.forEach((watcher) => watcher());
  }
}

export function isRight(
  text: string,
  confidences: number[],
  say: string,
  wakePhrase: string,
  learned: Learned[] = [],
): boolean {
  const wanted = JSON.stringify(matchCommand(spoken(say)));
  return readSpeech(text, wakePhrase, confidences, learned).some(
    ({ command, confidence }) =>
      command !== null && confidence >= MIN_CONFIDENCE && JSON.stringify(command) === wanted,
  );
}

/** Reads whole pieces of sound, one after the other. */
export class SoundReader {
  private onAnswer: (text: string, confidences: number[]) => void = () => {};

  constructor(private readonly recognizer: Recognizer) {
    recognizer.on('partialresult', () => this.onAnswer('', []));
    recognizer.on('result', (message) => {
      if (message.event !== 'result') return;
      const { text, result = [] } = message.result;
      this.onAnswer(text, result.map((word) => word.conf));
    });
  }

  read(speech: Float32Array): Promise<{ text: string; confidences: number[] }> {
    // Half a second of silence on each side, as between sentences.
    const sound = new Float32Array(speech.length + SAMPLE_RATE);
    sound.set(speech, SAMPLE_RATE / 2);
    return new Promise((resolve) => {
      const texts: string[] = [];
      const sure: number[] = [];
      // The engine answers once for each piece, and once more at the end.
      let left = Math.ceil(sound.length / PIECE) + 1;
      this.onAnswer = (text, confidences) => {
        if (text) texts.push(text);
        sure.push(...confidences);
        if (--left === 0) resolve({ text: texts.join(' '), confidences: sure });
      };
      for (let i = 0; i < sound.length; i += PIECE) {
        this.recognizer.acceptWaveformFloat(sound.slice(i, i + PIECE), SAMPLE_RATE);
      }
      this.recognizer.retrieveFinalResult();
    });
  }

  remove(): void {
    this.recognizer.remove();
  }
}

/** Drops the quiet time before the speech, because checking takes as long as the sound. */
function trimQuiet(pieces: Float32Array[]): Float32Array {
  const peaks = pieces.map((piece) => piece.reduce((most, one) => Math.max(most, Math.abs(one)), 0));
  const loudest = Math.max(...peaks);
  const start = Math.max(0, peaks.findIndex((peak) => peak > loudest * 0.2) - 3);
  const kept = pieces.slice(start);
  const sound = new Float32Array(kept.length * PIECE);
  kept.forEach((piece, i) => sound.set(piece, i * PIECE));
  return sound;
}
