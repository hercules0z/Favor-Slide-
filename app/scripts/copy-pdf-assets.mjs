// PDF.js needs these files to draw PDFs that do not carry their own fonts,
// or that use special image formats. We serve our own copy.
import { cp, mkdir } from 'node:fs/promises';

const from = new URL('../node_modules/pdfjs-dist/', import.meta.url);
const to = new URL('../public/pdfjs/', import.meta.url);

await mkdir(to, { recursive: true });
for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  await cp(new URL(folder, from), new URL(folder, to), { recursive: true });
}
