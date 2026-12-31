import type { SavedDeck } from '../library/library';
import { PowerPointOffer } from './PowerPointOffer';

interface Props {
  decks: SavedDeck[] | null;
  onSlides(): void;
  onPowerPoint(): void;
  onPresent(deck: SavedDeck): void;
}

/** The Present tab: choose what to present. */
export function ChooseDeck({ decks, onSlides, onPowerPoint, onPresent }: Props) {
  return (
    <main className="home">
      <h1>What are you presenting?</h1>
      {decks?.length === 0 && (
        <div className="no-decks">
          <p>Upload a presentation first. Then it will show here.</p>
          <button type="button" className="button yellow" onClick={onSlides}>
            Go to my slides
          </button>
        </div>
      )}
      <ul className="choose">
        {decks?.map((deck) => (
          <li key={deck.id}>
            <button type="button" aria-label={`Present ${deck.name}`} onClick={() => onPresent(deck)}>
              <img src={deck.picture} alt="" />
              <strong>{deck.name}</strong>
              <span>
                {deck.total} {deck.total === 1 ? 'slide' : 'slides'}, {deck.from}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <PowerPointOffer onPowerPoint={onPowerPoint} />
    </main>
  );
}
