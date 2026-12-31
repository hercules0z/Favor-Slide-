import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';

// Tests the finished Windows program, as on a laptop with nothing else installed:
//   npm run build:exe; $env:FAVOR_EXE = '1'; npx playwright test exe
test.skip(!process.env.FAVOR_EXE, 'The Windows program is tested only when asked');

const PORT = 4521;
const APP = `http://localhost:${PORT}/`;

test.use({
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${path.resolve('e2e/fixtures/hey-favor-next-slide.wav')}`,
    ],
  },
});

const exited = (program: ChildProcess) =>
  new Promise((resolve) => (program.exitCode === null ? program.once('exit', resolve) : resolve(0)));
const isUp = () => fetch(APP).then(() => true, () => false);

test('the downloaded program works by itself', async ({ page }) => {
  test.setTimeout(150_000);
  // Not in test-results: Windows allows only 260 letters in a path.
  const base = await mkdtemp(path.join(tmpdir(), 'favor-exe-'));
  const folder = path.join(base, 'Down loads é');
  await mkdir(folder);
  const exe = path.join(folder, 'FavorSlides.exe');
  await cp('../windows-app/out/FavorSlides.exe', exe);
  const windows = process.env.WINDIR!;
  const env = {
    SystemRoot: windows,
    WINDIR: windows,
    // No Node.js and no Python.
    PATH: `${windows}\\System32;${windows}`,
    TEMP: process.env.TEMP!,
    TMP: process.env.TEMP!,
    USERPROFILE: folder,
    APPDATA: folder,
    LOCALAPPDATA: folder,
    FAVOR_PORT: String(PORT),
  };
  const start = () => spawn(exe, ['--no-browser'], { env, cwd: folder });

  const program = start();
  try {
    await expect.poll(isUp, { timeout: 60_000 }).toBe(true);
    // A second start finds the first one and ends.
    await exited(start());

    await page.goto(APP);
    await page.evaluate(() =>
      localStorage.setItem('favor-slides-settings', JSON.stringify({ voiceChecked: true })),
    );
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => fetch('api/health').then((r) => r.json()).catch(() => null)), { timeout: 30_000 })
      .toEqual({ app: 'favor-converter', libreoffice: true });
    await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pptx');
    await expect(page.getByText('6 slides, PowerPoint')).toBeVisible({ timeout: 60_000 });

    await page.getByRole('button', { name: 'Present Network security basics' }).click();
    await page.getByRole('button', { name: 'Connect a phone' }).click();
    await expect(page.locator('.qr')).toBeVisible();
    expect(existsSync(path.join(folder, 'Favor Slides/data/phone-link/certificate.json'))).toBe(true);
    await page.getByRole('button', { name: 'Turn on microphone' }).click();
    await expect(page.getByRole('status')).toContainText('Moved to slide 2', { timeout: 40_000 });
    await page.getByRole('button', { name: 'End show' }).click();

    await page.getByRole('button', { name: 'Present in PowerPoint' }).click();
    await expect(page.getByRole('status')).toContainText('PowerPoint', { timeout: 15_000 });
  } finally {
    // Even after a crash, nothing keeps running.
    program.kill();
    await exited(program);
  }
  await expect.poll(isUp).toBe(false);
  await expect
    .poll(() => execFileSync('tasklist', { encoding: 'utf8' }).includes('favor-converter.exe'))
    .toBe(false);
  await rm(base, { recursive: true, maxRetries: 5, retryDelay: 500 });
});
