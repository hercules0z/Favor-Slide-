import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { COMMANDS, quotePhrase, SEARCH_EXAMPLE } from '../core/phrases';
import { isConverterLocal } from '../library/convert';
import { downloadDeck } from '../library/favorFile';
import { prepareDeck, removeDeck, saveDeck, type SavedDeck } from '../library/library';
import { holdUpdates } from '../offline';
import { DeckError } from '../pdf/deck';
import { useSettings } from '../settings';
import { DeckPreview } from './DeckPreview';
import { PowerPointOffer } from './PowerPointOffer';

interface Props {
  /** Null while they are being read. */
  decks: SavedDeck[] | null;
  setDecks: Dispatch<SetStateAction<SavedDeck[] | null>>;
  /** The saved presentations could not be read. */
  isUnreadable: boolean;
  onPowerPoint(): void;
  onPresent(deck: SavedDeck): void;
}

export function Home({ decks, setDecks, isUnreadable, onPowerPoint, onPresent }: Props) {
  const { wakePhrase } = useSettings();
  const input = useRef<HTMLInputElement>(null);
  const [previewing, setPreviewing] = useState<SavedDeck | null>(null);
  const [dragging, setDragging] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const addProblem = (problem: string) => setProblems((before) => [...before, problem]);

  // A file dropped beside the box must not replace the app in the window.
  useEffect(() => {
    const cancel = (event: DragEvent) => event.preventDefault();
    window.addEventListener('dragover', cancel);
    window.addEventListener('drop', cancel);
    return () => {
      window.removeEventListener('dragover', cancel);
      window.removeEventListener('drop', cancel);
    };
  }, []);

  useEffect(() => (opening ? holdUpdates() : undefined), [opening]);

  const addFiles = async (files: File[]) => {
    if (opening) return;
    setProblems([]);
    for (const file of files) {
      setOpening(file.name);
      try {
        const deck = await prepareDeck(file);
        setDecks((before) => [deck, ...(before ?? [])]);
        await saveDeck(deck).catch((error) => {
          console.error(error);
          addProblem(
            `${deck.name} is ready, but could not be saved. It will be gone when you close this page.`,
          );
        });
      } catch (error) {
        console.error(error);
        addProblem(
          error instanceof DeckError ? error.message : `${file.name} could not be opened.`,
        );
      }
    }
    setOpening(null);
  };

  const remove = async (deck: SavedDeck) => {
    if (!confirm(`Remove “${deck.name}” from this laptop? Your original file is not touched.`)) return;
    await removeDeck(deck.id);
    setDecks((before) => before?.filter(({ id }) => id !== deck.id) ?? null);
  };

  return (
    <div className="home">
      <main>
        <h1>Upload your slides. Then just talk.</h1>

        <div className="home-columns">
          <section
            className={dragging ? 'upload dragging' : 'upload'}
            onDragOver={() => setDragging(true)}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              setDragging(false);
              void addFiles([...event.dataTransfer.files]);
            }}
          >
            <UploadPicture />
            <div>
              <h2>Drop a presentation here</h2>
              <p>
                {isConverterLocal
                  ? 'PowerPoint or PDF. Your file stays on this laptop.'
                  : 'PDF files stay on this laptop. PowerPoint files are sent to our converter over a secure connection and deleted there straight after.'}
              </p>
            </div>
            <button
              type="button"
              className="button yellow"
              disabled={opening !== null}
              onClick={() => input.current?.click()}
            >
              {opening ? 'Preparing slides…' : 'Choose a file'}
            </button>
            <input
              ref={input}
              type="file"
              accept=".pdf,.pptx,.favor,application/pdf"
              multiple
              hidden
              aria-label="Presentation file"
              onChange={(event) => {
                void addFiles([...(event.target.files ?? [])]);
                // Lets the same file be chosen again.
                event.target.value = '';
              }}
            />
            <div role="alert" className="problems">
              {isUnreadable && (
                <p>Saved presentations could not be read. You can still upload and present.</p>
              )}
              {problems.map((problem, i) => (
                <p key={i}>{problem}</p>
              ))}
            </div>
          </section>

          <section className="decks">
            <h2>Ready to present</h2>
            {decks?.map((deck) => (
              <article key={deck.id}>
                <div className="thumb">
                  <img src={deck.picture} alt="" />
                </div>
                <div className="deck-name">
                  <h3>{deck.name}</h3>
                  <p>
                    {deck.total} {deck.total === 1 ? 'slide' : 'slides'}, {deck.from}
                  </p>
                  <div className="deck-links">
                    <button
                      type="button"
                      className="link"
                      aria-label={`Look through ${deck.name}`}
                      onClick={() => setPreviewing(deck)}
                    >
                      {deck.from === 'PowerPoint' ? 'Check the slides' : 'Look through'}
                    </button>
                    <button
                      type="button"
                      className="link"
                      aria-label={`Save ${deck.name} to a file`}
                      title="To open it in Favor Slides on another laptop"
                      onClick={() => downloadDeck(deck)}
                    >
                      Save to a file
                    </button>
                    <button
                      type="button"
                      className="link"
                      aria-label={`Remove ${deck.name}`}
                      onClick={() => void remove(deck)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  className="button light"
                  aria-label={`Present ${deck.name}`}
                  onClick={() => onPresent(deck)}
                >
                  Present
                </button>
              </article>
            ))}
            {decks?.length === 0 && (
              <p className="quiet">
                Your presentations will show here once you upload them. They are saved on this
                laptop.
              </p>
            )}
            <PowerPointOffer onPowerPoint={onPowerPoint} />
          </section>
        </div>

        <section>
          <h2>What you can say</h2>
          <ul className="phrases">
            {COMMANDS.map(({ say }) => (
              <li key={say}>{quotePhrase(wakePhrase, say)}</li>
            ))}
            <li>{quotePhrase(wakePhrase, SEARCH_EXAMPLE)}</li>
          </ul>
        </section>
      </main>
      {previewing && <DeckPreview saved={previewing} onClose={() => setPreviewing(null)} />}
    </div>
  );
}

const UploadPicture = () => (
  <svg width="230" height="128" viewBox="0 0 230 128" aria-hidden="true">
    <rect x="58" y="6" width="150" height="86" rx="6" fill="#34508C" transform="rotate(7 133 49)" />
    <rect x="36" y="16" width="150" height="86" rx="6" fill="#6E8DD0" transform="rotate(2 111 59)" />
    <rect x="10" y="28" width="150" height="86" rx="6" fill="#FFFFFF" />
    <rect x="24" y="44" width="72" height="10" rx="2" fill="#14264A" />
    <rect x="24" y="64" width="52" height="6" rx="2" fill="#B4C2DD" />
    <rect x="24" y="77" width="60" height="6" rx="2" fill="#B4C2DD" />
    <rect x="24" y="90" width="44" height="6" rx="2" fill="#B4C2DD" />
    <circle cx="126" cy="76" r="20" fill="#F7B92B" />
  </svg>
);
