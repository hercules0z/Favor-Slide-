import { Deck, DeckError } from '../pdf/deck';
import { convertPowerPoint, isPowerPoint } from './convert';
import { isFavorFile, unpackDeck } from './favorFile';
import { t } from '../languages';

/** A presentation kept on this laptop. */
export interface SavedDeck {
  id: string;
  name: string;
  from: 'PDF' | 'PowerPoint';
  /** Always a PDF, also when it came from PowerPoint. */
  file: Blob;
  total: number;
  /** One for each slide. Empty when the file has no notes. */
  notes: string[];
  /** A small picture of the first slide, so the list needs no PDF work. */
  picture: string;
  addedAt: number;
}

const STORE = 'decks';

function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('favor-slides', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openStore();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      // Wait for the whole transaction: only then is the file really on the disk.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function listDecks(): Promise<SavedDeck[]> {
  const decks = await withStore<SavedDeck[]>('readonly', (store) => store.getAll());
  return decks.sort((a, b) => b.addedAt - a.addedAt);
}

export async function saveDeck(deck: SavedDeck): Promise<void> {
  await withStore('readwrite', (store) => store.put(deck));
  // Asks the browser not to clear the slides when the disk is nearly full.
  await navigator.storage?.persist?.();
}

export async function removeDeck(id: string): Promise<void> {
  await withStore('readwrite', (store) => store.delete(id));
}

/** Reads an uploaded file and makes it ready to save and present. */
export async function prepareDeck(file: File): Promise<SavedDeck> {
  if (/\.(ppt|odp|key)$/i.test(file.name)) {
    throw new DeckError(
      t('{name} is an older or different format. Save it as .pptx or PDF, then upload that.', { name: file.name }),
    );
  }
  const { pdf, notes, name, from } = await readFile(file);
  const deck = await Deck.open(pdf, file.name);
  const picture = await deck.draw(1, 224, 128);
  const saved: SavedDeck = {
    id: crypto.randomUUID(),
    name,
    from,
    // A plain copy: a File can point at the original, which may move or change.
    file: new Blob([await pdf.arrayBuffer()], { type: 'application/pdf' }),
    total: deck.total,
    notes,
    picture: picture.toDataURL(),
    addedAt: Date.now(),
  };
  void deck.close();
  return saved;
}

async function readFile(
  file: File,
): Promise<Pick<SavedDeck, 'name' | 'from' | 'notes'> & { pdf: Blob }> {
  if (isFavorFile(file.name)) return unpackDeck(file);
  const name = file.name.replace(/\.(pdf|pptx)$/i, '');
  if (isPowerPoint(file.name)) {
    return { name, from: 'PowerPoint', ...(await convertPowerPoint(file)) };
  }
  return { name, from: 'PDF', pdf: file, notes: [] };
}
