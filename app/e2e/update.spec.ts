import { cp, readFile, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
};

let folder: string;
let server: Server;
let app: string;

/** Serves a copy of the app that the test can change, as a new build does. */
test.beforeEach(async () => {
  folder = test.info().outputPath('dist');
  await cp('dist', folder, { recursive: true });
  // The speech model is large and plays no part here.
  await writeFile(path.join(folder, 'vosk/model-en-us.tar.gz'), 'model');
  server = createServer(async (request, response) => {
    const name = decodeURIComponent(new URL(request.url!, 'http://x').pathname);
    try {
      const file = path.join(folder, name === '/' ? 'index.html' : name);
      const body = await readFile(file);
      response.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  app = `http://localhost:${(server.address() as AddressInfo).port}/`;
});

test.afterEach(() => {
  server.closeAllConnections();
  server.close();
});

/** Every build has its own version in sw.js. */
async function release(version: string, html: string) {
  const sw = await readFile(path.join(folder, 'sw.js'), 'utf8');
  await writeFile(path.join(folder, 'index.html'), html);
  await writeFile(path.join(folder, 'sw.js'), sw.replace(/VERSION = "[^"]*"/, `VERSION = "${version}"`));
}

test('a window with an old version changes to the new one by itself', async ({ page }) => {
  const html = await readFile(path.join(folder, 'index.html'), 'utf8');
  const newWorker = await readFile(path.join(folder, 'sw.js'), 'utf8');
  // Before this rule, pages did not answer, and their worker did not ask.
  await release('old', '<h1>Old version</h1><script>navigator.serviceWorker.register("./sw.js")</script>');
  await page.goto(app);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Old version' })).toBeVisible();

  await writeFile(path.join(folder, 'index.html'), html);
  await writeFile(path.join(folder, 'sw.js'), newWorker);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Train my voice' })).toBeVisible({ timeout: 20_000 });
});

test('a new version waits until the show is over', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true })),
  );
  await page.goto(app);
  await expect(page.getByText('Ready to use without internet')).toBeVisible({ timeout: 20_000 });
  await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await popup;
  await page.getByRole('button', { name: 'Next', exact: true }).click();

  const html = await readFile(path.join(folder, 'index.html'), 'utf8');
  await release('new', html.replace('<title>Favor Slides', '<title>New version'));
  await page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));
  await expect
    .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting), { timeout: 15_000 })
    .toBe(true);
  // Longer than the time between two offers.
  await page.waitForTimeout(4000);
  await expect(page.getByRole('heading', { name: 'Slide 2 of 6' })).toBeVisible();

  await page.getByRole('button', { name: 'End show' }).click();
  await expect(page).toHaveTitle('New version', { timeout: 20_000 });
  await expect(page.getByText('6 slides, PDF')).toBeVisible();
});
