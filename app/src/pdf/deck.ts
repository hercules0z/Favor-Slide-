// The "legacy" build also runs on older versions of Chrome.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { SlideText } from '../core/topicSearch';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { t } from '../languages';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const asset = (folder: string) => new URL(`pdfjs/${folder}/`, document.baseURI).href;

/** Slides kept drawn in memory. Enough for the current one and its neighbours. */
const KEEP_DRAWN = 8;

/** An error whose message is ready to show to the presenter. */
export class DeckError extends Error {}

/** One opened presentation. */
export class Deck {
  private readonly drawn = new Map<string, Promise<HTMLCanvasElement>>();

  private constructor(
    readonly file: Blob,
    private readonly pdf: pdfjs.PDFDocumentProxy,
  ) {}

  get total(): number {
    return this.pdf.numPages;
  }

  static async open(file: Blob, fileName: string): Promise<Deck> {
    try {
      const pdf = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        cMapUrl: asset('cmaps'),
        cMapPacked: true,
        standardFontDataUrl: asset('standard_fonts'),
        wasmUrl: asset('wasm'),
        iccUrl: asset('iccs'),
      }).promise;
      return new Deck(file, pdf);
    } catch (error) {
      console.error(error);
      const locked = error instanceof Error && error.name === 'PasswordException';
      throw new DeckError(
        locked
          ? t('{name} has a password. Save a copy without one, then upload that.', { name: fileName })
          : t('{name} could not be opened. Check that it is a PDF and try again.', { name: fileName }),
      );
    }
  }

  /** The words on every slide, for finding a slide by its topic. */
  async readText(): Promise<SlideText[]> {
    const texts: SlideText[] = [];
    for (let slide = 1; slide <= this.total; slide++) {
      const { items } = await (await this.pdf.getPage(slide)).getTextContent();
      const pieces = items.flatMap((item) => ('str' in item && item.str.trim() ? [item] : []));
      // A PDF does not say which words are the title. It is nearly always the largest.
      const largest = Math.max(0, ...pieces.map((piece) => piece.height));
      const isTitle = (height: number) => height >= largest * 0.95;
      texts.push({
        title: pieces.filter(({ height }) => isTitle(height)).map(({ str }) => str).join(' ').trim(),
        text: pieces.map(({ str }) => str).join(' '),
      });
    }
    return texts;
  }

  /** Frees the memory. The deck cannot be used after this. */
  close(): Promise<void> {
    this.drawn.clear();
    return this.pdf.loadingTask.destroy();
  }

  /** Draws a slide as large as fits in the box, in real screen pixels. */
  draw(slide: number, boxWidth: number, boxHeight: number): Promise<HTMLCanvasElement> {
    const key = `${slide}@${boxWidth}x${boxHeight}`;
    const existing = this.drawn.get(key);
    if (existing) {
      // Move to the end, so the least recently used is dropped first.
      this.drawn.delete(key);
      this.drawn.set(key, existing);
      return existing;
    }
    const drawing = this.render(slide, boxWidth, boxHeight);
    this.drawn.set(key, drawing);
    drawing.catch(() => this.drawn.delete(key));
    for (const old of this.drawn.keys()) {
      if (this.drawn.size <= KEEP_DRAWN) break;
      this.drawn.delete(old);
    }
    return drawing;
  }

  private async render(slide: number, boxWidth: number, boxHeight: number) {
    const page = await this.pdf.getPage(slide);
    const natural = page.getViewport({ scale: 1 });
    const scale = Math.min(boxWidth / natural.width, boxHeight / natural.height);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    await page.render({ canvas, viewport }).promise;
    return canvas;
  }
}
