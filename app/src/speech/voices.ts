import { useCallback, useEffect, useState } from 'react';
import type { Language } from '../languages';

export type VoiceState =
  | { state: 'ready' | 'missing' | 'failed'; size: number }
  | { state: 'downloading'; size: number; done: number };

const POLL_MS = 1000;

/** The speech model of a language. English is part of the app. */
export const modelUrl = (language: Language) =>
  new URL(
    language === 'en' ? 'vosk/model-en-us.tar.gz' : `languages/model-${language}.tar.gz`,
    document.baseURI,
  ).href;

async function ask(language: Language, method = 'GET'): Promise<VoiceState> {
  const response = await fetch(`languages/${language}`, { method, body: method === 'POST' ? '{}' : undefined });
  if (!response.ok) throw new Error(`Languages: ${response.status}`);
  return response.json();
}

/** False only when the program says so. Without the program, a saved copy may still work. */
export const isVoiceMissing = async (language: Language) =>
  language !== 'en' &&
  (await ask(language).then(
    ({ state }) => state !== 'ready',
    () => false,
  ));

/** Null while it is not known, and when the voice needs no download. */
export function useVoiceDownload(language: Language) {
  const [voice, setVoice] = useState<VoiceState | null>(null);
  const isDownloading = voice?.state === 'downloading';

  useEffect(() => {
    setVoice(null);
    if (language === 'en') return;
    let current = true;
    ask(language).then((state) => current && setVoice(state), console.error);
    return () => {
      current = false;
    };
  }, [language]);

  useEffect(() => {
    if (!isDownloading) return;
    let current = true;
    const timer = setInterval(() => {
      ask(language).then((state) => current && setVoice(state), console.error);
    }, POLL_MS);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [isDownloading, language]);

  const download = useCallback(() => {
    ask(language, 'POST').then(setVoice, console.error);
  }, [language]);
  return { voice, download };
}
