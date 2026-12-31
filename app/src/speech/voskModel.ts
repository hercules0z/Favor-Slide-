import type { Model } from 'vosk-browser';
import { getLanguage, type Language } from '../languages';
import { modelUrl } from './voices';

export const SAMPLE_RATE = 16000;

let loaded: { language: Language; model: Promise<Model> } | null = null;

/** Loads the language's speech model and keeps it, because loading takes a few seconds. */
export function loadModel(): Promise<Model> {
  const language = getLanguage();
  if (loaded?.language === language) return loaded.model;
  // One at a time: a model takes hundreds of megabytes of memory.
  loaded?.model.then((old) => old.terminate(), () => {});
  const model = import('vosk-browser').then(({ createModel }) => createModel(modelUrl(language), -1));
  loaded = { language, model };
  model.catch(() => {
    if (loaded?.model === model) loaded = null;
  });
  return model;
}

/** Without a grammar, it writes down anything it hears. */
export function openRecognizer(model: Model, grammar?: string[]) {
  const recognizer = new model.KaldiRecognizer(
    SAMPLE_RATE,
    grammar && JSON.stringify(grammar),
  );
  recognizer.setWords(true);
  return recognizer;
}

export type Recognizer = ReturnType<typeof openRecognizer>;
