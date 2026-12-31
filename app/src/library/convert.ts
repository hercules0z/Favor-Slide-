import { DeckError } from '../pdf/deck';
import { t } from '../languages';

/**
 * Where the PowerPoint converter is. By default it runs beside the app, on the
 * same computer. Set VITE_CONVERTER_URL when building to use one elsewhere.
 */
const CONVERTER_URL: string = import.meta.env.VITE_CONVERTER_URL ?? 'api/convert';

const converterHost = new URL(CONVERTER_URL, document.baseURI).hostname;

/** False when PowerPoint files leave this laptop to be converted. */
export const isConverterLocal = ['localhost', '127.0.0.1', '[::1]'].includes(converterHost);

export const isPowerPoint = (fileName: string) => /\.pptx$/i.test(fileName);

const NOT_REACHED =
  'The PowerPoint converter cannot be reached. Save the file as PDF from PowerPoint and upload that, or try again later.';

export async function convertPowerPoint(file: File): Promise<{ pdf: Blob; notes: string[] }> {
  const body = new FormData();
  body.append('file', file);
  let response: Response;
  try {
    response = await fetch(new URL(CONVERTER_URL, document.baseURI), { method: 'POST', body });
  } catch {
    throw new DeckError(t(NOT_REACHED));
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new DeckError(t(NOT_REACHED));
  }
  const answer: { pdf?: string; notes?: string[]; detail?: unknown } = await response.json();
  if (!response.ok || !answer.pdf) {
    const reason = typeof answer.detail === 'string' ? t(answer.detail) : t('It could not be converted.');
    throw new DeckError(`${file.name}: ${reason}`);
  }
  const pdf = await (await fetch(`data:application/pdf;base64,${answer.pdf}`)).blob();
  return { pdf, notes: answer.notes ?? [] };
}
