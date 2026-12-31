import path from 'node:path';
import { expect, test } from '@playwright/test';

test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${path.resolve('e2e/fixtures/hey-favor-next-slide.wav')}`,
    ],
  },
});

test('a phone is a remote, and its microphone moves the slides', async ({ page, browser }) => {
  test.setTimeout(80_000);
  await page.addInitScript(() =>
    localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true })),
  );
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await page.getByRole('button', { name: 'Connect a phone' }).click();
  const url = (await page.locator('.qr').getAttribute('data-url'))!;
  await page.screenshot({ path: 'test-results/phone-invite.png', fullPage: true });
  const current = (slide: number) =>
    page.locator(`.current-slide canvas[data-slide="${slide}"]`);

  // The door to the network shows nothing without the secret from the code.
  const door = new URL(url).origin;
  const stranger = await browser.newContext({ ignoreHTTPSErrors: true });
  expect((await stranger.request.post(`${door}/send?secret=wrong`, { data: {} })).status()).toBe(403);
  expect((await stranger.request.get(`${door}/index.html`)).status()).toBe(403);
  // Another website cannot open the door through the presenter's browser.
  const foreign = await stranger.request.post('/phone-link/open', {
    headers: { origin: 'https://example.com' },
  });
  expect(foreign.status()).toBe(403);
  await stranger.close();

  const pocket = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
  });
  const phone = await pocket.newPage();
  await phone.goto(url);
  await expect(phone.getByText('Connected. Slide 1 of 6')).toBeVisible();
  await expect(page.getByText('Your phone is connected')).toBeVisible();

  await phone.getByRole('button', { name: 'Next' }).click();
  await expect(current(2)).toBeVisible();
  await expect(phone.getByText('Slide 2 of 6')).toBeVisible();
  await phone.getByRole('button', { name: 'Black screen' }).click();
  await phone.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('status')).toContainText('Back on slide 2');

  // The laptop's own microphone stays off. Only the phone hears the recording.
  await phone.getByRole('button', { name: 'Use microphone' }).click();
  await expect(page.getByText('Your phone is the microphone')).toBeVisible({ timeout: 20_000 });
  await expect(phone.getByRole('status')).toContainText('hey favor next', { timeout: 30_000 });
  await expect(phone.getByRole('status')).toContainText('Moved to slide 3');
  await phone.screenshot({ path: 'test-results/phone.png' });
  await expect(current(3)).toBeVisible();

  await phone.getByRole('button', { name: 'Mute Favor' }).click();
  await expect(page.getByRole('heading', { name: 'Microphone is off' })).toBeVisible();

  await phone.reload();
  await expect(phone.getByText(/Connected. Slide \d of 6/)).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect phone' }).click();
  await expect(phone.getByText('This phone is not connected')).toBeVisible();
  await expect(phone.request.get(url)).rejects.toThrow();
  await pocket.close();
});
