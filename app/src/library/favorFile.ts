import { DeckError } from '../pdf/deck';
import type { SavedDeck } from './library';
import { t } from '../languages';

/**
 * A .favor file moves a prepared presentation to another laptop. It holds:
 * the mark below, the length of the details (4 bytes), the details as JSON, the PDF.
 */
const MARK = 'FAVOR-SLIDES-1\n';

type Details = Pick<SavedDeck, 'name' | 'from' | 'notes'>;

export const isFavorFile = (fileName: string) => /\.favor$/i.test(fileName);

export function packDeck({ name, from, notes, file }: SavedDeck): Blob {
  const details: Details = { name, from, notes };
  const json = new TextEncoder().encode(JSON.stringify(details));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.length);
  return new Blob([MARK, length.buffer, json, file], { type: 'application/octet-stream' });
}

export async function unpackDeck(file: File): Promise<Details & { pdf: Blob }> {
  try {
    const start = MARK.length + 4;
    if ((await file.slice(0, MARK.length).text()) !== MARK) throw new Error('No mark');
    const length = new DataView(await file.slice(MARK.length, start).arrayBuffer()).getUint32(0);
    const details = JSON.parse(await file.slice(start, start + length).text());
    // The file may come from anywhere, so take only what has the right shape.
    return {
      name: String(details.name).slice(0, 200),
      from: details.from === 'PowerPoint' ? 'PowerPoint' : 'PDF',
      notes: Array.isArray(details.notes) ? details.notes.map(String) : [],
      pdf: file.slice(start + length, file.size, 'application/pdf'),
    };
  } catch (error) {
    throw new DeckError(t('{name} is damaged or is not a Favor Slides file.', { name: file.name }), { cause: error });
  }
}

export function downloadDeck(deck: SavedDeck): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(packDeck(deck));
  link.download = `${deck.name.replace(/[<>:"/\\|?*]/g, '-')}.favor`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
