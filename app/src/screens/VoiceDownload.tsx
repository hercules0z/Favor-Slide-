import { t, type Language } from '../languages';
import { useVoiceDownload } from '../speech/voices';

const inMegabytes = (bytes: number) => Math.round(bytes / 1e6);

/** Offers the one download that voice commands in another language need. */
export function VoiceDownload({ language }: { language: Language }) {
  const { voice, download } = useVoiceDownload(language);
  if (!voice || voice.state === 'ready') return null;
  const size = inMegabytes(voice.size);
  return (
    <section className="voice-download" aria-label={t('Voice commands')}>
      {voice.state === 'downloading' ? (
        <>
          <p role="status">
            {t('Downloading voice commands: {done} of {size} MB', { done: inMegabytes(voice.done), size })}
          </p>
          <progress value={voice.done / voice.size} aria-label={t('Download')} />
        </>
      ) : (
        <>
          <p role={voice.state === 'failed' ? 'alert' : undefined}>
            {voice.state === 'failed'
              ? t('The download did not finish. Check your internet, then try again.')
              : t('To use your voice in this language, download it once ({size} MB). After that it works without internet.', { size })}
          </p>
          <button type="button" className="button dark" onClick={download}>
            {t('Download')}
          </button>
        </>
      )}
    </section>
  );
}
