import { useEffect, useRef, useState } from 'react';
import { SlideController } from '../core/slideController';
import type { SlideText } from '../core/topicSearch';
import type { SavedDeck } from '../library/library';
import type { Deck } from '../pdf/deck';
import { SlideView } from '../pdf/SlideView';
import { useDeck } from '../pdf/useDeck';
import { useProjector } from '../show/useProjector';
import { ShowView } from './ShowView';
import { t } from '../languages';

interface Props {
  saved: SavedDeck;
  onEnd(): void;
}

/** Presents a saved presentation, with a clean window for the projector. */
export function Presenter({ saved, onEnd }: Props) {
  const { deck, problem } = useDeck(saved);
  const [texts, setTexts] = useState<SlideText[] | null>(null);

  useEffect(() => {
    if (!deck) return;
    let current = true;
    deck.readText().then(
      (read) => current && setTexts(read),
      (error) => {
        // The show can go on without topic search.
        console.error(error);
        if (current) setTexts([]);
      },
    );
    return () => {
      current = false;
    };
  }, [deck]);

  if (deck && texts) return <DeckShow deck={deck} texts={texts} saved={saved} onEnd={onEnd} />;
  return (
    <div className="presenter">
      <p>{problem ?? t('Opening your slides…')}</p>
      {problem && (
        <button type="button" className="button white" onClick={onEnd}>
          {t('Back to my slides')}
        </button>
      )}
    </div>
  );
}

function DeckShow({ deck, texts, saved, onEnd }: Props & { deck: Deck; texts: SlideText[] }) {
  const [controller] = useState(() => new SlideController(deck.total));
  const onKey = useRef<((key: string) => void) | null>(null);
  const projector = useProjector(deck, saved.name, controller, (key) => onKey.current?.(key));

  // The Present button opened this screen, so the browser still allows a new window.
  // Wait for this screen to be drawn first: opening a window earlier stops Chrome from
  // measuring the slide area, and the slide stays blank.
  const { open: openProjector } = projector;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(openProjector);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [openProjector]);

  return (
    <ShowView
      name={saved.name}
      notes={saved.notes}
      texts={texts}
      control={controller}
      keyFromElsewhere={onKey}
      renderSlide={(slide, isCurrent) => (
        <SlideView deck={deck} slide={slide} prepareNeighbours={isCurrent} />
      )}
      onChanged={(byVoice) =>
        projector.send({ type: 'show', ...controller.getShowing(), byVoice })
      }
      onEnd={() => {
        projector.end();
        onEnd();
      }}
    >
      {projector.state !== 'open' && (
        <section className="panel">
          <h2>{t('Projector')}</h2>
          <p>
            {projector.state === 'blocked'
              ? t('The browser blocked the projector window. Open it here.')
              : t('The projector window is closed.')}
          </p>
          <button type="button" className="button white" onClick={projector.open}>
            {t('Open projector window')}
          </button>
        </section>
      )}
    </ShowView>
  );
}
