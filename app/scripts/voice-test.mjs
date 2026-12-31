// Scores the offline speech engine on recordings.
// Usage: npm run voice-test -- "C:\path\to\recordings" [en|fr|es|de|ar]
// Another language must be downloaded first, in the app started with "npm start".
//
// The folder needs a labels.csv with one line for each recording:
//   file,what was said after the wake phrase
//   ama-01.wav,next slide
//   ama-02.wav,none          <- normal speech, where nothing should happen
//
// To test searching ("find firewalls"), add slides.txt with the words of the slides.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { createLanguages } from './languages.mjs';

const [, , folder, language = 'en'] = process.argv;
if (!folder) {
  console.error('Give the folder with the recordings and labels.csv.');
  process.exit(1);
}
const rows = (await readFile(path.join(folder, 'labels.csv'), 'utf8'))
  .split(/\r?\n/)
  .filter((line) => line.trim() && !/^file\s*,/i.test(line))
  .map((line) => {
    const comma = line.indexOf(',');
    return { file: line.slice(0, comma).trim(), said: line.slice(comma + 1).trim() };
  });

const root = fileURLToPath(new URL('..', import.meta.url));
// Its own cache folder, so it can run beside the development version and other languages.
const server = await createServer({
  root,
  cacheDir: `node_modules/.vite-voice-test-${language}`,
  server: { port: 5199, hmr: false, bypassLock: true },
  logLevel: 'error',
  plugins: [
    {
      name: 'voices',
      configureServer({ middlewares }) {
        const answer = createLanguages();
        middlewares.use('/languages', (request, response) => answer(request, response, request.url.slice(1)));
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' });
let right = 0;
let commands = 0;
let mistakes = 0;
let normal = 0;
try {
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls.local[0]}voice-test.html`);
  await page.waitForFunction('window.testRecording');
  const slides = await readFile(path.join(folder, 'slides.txt'), 'utf8').catch(() => '');
  await page.evaluate((lines) => window.prepare(...lines), [
    slides.split(/\r?\n/).filter(Boolean),
    language,
  ]);
  for (const [i, { file, said }] of rows.entries()) {
    if (i % 10 === 0) console.log(`Recording ${i + 1} of ${rows.length}`);
    const sound = (await readFile(path.join(folder, file))).toString('base64');
    const { expected, got, heard } = await page.evaluate(
      ([sound, said]) => window.testRecording(sound, said),
      [sound, said],
    );
    const passed = JSON.stringify(got) === JSON.stringify(expected);
    if (expected.length) {
      commands++;
      if (passed) right++;
    } else {
      normal++;
      if (!passed) mistakes++;
    }
    if (!passed) console.log(`WRONG  ${file}  said: ${said}  heard: ${heard || '(nothing)'}`);
  }
} finally {
  await browser.close();
  await server.close();
}
const percent = commands ? ((right / commands) * 100).toFixed(1) : '-';
console.log(`\nCommands heard correctly: ${right} of ${commands} (${percent}%). Target: 95%.`);
console.log(`Normal speech that moved a slide: ${mistakes} of ${normal} recordings.`);
process.exit(0);
