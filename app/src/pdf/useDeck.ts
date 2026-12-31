import { useEffect, useState } from 'react';
import { Deck, DeckError } from './deck';
import { t } from '../languages';

/** Opens a saved presentation for as long as a screen needs it. */
export function useDeck({ file, name }: { file: Blob; name: string }) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const opening = Deck.open(file, name);
    opening.then(
      (opened) => {
        if (current) setDeck(opened);
      },
      (error) => {
        if (current) {
          setProblem(error instanceof DeckError ? error.message : t('{name} could not be opened.', { name }));
        }
      },
    );
    return () => {
      current = false;
      setDeck(null);
      opening.then((opened) => opened.close()).catch(() => {});
    };
  }, [file, name]);

  return { deck, problem };
}
