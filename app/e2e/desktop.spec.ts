import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron, expect, test } from '@playwright/test';

// Tests the finished Windows app, as on a laptop with nothing else installed:
//   npm run build:desktop; $env:FAVOR_DESKTOP = '1'; npx playwright test desktop.spec
// FAVOR_DESKTOP can also be the path of an installed "Favor Slides.exe".
const asked = process.env.FAVOR_DESKTOP;
test.skip(!asked, 'The Windows app is tested only when asked');

const PORT = 4521;
const exe =
  asked && asked !== '1'
    ? asked
    : path.resolve('../windows-app/build/installer/win-unpacked/Favor Slides.exe');
const isUp = () => fetch(`http://localhost:${PORT}/`).then(() => true, () => false);
const converters = () =>
  execFileSync('tasklist', { encoding: 'utf8' }).split('favor-converter.exe').length - 1;

test('the Windows app works by itself, in its own windows', async () => {
  test.setTimeout(330_000);
  const convertersBefore = converters();
  const data = await mkdtemp(path.join(tmpdir(), 'favor é-'));
  const windows = process.env.WINDIR!;
  const env = {
    SystemRoot: windows,
    WINDIR: windows,
    SystemDrive: process.env.SystemDrive!,
    // No Node.js and no Python.
    PATH: `${windows}\\System32;${windows}`,
    TEMP: process.env.TEMP!,
    TMP: process.env.TEMP!,
    USERPROFILE: process.env.USERPROFILE!,
    APPDATA: process.env.APPDATA!,
    LOCALAPPDATA: process.env.LOCALAPPDATA!,
    FAVOR_PORT: String(PORT),
  };
  const args = [
    `--user-data-dir=${data}`,
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${path.resolve('e2e/fixtures/hey-favor-next-slide.wav')}`,
  ];
  const start = () => _electron.launch({ executablePath: exe, args, env, timeout: 60_000 });
  const ready = { app: 'favor-converter', libreoffice: true };

  let app = await start();
  try {
    let page = await app.firstWindow();
    await expect(page.getByLabel('Presentation file')).toBeAttached();

    // A second start shows the first window and ends.
    const second = spawn(exe, args, { env });
    await new Promise((resolve) => second.once('exit', resolve));
    expect(app.windows()).toHaveLength(1);

    await page.evaluate(() =>
      localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true })),
    );
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => fetch('api/health').then((r) => r.json()).catch(() => null)), { timeout: 30_000 })
      .toEqual(ready);
    await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pptx');
    await expect(page.getByText('6 slides, PowerPoint')).toBeVisible({ timeout: 60_000 });

    const opened = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Present Network security basics' }).click();
    const projector = await opened;
    await expect(projector.locator('.projector canvas[data-slide="1"]')).toBeVisible();
    await page.getByRole('button', { name: 'Connect a phone' }).click();
    await expect(page.locator('.qr')).toBeVisible();
    expect(existsSync(path.join(data, 'phone-link/certificate.json'))).toBe(true);
    await page.getByRole('button', { name: 'Turn on microphone' }).click();
    await expect(page.getByRole('status')).toContainText('Moved to slide 2', { timeout: 40_000 });
    await expect(projector.locator('.projector canvas[data-slide="2"]')).toBeVisible();
    const closed = projector.waitForEvent('close');
    await page.getByRole('button', { name: 'End show' }).click();
    await closed;

    // With a second screen, here a pretend one, the slides fill it by themselves.
    await app.evaluate(({ screen }) => {
      const laptop = screen.getPrimaryDisplay();
      screen.getAllDisplays = () => [laptop, { ...laptop, id: -1 }];
    });
    const filling = app.waitForEvent('window');
    await page.getByRole('button', { name: 'Present Network security basics' }).click();
    const full = await filling;
    await expect(full.locator('.projector.full')).toBeVisible();
    // The keyboard stays with the laptop.
    await expect.poll(() => page.evaluate(() => document.hasFocus())).toBe(true);
    await page.getByRole('button', { name: 'End show' }).click();

    // Saved presentations are there the next time.
    await app.close();
    await expect.poll(isUp).toBe(false);
    app = await start();
    page = await app.firstWindow();
    await expect(page.getByText('6 slides, PowerPoint')).toBeVisible();
    await page.getByRole('button', { name: 'Present in PowerPoint' }).click();
    await expect(page.getByRole('status')).toContainText('PowerPoint', { timeout: 15_000 });

    // The real download, from the real address.
    await page.reload();
    await page.locator('select.language').selectOption('es');
    await page.getByRole('button', { name: 'Descargar' }).click();
    await expect(page.locator('.voice-download')).toBeHidden({ timeout: 180_000 });
    expect(existsSync(path.join(data, 'voices/model-es.tar.gz'))).toBe(true);
  } finally {
    // Even after a crash, nothing keeps running. app.process() is only the shell around it.
    process.kill(await app.evaluate(() => process.pid));
  }
  await expect.poll(isUp).toBe(false);
  await expect.poll(converters, { timeout: 15_000 }).toBe(convertersBefore);
  await rm(data, { recursive: true, maxRetries: 10, retryDelay: 500 });
});
