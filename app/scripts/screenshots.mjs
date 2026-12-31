// Takes the pictures for the guides again: npm run screenshots (after npm run build)
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve } from './serve.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));
const pictures = path.join(app, '..', 'docs', 'screenshots');
mkdirSync(pictures, { recursive: true });
const PORT = 4621;

await serve(PORT, { withConverter: false });
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${path.join(app, 'e2e/fixtures/hey-favor-next-slide.wav')}`,
  ],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 860 },
  deviceScaleFactor: 1.5,
  ignoreHTTPSErrors: true,
});
const page = await context.newPage();
const take = async (name, of = page) => {
  // Clicking a button lower on the page scrolls to it.
  await of.evaluate(() => scrollTo(0, 0));
  await of.screenshot({ path: path.join(pictures, `${name}.png`) });
};
const openTab = (name) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

await page.addInitScript(() => {
  localStorage['favor-slides-settings'] ??= JSON.stringify({ voiceChecked: true });
});
await page.goto(`http://localhost:${PORT}/`);
await page.getByLabel('Presentation file').setInputFiles(path.join(app, 'samples/Network security basics.pdf'));
await page.getByText('6 slides, PDF').waitFor();
await page.getByText('Ready to use without internet').waitFor({ timeout: 60_000 });
await take('my-slides');

for (const [tab, start, name] of [
  ['Voice check', 'Turn on microphone', 'voice-check'],
  ['Train my voice', 'Start training', 'train-my-voice'],
]) {
  await openTab(tab);
  await page.getByRole('button', { name: start }).click();
  // The recording says "next slide" until the next command is asked.
  await page.getByRole('heading', { name: '“Hey Favor, go back”' }).waitFor({ timeout: 40_000 });
  await take(name);
}

await openTab('Present');
await take('present');
const popup = page.waitForEvent('popup');
await page.getByRole('button', { name: 'Present Network security basics' }).click();
const projector = await popup;
await projector.setViewportSize({ width: 1280, height: 720 });

await page.getByRole('button', { name: 'Connect a phone' }).click();
const phone = await context.newPage();
await phone.setViewportSize({ width: 390, height: 844 });
await phone.goto(await page.locator('.qr').getAttribute('data-url'));
await phone.getByRole('button', { name: 'Next' }).click();
await phone.getByRole('button', { name: 'Use microphone' }).click();
await phone.getByText('Moved to slide 4').waitFor({ timeout: 60_000 });
await take('phone', phone);
await page.bringToFront();
await take('presenting');
await projector.bringToFront();
await projector.locator('.projector').click();
await projector.locator('.projector.full').waitFor();
await take('projector', projector);

const arabic = await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 });
const other = await arabic.newPage();
await other.addInitScript(() => {
  localStorage['favor-slides-settings'] ??= JSON.stringify({ voiceChecked: true });
});
await other.goto(`http://localhost:${PORT}/`);
await other.locator('select.language').selectOption('ar');
await other.locator('input[type=file]').first().setInputFiles(path.join(app, 'samples/Network security basics.pdf'));
await other.getByRole('button', { name: 'اعرض Network security basics' }).click();
await other.locator('.next-slide canvas').waitFor();
await other.waitForTimeout(1000);
await take('arabic', other);

await browser.close();
process.exit(0);
