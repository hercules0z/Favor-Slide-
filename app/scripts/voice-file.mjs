// Turns a speech model, as its makers publish it, into the file that the app reads.
import { createWriteStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { createGzip, inflateRaw } from 'node:zlib';

const inflate = promisify(inflateRaw);
/** The engine does not read these, and they are large. */
const UNUSED = /align_lexicon/;
const BLOCK = 512;

export async function repack(zipFile, target) {
  const zip = await readFile(zipFile);
  await pipeline(tarOf(zip), createGzip(), createWriteStream(target));
}

async function* tarOf(zip) {
  const files = filesIn(zip).filter(({ name }) => !UNUSED.test(name));
  const folders = new Set(['model/']);
  for (const { name } of files) {
    const parts = name.split('/').slice(0, -1);
    parts.forEach((_, i) => folders.add(`model/${parts.slice(0, i + 1).join('/')}/`));
  }
  for (const folder of [...folders].sort()) yield header(folder, 0);
  for (const { name, start, packed, isPacked } of files) {
    const bytes = zip.subarray(start, start + packed);
    const data = isPacked ? await inflate(bytes) : bytes;
    yield header(`model/${name}`, data.length);
    yield data;
    yield Buffer.alloc((BLOCK - (data.length % BLOCK)) % BLOCK);
  }
  yield Buffer.alloc(BLOCK * 2);
}

/** The files in a zip, without the folder that holds them all. */
function filesIn(zip) {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('This is not a zip file');
  const files = [];
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const fullName = zip.toString('utf8', at + 46, at + 46 + nameLength);
    if (!fullName.endsWith('/')) {
      files.push({
        name: fullName.slice(fullName.indexOf('/') + 1),
        packed: zip.readUInt32LE(at + 20),
        isPacked: zip.readUInt16LE(at + 10) !== 0,
        start: local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28),
      });
    }
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

function header(name, size) {
  const block = Buffer.alloc(BLOCK);
  const octal = (value, length) => `${value.toString(8).padStart(length - 1, '0')}\0`;
  const isFolder = name.endsWith('/');
  block.write(name, 0);
  block.write(octal(isFolder ? 0o755 : 0o644, 8), 100);
  block.write(octal(0, 8), 108);
  block.write(octal(0, 8), 116);
  block.write(octal(size, 12), 124);
  block.write(octal(0, 12), 136);
  block.write('        ', 148);
  block.write(isFolder ? '5' : '0', 156);
  block.write('ustar\x0000', 257);
  block.write(octal(block.reduce((sum, byte) => sum + byte, 0), 7), 148);
  return block;
}
