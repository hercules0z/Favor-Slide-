import { useEffect, useRef, useState } from 'react';
import type { SavedDeck } from '../library/library';
import { SlideView } from '../pdf/SlideView';
import { useDeck } from '../pdf/useDeck';
import { t } from '../languages';

/** A look through the slides before the talk, above all after a PowerPoint conversion. */
export function DeckPreview({ saved, onClose }: { saved: SavedDeck; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [slide, setSlide] = useState(1);
  const { deck, problem } = useDeck(saved);
  useEffect(() => dialog.current?.showModal(), []);

  const move = (by: number) =>
    setSlide((now) => Math.min(saved.total, Math.max(1, now + by)));

  return (
    <dialog
      ref={dialog}
      className="preview"
      aria-label={t('Slides in {name}', { name: saved.name })}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') move(1);
        if (event.key === 'ArrowLeft') move(-1);
      }}
    >
      <div className="preview-slide">
        {deck ? <SlideView deck={deck} slide={slide} prepareNeighbours /> : <p>{problem ?? t('Opening…')}</p>}
      </div>
      <div className="preview-controls">
        <span>{t('Slide {n} of {total}', { n: slide, total: saved.total })}</span>
        <button type="button" className="button light" disabled={slide === 1} onClick={() => move(-1)}>
          {t('Back')}
        </button>
        <button
          type="button"
          className="button light"
          disabled={slide === saved.total}
          onClick={() => move(1)}
        >
          {t('Next')}
        </button>
        <button type="button" className="button dark" onClick={() => dialog.current?.close()}>
          {t('Close')}
        </button>
      </div>
    </dialog>
  );
}
