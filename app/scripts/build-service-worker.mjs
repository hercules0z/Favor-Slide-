// Writes dist/sw.js with the list of files to keep for use without internet.
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const MODEL = 'vosk/model-en-us.tar.gz';
const dist = new URL('../dist/', import.meta.url);

const found = await readdir(fileURLToPath(dist), { recursive: true, withFileTypes: true });
const root = fileURLToPath(dist);
const files = found
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`.slice(root.length).replaceAll('\\', '/').replace(/^\//, ''))
  .filter((file) => file !== 'sw.js' && file !== MODEL)
  .sort();

const hash = createHash('sha256');
for (const file of files) hash.update(file).update(await readFile(new URL(encodeURI(file), dist)));

const template = await readFile(new URL('service-worker.js', import.meta.url), 'utf8');
await writeFile(
  new URL('sw.js', dist),
  template
    .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
    .replace('__FILES__', JSON.stringify(files))
    .replace("'__MODEL__'", JSON.stringify(MODEL)),
);
console.log(`Service worker keeps ${files.length} files and the speech model.`);
