import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { _electron, expect, test, type ElectronApplication } from '@playwright/test';
// @ts-ignore The build scripts are plain JavaScript.
import { CONTENTS, LIST, pack } from '../scripts/program-files.mjs';

// Updates the finished Windows app for real, from a stand-in for GitHub. See desktop.spec.ts.
test.skip(process.env.FAVOR_DESKTOP !== '1', 'The Windows app is tested only when asked');

const PORT = 4551;
const GITHUB_PORT = 4555;
const exe = path.resolve('../windows-app/build/installer/win-unpacked/Favor Slides.exe');
const payload = path.resolve('../windows-app/build/payload');

const news = () => fetch(`http://localhost:${PORT}/updates`).then((r) => r.json()).catch(() => null);
const running = async () => (await news())?.current ?? null;
/** The app that started itself again does not belong to Playwright. It has the port of this test. */
function stopRestarted() {
  const line = execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' }).split('\n')
    .concat(execFileSync('netstat', ['-ano', '-p', 'tcpv6'], { encoding: 'utf8' }).split('\n'))
    .find((text) => text.includes(`:${PORT} `) && text.includes('LISTENING'));
  if (line) execFileSync('taskkill', ['/T', '/F', '/PID', line.trim().split(/\s+/).at(-1)!]);
}

test('the Update button brings a new version, and a bad one is taken back', async () => {
  test.setTimeout(300_000);
  const folder = await mkdtemp(path.join(tmpdir(), 'favor é-update-'));
  const versions = path.join(folder, 'versions');
  const current = JSON.parse(await readFile(path.join(payload, 'package.json'), 'utf8')).version as string;
  const { electron } = JSON.parse(await readFile(path.resolve('../windows-app/out', LIST), 'utf8'));

  /** The same program with another version number, and perhaps a mistake. */
  async function release(version: string, spoil?: (text: string) => string) {
    const root = path.join(folder, `root-${version}`);
    const out = path.join(folder, 'github', version);
    await cp(payload, root, { recursive: true });
    await mkdir(out, { recursive: true });
    for (const name of await readdir(path.join(root, 'app/scripts'))) {
      const file = path.join(root, 'app/scripts', name);
      const text = (await readFile(file, 'utf8')).replaceAll(`"${current}"`, `"${version}"`);
      await writeFile(file, spoil && name === 'main.mjs' ? spoil(text) : text);
    }
    await pack(root, out, { version, electron });
    await rm(root, { recursive: true });
  }
  await release('9.8.7');
  await release('9.8.8', (text) => `${text}\nthrow new Error('A mistake in this version');\n`);

  let latest = '9.8.7';
  let isBroken = true;
  let sent = 0;
  const github = createServer(async ({ url, headers }, response) => {
    if (url === '/latest') return void response.writeHead(302, { Location: `/download/v${latest}/Setup.exe` }).end();
    const name = path.basename(url!);
    if (name === 'Setup.exe') return void response.writeHead(200, { 'Content-Length': 190_000_000 }).end();
    const bytes = await readFile(path.join(folder, 'github', latest, name));
    if (name === LIST) return void response.writeHead(200).end(bytes);
    if (isBroken) return void response.destroy();
    const [start, end] = /(\d+)-(\d+)/.exec(headers.range!)!.slice(1).map(Number);
    sent += end + 1 - start;
    response.writeHead(206, { 'Content-Length': end + 1 - start }).end(bytes.subarray(start, end + 1));
  }).listen(GITHUB_PORT);

  const start = () =>
    _electron.launch({
      executablePath: exe,
      args: [`--user-data-dir=${path.join(folder, 'data')}`],
      env: { ...process.env, FAVOR_PORT: String(PORT), FAVOR_VERSIONS: versions, FAVOR_UPDATES: `http://localhost:${GITHUB_PORT}/latest` } as Record<string, string>,
      timeout: 60_000,
    });
  let app: ElectronApplication | null = await start();
  try {
    let page = await app.firstWindow();
    const notice = page.locator('.update-notice');
    await expect(notice).toContainText('Favor Slides 9.8.7 is ready (1 MB). Your presentations stay.', { timeout: 30_000 });
    await page.getByLabel('Presentation file').setInputFiles('samples/Network security basics.pdf');
    await expect(page.getByText('6 slides, PDF')).toBeVisible();

    // The internet stops: nothing changes, and it can be tried again.
    await notice.getByRole('button', { name: 'Update now' }).click();
    await expect(notice).toContainText('Nothing has changed', { timeout: 30_000 });
    expect(await readdir(versions)).toEqual(['parts']);
    isBroken = false;
    await notice.getByRole('button', { name: 'Try again' }).click();
    await expect(notice).toContainText('The update is ready.', { timeout: 60_000 });
    console.log(`The update sent ${(sent / 1e6).toFixed(2)} MB`);
    expect(await running()).toBe(current);

    // It starts again by itself, as the new version.
    const closed = app.waitForEvent('close');
    await notice.getByRole('button', { name: 'Restart now' }).click();
    await closed;
    app = null;
    await expect.poll(running, { timeout: 40_000 }).toBe('9.8.7');
    const choice = () => readFile(path.join(versions, 'current.json'), 'utf8').then(JSON.parse);
    await expect.poll(choice, { timeout: 20_000 }).toMatchObject({ version: '9.8.7', good: true });
    stopRestarted();
    await expect.poll(running).toBeNull();

    // The new version has the presentations, and its converter works.
    latest = '9.8.8';
    app = await start();
    page = await app.firstWindow();
    await expect(page.getByText('6 slides, PDF')).toBeVisible();
    await expect(page.locator('footer.version')).toContainText('Favor Slides 9.8.7');
    await expect
      .poll(() => page.evaluate(() => fetch('api/health').then((r) => r.json()).catch(() => null)), { timeout: 30_000 })
      .toMatchObject({ app: 'favor-converter' });

    // The next version has a mistake and cannot start. The one that worked comes back.
    const next = page.locator('.update-notice');
    await expect(next).toContainText('9.8.8', { timeout: 30_000 });
    await next.getByRole('button', { name: 'Update now' }).click();
    await expect(next).toContainText('The update is ready.', { timeout: 60_000 });
    const closedAgain = app.waitForEvent('close');
    await next.getByRole('button', { name: 'Restart now' }).click();
    await closedAgain;
    app = null;
    await expect.poll(choice, { timeout: 40_000 }).toMatchObject({ version: '9.8.7', bad: '9.8.8' });
    await expect.poll(running, { timeout: 40_000 }).toBe('9.8.7');
    // That version is not offered this way again, only with its installer.
    expect((await news()).update).toMatchObject({ version: '9.8.8' });
    expect((await news()).update.parts).toBeUndefined();
  } finally {
    if (app) process.kill(await app.evaluate(() => process.pid));
    stopRestarted();
    github.close();
  }
  await expect.poll(running).toBeNull();
  await rm(folder, { recursive: true, maxRetries: 20, retryDelay: 500 });
});
