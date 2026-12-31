import type { Model } from 'vosk-browser';

export const SAMPLE_RATE = 16000;

/** Change the file name when the model changes, so that laptops fetch the new one. */
const MODEL_FILE = 'vosk/model-en-us.tar.gz';

let loading: Promise<Model> | null = null;

/** Loads the speech model once and keeps it, because loading takes a few seconds. */
export function loadModel(): Promise<Model> {
  loading ??= import('vosk-browser')
    .then(({ createModel }) => createModel(new URL(MODEL_FILE, document.baseURI).href, -1))
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

/** Without a grammar, it writes down any English it hears. */
export function openRecognizer(model: Model, grammar?: string[]) {
  const recognizer = new model.KaldiRecognizer(
    SAMPLE_RATE,
    grammar && JSON.stringify(grammar),
  );
  recognizer.setWords(true);
  return recognizer;
}

export type Recognizer = ReturnType<typeof openRecognizer>;
