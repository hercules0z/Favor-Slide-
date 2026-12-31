import { isDesktop } from '../desktop';
import type { SpeechEngine, SpeechEvents } from './SpeechEngine';
import { loadModel, openRecognizer, SAMPLE_RATE, type Recognizer } from './voskModel';
import { getLanguage, t } from '../languages';
import { isVoiceMissing } from './voices';

/** Listens on the laptop itself. No internet, and no sound leaves the computer. */
export class VoskEngine implements SpeechEngine {
  /** Changes with every start and stop, so that slow steps can see they are too late. */
  private run = 0;
  private closers: (() => void)[] = [];

  /** Without a phone's sound, it opens the laptop's own microphone. */
  constructor(
    private readonly grammar: string[],
    private readonly events: SpeechEvents,
    private readonly phoneSound: MediaStream | null = null,
  ) {}

  start(): void {
    this.close();
    this.events.onStatus({ state: 'starting' });
    const run = this.run;
    this.open(run).catch((error) => {
      if (run !== this.run) return;
      console.error(error);
      this.close();
      this.events.onStatus({ state: 'blocked', message: explain(error) });
    });
  }

  stop(): void {
    this.close();
    this.events.onStatus({ state: 'off' });
  }

  private close(): void {
    this.run++;
    this.closers.forEach((close) => close());
    this.closers = [];
    this.events.onLevel?.(0);
  }

  private async open(run: number): Promise<void> {
    const sound = this.phoneSound ?? (await this.openMicrophone(run));
    if (!sound) return;
    if (this.phoneSound) this.keepFlowing(this.phoneSound);

    if (await isVoiceMissing(getLanguage())) throw new VoiceMissing();
    const model = await loadModel();
    if (run !== this.run) return;
    const recognizer = openRecognizer(model, this.grammar);
    this.closers.push(() => recognizer.remove());
    this.report(recognizer, run);

    const audio = new AudioContext({ sampleRate: SAMPLE_RATE });
    this.closers.push(() => void audio.close());
    await audio.audioWorklet.addModule(new URL('mic-worklet.js', document.baseURI).href);
    if (run !== this.run) return;
    const pieces = new AudioWorkletNode(audio, 'mic-pieces', { numberOfOutputs: 0 });
    pieces.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (run !== this.run) return;
      this.events.onLevel?.(loudness(data));
      this.events.onSound?.(data);
      recognizer.acceptWaveformFloat(data, SAMPLE_RATE);
    };
    audio.createMediaStreamSource(sound).connect(pieces);
    this.events.onStatus({ state: 'listening' });
  }

  private async openMicrophone(run: number): Promise<MediaStream | null> {
    const microphone = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true },
    });
    const stopMicrophone = () => microphone.getTracks().forEach((track) => track.stop());
    if (run !== this.run) {
      stopMicrophone();
      return null;
    }
    this.closers.push(stopMicrophone);
    microphone.getAudioTracks()[0].onended = () => {
      this.close();
      this.events.onStatus({
        state: 'blocked',
        message: t('The microphone was disconnected. Check it, then turn it on again.'),
      });
    };
    return microphone;
  }

  /** Chrome gives silence from another device's sound unless a player also uses it. */
  private keepFlowing(sound: MediaStream): void {
    const player = new Audio();
    player.muted = true;
    player.srcObject = sound;
    player.play().catch(() => {});
    this.closers.push(() => {
      player.srcObject = null;
    });
  }

  private report(recognizer: Recognizer, run: number): void {
    let utterance = 0;
    recognizer.on('partialresult', (message) => {
      if (run !== this.run || message.event !== 'partialresult') return;
      this.events.onHeard({
        id: `${run}-${utterance}`,
        alternatives: [message.result.partial],
        isFinal: false,
      });
    });
    recognizer.on('result', (message) => {
      if (run !== this.run || message.event !== 'result') return;
      const { text, result = [] } = message.result;
      this.events.onHeard({
        id: `${run}-${utterance++}`,
        alternatives: [text],
        isFinal: true,
        confidences: result.map((word) => word.conf),
      });
    });
  }
}

/** The presenter has not downloaded this language yet. */
class VoiceMissing extends Error {}

/** Speech is quiet as a number, so stretch it to fill the scale. */
function loudness(sound: Float32Array): number {
  let sum = 0;
  for (const sample of sound) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / sound.length) * 6);
}

function explain(error: unknown): string {
  if (error instanceof VoiceMissing) {
    return t('Voice commands in this language are not on this laptop yet. Download them under My slides.');
  }
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' && isDesktop) {
    return t('Windows blocked the microphone. Open Settings, Privacy & security, Microphone, and allow desktop apps. Then turn it on again.');
  }
  if (name === 'NotAllowedError') {
    return t('The browser blocked the microphone. Allow it from the icon beside the web address, then turn it on again.');
  }
  if (name === 'NotFoundError') {
    return t('No microphone was found. Plug one in, then turn it on again.');
  }
  if (name === 'NotReadableError') {
    return t('Another app may be using the microphone. Close it, then turn this on again.');
  }
  return t('Listening could not start. Reload the page and try again. The buttons still work.');
}
