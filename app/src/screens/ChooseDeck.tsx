import type { SavedDeck } from '../library/library';
import { countSlides } from './Home';
import { PowerPointOffer } from './PowerPointOffer';
import { t } from '../languages';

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
      <h1>{t('What are you presenting?')}</h1>
      {decks?.length === 0 && (
        <div className="no-decks">
          <p>{t('Upload a presentation first. Then it will show here.')}</p>
          <button type="button" className="button yellow" onClick={onSlides}>
            {t('Go to my slides')}
          </button>
        </div>
      )}
      <ul className="choose">
        {decks?.map((deck) => (
          <li key={deck.id}>
            <button type="button" aria-label={t('Present {name}', { name: deck.name })} onClick={() => onPresent(deck)}>
              <img src={deck.picture} alt="" />
              <strong>{deck.name}</strong>
              <span>{countSlides(deck)}</span>
            </button>
          </li>
        ))}
      </ul>
      <PowerPointOffer onPowerPoint={onPowerPoint} />
    </main>
  );
}
