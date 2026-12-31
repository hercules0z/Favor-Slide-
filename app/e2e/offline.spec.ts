import { spawn } from 'node:child_process';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const PORT = 4185;
const RECORDING = path.resolve('e2e/fixtures/hey-favor-next-slide.wav');

test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      // Chrome plays this recording, again and again, as the microphone.
      `--use-file-for-fake-audio-capture=${RECORDING}`,
    ],
  },
});

test('with the server gone, the app opens, hears a real voice and moves the slide', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const server = spawn('node', ['scripts/serve.mjs', String(PORT), '--no-converter']);
  try {
    const app = `http://localhost:${PORT}/`;
    await expect(async () => void (await page.goto(app))).toPass({ timeout: 10_000 });
    await expect(page.getByText('Ready to use without internet')).toBeVisible({ timeout: 40_000 });
    await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
    await expect(page.getByText('6 slides, PDF')).toBeVisible();

    const stopped = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await stopped;
    await expect(page.request.get(app)).rejects.toThrow();

    await page.reload();
    await page.evaluate(() =>
      localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true })),
    );
    await page.reload();
    const popup = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Present Network security basics' }).click();
    const projector = await popup;
    await expect(projector.locator('canvas[data-slide="1"]')).toBeVisible();

    await page.getByRole('button', { name: 'Turn on microphone' }).click();
    await expect(page.getByRole('heading', { name: 'Say “Hey Favor”' })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('status')).toContainText('Moved to slide 2', { timeout: 20_000 });
    await expect(page.getByRole('status')).toContainText('hey favor next');
    await expect(projector.locator('canvas[data-slide="2"]')).toBeVisible();

    // Watching for hand signs also works without the server, and does not stop the listening.
    await page.getByRole('button', { name: 'Turn on camera' }).click();
    await expect(page.getByText('No hand seen. Hold it up closer, with light on it.')).toBeVisible({ timeout: 30_000 });
    const slide = async () => Number(/\d+/.exec(await page.locator('.moves h2').innerText())![0]);
    const before = await slide();
    if (before < 6) await expect.poll(slide, { timeout: 30_000 }).toBeGreaterThan(before);
  } finally {
    server.kill();
  }
});
