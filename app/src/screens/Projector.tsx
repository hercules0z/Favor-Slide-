import { useEffect, useState } from 'react';
import type { Showing } from '../core/slideController';
import { Deck } from '../pdf/deck';
import { SlideView } from '../pdf/SlideView';
import { commandForKey, isKeyTaken } from '../show/keys';
import { Countdown } from './Countdown';
import { openLink, type ToPresenter, type ToProjector } from '../show/link';
import { t } from '../languages';

const SIGN_MS = 2500;

/** What the audience sees: the slide, and a small sign when a voice command works. */
export function Projector({ showId }: { showId: string }) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [message, setMessage] = useState(t('Waiting for the presenter’s laptop'));
  const [{ slide, black, countdownEnds }, setShowing] = useState<Showing>({
    slide: 1,
    black: false,
    countdownEnds: null,
  });
  /** The slide a voice command just opened. A new object restarts the sign. */
  const [sign, setSign] = useState<{ slide: number } | null>(null);
  const isFull = useFullScreen();

  useEffect(() => {
    const link = openLink(showId);
    const send = (data: ToPresenter) => link.postMessage(data);
    let current = true;

    link.onmessage = async ({ data }: MessageEvent<ToProjector>) => {
      if (data.type === 'show') {
        setShowing(data);
        // A black screen stays fully black.
        setSign(data.byVoice && !data.black ? { slide: data.slide } : null);
      } else if (data.type === 'deck') {
        try {
          const opened = await Deck.open(data.file, data.name);
          if (current) setDeck(opened);
        } catch {
          if (current) setMessage(t('The slides could not be opened here. Reload this window.'));
        }
      } else {
        setDeck(null);
        setMessage(t('The show has ended. You can close this window.'));
      }
    };

    // Clicking this window takes the keyboard from the laptop view, so pass keys on.
    const onKeyDown = (event: KeyboardEvent) => {
      if (isKeyTaken(event) || !commandForKey(event.key)) return;
      event.preventDefault();
      send({ type: 'key', key: event.key });
    };
    window.addEventListener('keydown', onKeyDown);
    send({ type: 'hello' });

    return () => {
      current = false;
      window.removeEventListener('keydown', onKeyDown);
      link.close();
    };
  }, [showId]);

  useEffect(() => {
    if (!sign) return;
    const timer = setTimeout(() => setSign(null), SIGN_MS);
    return () => clearTimeout(timer);
  }, [sign]);

  return (
    <main
      className={isFull ? 'projector full' : 'projector'}
      onClick={() => {
        if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      }}
    >
      {deck ? <SlideView deck={deck} slide={slide} prepareNeighbours /> : <p>{message}</p>}
      {black && <div className="black-screen" />}
      {deck && <Countdown ends={countdownEnds} />}
      {sign && (
        <div className="sign">
          <svg width="26" height="22" viewBox="0 0 26 22" aria-hidden="true" fill="currentColor">
            <rect x="0" y="7" width="4" height="8" rx="2" />
            <rect x="7" y="2" width="4" height="18" rx="2" />
            <rect x="14" y="0" width="4" height="22" rx="2" />
            <rect x="21" y="6" width="4" height="10" rx="2" />
          </svg>
          {t('Slide {n}', { n: sign.slide })}
        </div>
      )}
      {deck && !isFull && (
        <div className="full-screen-hint">
          {t('Move this window to the projector, then click to fill the screen')}
        </div>
      )}
    </main>
  );
}

function useFullScreen(): boolean {
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const update = () => setIsFull(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  return isFull;
}
