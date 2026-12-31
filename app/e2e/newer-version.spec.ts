import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { expect, test } from '@playwright/test';

const PORT = 4541;
const GITHUB_PORT = 4545;
const APP = `http://localhost:${PORT}/`;
const INSTALLER = 'https://github.com/hercules0z/Favor-Slide-/releases/latest/download/FavorSlides-Setup.exe';

test.describe.configure({ mode: 'serial' });

let github: Server;
let program: ChildProcess;
let isOnline: boolean;
let version: string;

test.beforeEach(() => {
  isOnline = true;
  version = '9.8.7';
});

test.beforeAll(async () => {
  github = createServer((request, response) => {
    if (!isOnline) request.socket.destroy();
    else if (request.url === '/latest') response.writeHead(302, { Location: `/download/v${version}/Setup.exe` }).end();
    else response.writeHead(200, { 'Content-Length': 181_203_988 }).end();
  }).listen(GITHUB_PORT);
  program = spawn(process.execPath, ['scripts/serve.mjs', String(PORT), '--no-converter'], {
    env: { ...process.env, FAVOR_UPDATES: `http://localhost:${GITHUB_PORT}/latest` },
    stdio: 'ignore',
  });
  await expect.poll(() => fetch(APP).then(({ ok }) => ok, () => false), { timeout: 15_000 }).toBe(true);
});

test.afterAll(() => {
  program.kill();
  github.close();
});

test('a newer version is offered, and "Not now" hides only that version', async ({ page }) => {
  await page.goto(APP);
  const notice = page.getByRole('region', { name: 'New version' });
  await expect(notice).toContainText('Favor Slides 9.8.7 is ready');
  await expect(notice.getByRole('link', { name: 'How to update' })).toHaveAttribute('href', /INSTALL\.md$/);
  await notice.getByRole('button', { name: 'Not now' }).click();
  await expect(notice).toBeHidden();

  const news = page.waitForResponse('**/updates');
  await page.reload();
  await news;
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(notice).toBeHidden();

  version = '9.9.0';
  await page.reload();
  await expect(notice).toContainText('Favor Slides 9.9.0 is ready');
});

test('"Not now" ends after a week', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage['favor-slides-settings'] = JSON.stringify({ updateLater: { version: '9.8.7', until: Date.now() - 1 } });
  });
  await page.goto(APP);
  await expect(page.getByRole('region', { name: 'New version' })).toBeVisible();
});

test('without internet nothing shows, until the internet comes back', async ({ page, context }) => {
  isOnline = false;
  const news = page.waitForResponse('**/updates');
  await page.goto(APP);
  expect(await (await news).json()).toMatchObject({ update: null, failed: true });
  await expect(page.locator('.update-notice')).toBeHidden();

  await context.setOffline(true);
  isOnline = true;
  await context.setOffline(false);
  await expect(page.locator('.update-notice')).toBeVisible();
});

test('the presenter can look for a newer version', async ({ page }) => {
  version = '0.0.1';
  await page.goto(APP);
  const line = page.locator('footer.version');
  const button = line.getByRole('button', { name: 'Check for updates' });
  await button.click();
  await expect(line).toContainText('You have the newest version.');
  isOnline = false;
  await button.click();
  await expect(line).toContainText('Could not check.');

  // Asking again also brings back a version that was put off.
  isOnline = true;
  version = '9.8.7';
  await button.click();
  const notice = page.locator('.update-notice');
  await notice.getByRole('button', { name: 'Not now' }).click();
  await expect(notice).toBeHidden();
  await button.click();
  await expect(notice).toBeVisible();
});

for (const language of ['en', 'fr', 'es', 'de', 'ar']) {
  test(`every step of an update fits, in ${language}`, async ({ browser }) => {
    const context = await browser.newContext({ userAgent: 'Chrome Electron/45', viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.addInitScript((id) => {
      localStorage['favor-slides-settings'] = JSON.stringify({ language: id });
    }, language);
    let progress: object = { state: 'idle' };
    const update = { version: '9.8.7', size: 190e6, installer: INSTALLER, guide: INSTALLER, parts: 3.4e6 };
    await page.route('**/updates', (route) => route.fulfill({ json: { current: '0.9.0', update } }));
    await page.route('**/updates/*', (route) => route.fulfill({ json: progress }));
    const steps = { offer: progress, collecting: { state: 'collecting', done: 1e6, size: 3.4e6 }, ready: { state: 'ready' }, failed: { state: 'failed' } };
    for (const [name, step] of Object.entries(steps)) {
      progress = step;
      await page.goto(APP);
      await expect(page.locator('.update-notice')).toBeVisible();
      for (const width of [1280, 420]) {
        await page.setViewportSize({ width, height: 860 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      }
      await page.locator('.update-notice').screenshot({ path: `test-results/step-${language}-${name}.png` });
    }
    await context.close();
  });
}

test('the notice never shows during a show', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage['favor-slides-settings'] = JSON.stringify({ voiceChecked: true });
  });
  await page.goto(APP);
  await expect(page.locator('.update-notice')).toBeVisible();
  await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await expect(page.getByRole('button', { name: 'End show' })).toBeVisible();
  await expect(page.locator('.update-notice')).toBeHidden();
});

for (const language of ['en', 'fr', 'es', 'de', 'ar']) {
  test(`the Windows app gives the installer and its size, in ${language}`, async ({ browser }) => {
    const context = await browser.newContext({ userAgent: 'Chrome Electron/45', viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    await page.addInitScript((id) => {
      localStorage['favor-slides-settings'] = JSON.stringify({ language: id });
    }, language);
    await page.goto(APP);
    const notice = page.locator('.update-notice');
    await expect(notice).toContainText('9.8.7');
    await expect(notice).toContainText('181');
    await expect(notice.getByRole('link')).toHaveAttribute('href', INSTALLER);
    for (const width of [1280, 420]) {
      await page.setViewportSize({ width, height: 860 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `test-results/update-${language}-${width}.png` });
    }
    await context.close();
  });
}
