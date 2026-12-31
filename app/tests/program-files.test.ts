import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
// @ts-ignore The server scripts are plain JavaScript.
import { collect, compare, CONTENTS, LIST, pack, PROGRAM, readList } from '../scripts/program-files.mjs';

const BIG = 'same '.repeat(50_000);
const OLD: Record<string, string> = { [PROGRAM]: 'old program', 'app/dist/index.html': 'old page', 'voice/model.bin': BIG, 'gone.txt': 'gone' };
const NEW: Record<string, string> = { [PROGRAM]: 'new program', 'app/dist/index.html': 'new page', 'voice/moved.bin': BIG, 'added/copy.txt': 'new page' };

let folder: string;
let server: Server | undefined;
let asked: string[];
const at = (...parts: string[]) => path.join(folder, ...parts);

async function write(root: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    await mkdir(path.dirname(at(root, name)), { recursive: true });
    await writeFile(at(root, name), text);
  }
}

/** Sends parts of the contents, as GitHub does. */
async function serve(change?: (request: IncomingMessage, response: ServerResponse, bytes: Buffer) => boolean) {
  const contents = await readFile(at('out', CONTENTS));
  server = createServer((request, response) => {
    asked.push(request.headers.range!);
    const [start, end] = /(\d+)-(\d+)/.exec(request.headers.range!)!.slice(1).map(Number);
    const bytes = Buffer.from(contents.subarray(start, end + 1));
    if (change?.(request, response, bytes)) return;
    response.writeHead(206, { 'Content-Length': bytes.length }).end(bytes);
  });
  await new Promise<void>((resolve) => server!.listen(0, 'localhost', resolve));
  return `http://localhost:${(server.address() as AddressInfo).port}/`;
}

const update = async (contents: string, onProgress?: (done: number) => void) =>
  collect({ list: await list(), contents, root: at('old'), versions: at('versions'), onProgress });
const list = async () => readList(JSON.parse(await readFile(at('out', LIST), 'utf8')), '2.0.0');

beforeEach(async () => {
  asked = [];
  folder = await mkdtemp(path.join(tmpdir(), 'favor é-'));
  await write('old', OLD);
  await write('new', NEW);
  await mkdir(at('out'));
  await pack(at('new'), at('out'), { version: '2.0.0', electron: '1' });
});
afterEach(async () => {
  server?.close();
  server = undefined;
  await rm(folder, { recursive: true, force: true });
});

test('an update collects only what is different, and leaves the old version alone', async () => {
  const { size, wanted } = await compare(await list(), at('old'), at('versions/parts'));
  expect(wanted.map(({ sha256 }: { sha256: string }) => sha256)).toHaveLength(2);
  expect(size).toBeLessThan(100);
  let last = 0;
  await update(await serve(), (done) => (last = done));
  expect(last).toBe(size);
  for (const [name, text] of Object.entries(NEW)) expect(await readFile(at('versions/2.0.0', name), 'utf8')).toBe(text);
  for (const [name, text] of Object.entries(OLD)) expect(await readFile(at('old', name), 'utf8')).toBe(text);
  expect((await readdir(at('versions'))).sort()).toEqual(['2.0.0', 'current.json']);
  expect(JSON.parse(await readFile(at('versions/current.json'), 'utf8'))).toEqual({ version: '2.0.0', good: false, tries: 0, before: null, bad: null });
});

test('a short break in the connection is tried again', async () => {
  let breaks = 1;
  const url = await serve((_request, response, bytes) => {
    if (breaks-- <= 0) return false;
    response.writeHead(206, { 'Content-Length': bytes.length });
    response.write(bytes.subarray(0, 5), () => response.destroy());
    return true;
  });
  await update(url);
  expect(await readFile(at('versions/2.0.0', PROGRAM), 'utf8')).toBe('new program');
});

test('a damaged file never becomes a new version', async () => {
  const url = await serve((_request, response, bytes) => {
    bytes[bytes.length - 12] ^= 255;
    response.writeHead(206, { 'Content-Length': bytes.length }).end(bytes);
    return true;
  });
  await expect(update(url)).rejects.toThrow();
  expect(await readdir(at('versions'))).toEqual(['parts']);
}, 15_000);

test('a file that arrived before a break is not collected again', async () => {
  const { files } = await list();
  await mkdir(at('versions/parts'), { recursive: true });
  const [page, program] = ['app/dist/index.html', PROGRAM].map((name) => files.find((file: { path: string }) => file.path === name));
  await writeFile(at('versions/parts', page.sha256), 'new page');
  // Only half of this one was written before the laptop went off.
  await writeFile(at('versions/parts', program.sha256), 'new pro');
  await update(await serve());
  expect(asked).toEqual([`bytes=${program.start}-${program.start + program.length - 1}`]);
  expect(await readFile(at('versions/2.0.0', PROGRAM), 'utf8')).toBe('new program');
});

test.each(['../../evil.exe', '/evil.exe', 'C:/evil.exe', 'a\\..\\evil.exe', 'a//b', 'a/./b', 'a/b.', 'a:b', ''])(
  'a list cannot write to "%s"', async (name) => {
    const good = await list();
    good.files.push({ ...good.files[0], path: name });
    expect(() => readList(good, '2.0.0')).toThrow('not right');
  },
);

test('a list for another version, or without the program, is refused', async () => {
  const good = await list();
  expect(() => readList(good, '2.0.1')).toThrow('not right');
  expect(() => readList({ ...good, files: good.files.filter(({ path }: { path: string }) => path !== PROGRAM) }, '2.0.0')).toThrow('not right');
  expect(() => readList(null, '2.0.0')).toThrow('not right');
});
