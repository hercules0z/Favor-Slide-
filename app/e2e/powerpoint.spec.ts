import { expect, test } from '@playwright/test';

// Needs PowerPoint open with a presentation, so it runs only when asked:
//   $env:FAVOR_POWERPOINT = '1'; npx playwright test powerpoint
test.skip(!process.env.FAVOR_POWERPOINT, 'PowerPoint is not open for the test');

test('PowerPoint is moved from the app', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true })),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Present in PowerPoint' }).click();
  await expect(page.getByRole('status')).toContainText('Ready:', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Start the show' }).click();
  await expect(page.getByRole('heading', { name: 'Slide 1 of 6' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Ask who has had an account hacked')).toBeVisible();

  const heard = page.getByRole('status');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(heard).toContainText('Moved to slide 2');
  await page.keyboard.press('ArrowRight');
  await expect(heard).toContainText('Next step on slide 2');
  await page.getByLabel('Find a slide by its words').fill('firewalls');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(heard).toContainText('Found it on slide 4');
  await expect(page.getByRole('heading', { name: 'Slide 4 of 6' })).toBeVisible();
  await expect(page.locator('.current-slide img')).toHaveJSProperty('naturalWidth', 1280);
  await page.screenshot({ path: 'test-results/powerpoint.png', fullPage: true });
  await page.getByRole('button', { name: 'End show' }).click();
  await expect(page.getByRole('heading', { name: 'Upload your slides' })).toBeVisible();
});
