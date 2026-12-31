import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
// @ts-ignore The server scripts are plain JavaScript.
import { findUpdate, isNewer } from '../scripts/updates.mjs';

test.each([
  ['0.6.1', '0.6.0', true],
  ['0.10.0', '0.9.9', true],
  ['1.0.0', '0.9.0', true],
  ['0.6.0', '0.6.0', false],
  ['0.5.9', '0.6.0', false],
])('%s is newer than %s: %s', (version, than, expected) => {
  expect(isNewer(version, than)).toBe(expected);
});

let server: Server | undefined;
afterEach(() => void server?.close());

/** Answers as GitHub does: the "latest" address leads to the file of the newest version. */
async function release(location: string, fileStatus = 200) {
  const github = createServer(({ url }, response) => {
    if (url === '/latest') response.writeHead(302, { Location: location }).end();
    else response.writeHead(fileStatus, { 'Content-Length': 181_000_000 }).end();
  });
  server = github;
  await new Promise<void>((resolve) => github.listen(0, 'localhost', resolve));
  return `http://localhost:${(github.address() as AddressInfo).port}/latest`;
}

test('finds a newer version and its size', async () => {
  const source = await release('/download/v0.7.0/FavorSlides-Setup.exe');
  expect(await findUpdate(source, '0.6.0')).toMatchObject({ version: '0.7.0', size: 181_000_000 });
  expect(await findUpdate(source, '0.7.0')).toBeNull();
});

test('a release without its installer is not ready', async () => {
  expect(await findUpdate(await release('/download/v0.7.0/FavorSlides-Setup.exe', 404), '0.6.0')).toBeNull();
});

test('another kind of release is not an update', async () => {
  expect(await findUpdate(await release('/download/voices-1/FavorSlides-Setup.exe'), '0.6.0')).toBeNull();
});
