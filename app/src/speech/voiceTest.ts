import { DEFAULT_WAKE_PHRASE, readSpeech, type Command } from '../core/commandReader';
import { collectTopicWords } from '../core/topicSearch';
import { buildGrammar } from './grammar';
import { loadModel, openRecognizer, SAMPLE_RATE, type Recognizer } from './voskModel';

const PIECE = 2000;
/** The same limit as the "normal" setting in the app. */
const MIN_CONFIDENCE = 0.5;

const model = await loadModel();
let recognizer: Recognizer;
let onMessage: (speech?: { text: string; confidences: number[] }) => void = () => {};

/** Listens for the same words as in a real show with these slides. */
function prepare(slides: string[]) {
  const topicWords = collectTopicWords(slides.map((text) => ({ title: '', text })));
  recognizer = openRecognizer(model, buildGrammar(DEFAULT_WAKE_PHRASE, topicWords));
  recognizer.on('partialresult', () => onMessage());
  recognizer.on('result', (message) => {
    if (message.event !== 'result') return;
    const { text, result = [] } = message.result;
    onMessage({ text, confidences: result.map((word) => word.conf) });
  });
}

/** Plays one recording to the engine, with a second of silence on each side. */
async function testRecording(base64: string, said: string) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  const recording = (await context.decodeAudioData(bytes.buffer)).getChannelData(0);
  const sound = new Float32Array(recording.length + SAMPLE_RATE * 2);
  sound.set(recording, SAMPLE_RATE);

  const heard: string[] = [];
  const got: Command[] = [];
  // The engine answers once for each piece, and once more at the end.
  let answersLeft = Math.ceil(sound.length / PIECE) + 1;
  await new Promise<void>((resolve) => {
    onMessage = (speech) => {
      if (speech?.text) {
        heard.push(speech.text);
        for (const segment of readSpeech(speech.text, DEFAULT_WAKE_PHRASE, speech.confidences)) {
          if (segment.command && segment.confidence >= MIN_CONFIDENCE) got.push(segment.command);
        }
      }
      if (--answersLeft === 0) resolve();
    };
    for (let i = 0; i < sound.length; i += PIECE) {
      recognizer.acceptWaveformFloat(sound.slice(i, i + PIECE), SAMPLE_RATE);
    }
    recognizer.retrieveFinalResult();
  });

  const command = readSpeech(`${DEFAULT_WAKE_PHRASE} ${said}`)[0].command;
  if (!command && said.toLowerCase() !== 'none') throw new Error(`"${said}" is not a command`);
  return { expected: command ? [command] : [], got, heard: heard.join(' / ') };
}

Object.assign(window, { prepare, testRecording });
