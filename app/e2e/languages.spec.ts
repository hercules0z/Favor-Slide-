import { spawn, type ChildProcess } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect, test, type Page } from '@playwright/test';

const PORT = 4531;
const VOICES_PORT = 4532;
// Made by scripts/pack-voice.py, or left by a download in the app. Too large for the repository.
const VOICE = '.voices/model-fr.tar.gz';
const SAMPLE = 'samples/Network security basics.pdf';

const picker = (page: Page) => page.locator('select.language');

test('Arabic turns the app around, and English brings it back', async ({ page }) => {
  await page.goto('/');
  await picker(page).selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('button', { name: 'اختر ملفًا' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'اختر ملفًا' })).toBeVisible();
  await picker(page).selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('button', { name: 'Choose a file' })).toBeVisible();
});

for (const language of ['fr', 'es', 'de', 'ar']) {
  test(`nothing sticks out of the screens in ${language}`, async ({ page }) => {
    const isInside = async () =>
      expect(
        await page.evaluate(() =>
          [...document.querySelectorAll('button, input, select, h1, h2, p')]
            .filter((element) => {
              const { left, right, width } = element.getBoundingClientRect();
              return width > 0 && (left < -1 || right > innerWidth + 1);
            })
            .map((element) => element.textContent),
        ),
      ).toEqual([]);
    await page.addInitScript(() => {
      localStorage['favor-slides-settings'] ??= JSON.stringify({ voiceChecked: true });
    });
    await page.goto('/');
    await picker(page).selectOption(language);
    await page.locator('input[type=file]').first().setInputFiles(SAMPLE);
    await expect(page.getByText('Network security basics').first()).toBeVisible();
    for (const tab of [0, 1, 2, 3]) {
      await page.locator('header nav button').nth(tab).click();
      await isInside();
    }
    await page.locator('main button').first().click();
    await expect(page.locator('.back-next')).toBeVisible();
    await isInside();
    // Long words must not push the last button past its column.
    const [buttons, numbers] = await Promise.all(
      ['.back-next', '.slide-numbers'].map((name) =>
        page.locator(name).evaluate((element) => [element.scrollWidth, element.clientWidth]),
      ),
    );
    expect(buttons[0]).toBeLessThanOrEqual(buttons[1]);
    expect(numbers[0]).toBeLessThanOrEqual(numbers[1]);
  });
}

test('the phone speaks the language of the laptop', async ({ page, browser }) => {
  await page.addInitScript(() => {
    localStorage['favor-slides-settings'] ??= JSON.stringify({ voiceChecked: true });
  });
  await page.goto('/');
  await picker(page).selectOption('ar');
  await page.locator('input[type=file]').first().setInputFiles(SAMPLE);
  await page.getByRole('button', { name: 'اعرض Network security basics' }).click();
  await page.getByRole('button', { name: 'توصيل هاتف' }).click();
  const url = (await page.locator('.qr').getAttribute('data-url'))!;
  const pocket = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
  });
  const phone = await pocket.newPage();
  await phone.goto(url);
  await expect(phone.locator('html')).toHaveAttribute('dir', 'rtl', { timeout: 15_000 });
  await phone.getByRole('button', { name: /^التالي/ }).click();
  await expect(page.locator('.current-slide canvas[data-slide="2"]')).toBeVisible();
  await phone.screenshot({ path: 'test-results/phone-ar.png' });
  await pocket.close();
});

test.describe('the French voice', () => {
  test.skip(!existsSync(VOICE), `needs ${VOICE}`);
  test.setTimeout(90_000);
  let program: ChildProcess;
  let voices: Server;
  let folder: string;
  let isBroken = true;

  test.beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'favor-voices-'));
    voices = createServer(({ headers }, response) => {
      const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(headers.range ?? '')!.map(Number);
      if (isBroken) response.writeHead(500).end();
      else createReadStream(VOICE, { start, end }).pipe(response.writeHead(206));
    }).listen(VOICES_PORT);
    program = spawn(process.execPath, ['scripts/serve.mjs', String(PORT)], {
      env: { ...process.env, FAVOR_DATA: folder, FAVOR_VOICES: `http://localhost:${VOICES_PORT}/` },
      stdio: 'ignore',
    });
    await expect
      .poll(() => fetch(`http://localhost:${PORT}`).then(({ ok }) => ok, () => false), { timeout: 15_000 })
      .toBe(true);
  });

  test.afterAll(async () => {
    program.kill();
    voices.close();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  });

  test('downloads once, then moves the slides', async () => {
    const browser = await chromium.launch({
      channel: 'chrome',
      args: [
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        `--use-file-for-fake-audio-capture=${path.resolve('e2e/fixtures/dis-favor-diapo-suivante.wav')}`,
      ],
    });
    const page = await browser.newPage();
    await page.addInitScript(() => {
      localStorage['favor-slides-settings'] ??= JSON.stringify({ voiceChecked: true });
    });
    await page.goto(`http://localhost:${PORT}/`);
    await picker(page).selectOption('fr');

    // Without the voice, the microphone says what to do.
    await page.getByRole('button', { name: 'Test de la voix' }).click();
    await page.getByRole('button', { name: 'Activer le microphone' }).click();
    await expect(page.getByText('ne sont pas encore sur cet ordinateur')).toBeVisible();

    const banner = page.getByRole('region', { name: 'Commandes vocales' });
    await banner.getByRole('button', { name: 'Télécharger' }).click();
    // The program tries each part a few times before it gives up.
    await expect(banner.getByRole('alert')).toContainText('n’est pas allé au bout', { timeout: 20_000 });
    isBroken = false;
    await banner.getByRole('button', { name: 'Télécharger' }).click();
    await expect(banner).toBeHidden({ timeout: 30_000 });

    await page.getByRole('button', { name: 'Mes diapositives' }).click();
    await page.locator('input[type=file]').first().setInputFiles(SAMPLE);
    await page.getByRole('button', { name: 'Présenter Network security basics' }).click();
    await page.getByRole('button', { name: 'Activer le microphone' }).click();
    await expect(page.getByText('Passé à la diapositive 2')).toBeVisible({ timeout: 40_000 });

    // The download stays for the next time.
    await page.goto(`http://localhost:${PORT}/`);
    await expect(page.getByRole('button', { name: 'Choisir un fichier' })).toBeVisible();
    await expect(banner).toBeHidden();
    await browser.close();
  });
});
