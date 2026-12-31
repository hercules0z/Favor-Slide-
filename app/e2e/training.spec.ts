import path from 'node:path';
import { expect, test } from '@playwright/test';

test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      // A computer voice that says "Hay papa, next light", again and again.
      `--use-file-for-fake-audio-capture=${path.resolve('e2e/fixtures/hey-papa-next-light.wav')}`,
    ],
  },
});

test('after the training, Favor understands a voice it did not understand', async ({ page }) => {
  test.setTimeout(90_000);
  await page.addInitScript(() => {
    if (!localStorage['favor-slides-settings']) {
      localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true }));
    }
  });
  await page.goto('/');
  await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
  await expect(page.getByText('6 slides, PDF')).toBeVisible();

  await page.getByRole('button', { name: 'Train my voice' }).click();
  await page.getByRole('button', { name: 'Start training' }).click();
  await expect(page.getByText('Favor is learning')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: 'test-results/train.png', fullPage: true });
  // Three tries, then the next command.
  await expect(page.getByRole('heading', { name: '“Hey Favor, go back”' })).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole('button', { name: 'Finish now' }).click();
  await expect(page.getByRole('heading', { name: 'Favor knows your voice better' })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('status')).toContainText('understood 0 of your 3 tries');
  await expect(page.getByText(/^Try \d$/)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/trained.png', fullPage: true });

  // Nothing but words is stored, and it is still there after a reload.
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Present', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What are you presenting?' })).toBeVisible();
  await page.screenshot({ path: 'test-results/choose.png', fullPage: true });
  await page.getByRole('button', { name: 'Present Network security basics' }).click();
  await page.getByRole('button', { name: 'Turn on microphone' }).click();
  await expect(page.getByRole('status')).toContainText('Moved to slide 2', { timeout: 30_000 });
});
