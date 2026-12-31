// The program as a list of files, so that an update brings only the files that are different.
// The build writes the list and one file with all the contents. The program reads parts of it.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, link, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { doAll, fetchRange } from './ranges.mjs';

export const LIST = 'FavorSlides-Files.json';
export const CONTENTS = 'FavorSlides-Files.bin';
export const PROGRAM = 'app/scripts/main.mjs';
/** Raise this when windows-app/boot.mjs changes. Only the installer can replace that file. */
export const BOOT = 1;
/** Files next to each other in the contents come in one request, up to this size. */
const REQUEST = 8 * 1024 * 1024;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const piece of createReadStream(file)) hash.update(piece);
  return hash.digest('hex');
}

async function filesIn(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .sort();
}

/** For the build: writes the list and the contents of a finished program. */
export async function pack(root, out, about) {
  const contents = await open(path.join(out, CONTENTS), 'w');
  const files = [];
  const places = new Map();
  let end = 0;
  try {
    for (const name of await filesIn(root)) {
      const bytes = await readFile(path.join(root, name));
      const hash = sha256(bytes);
      if (!places.has(hash)) {
        const packed = await promisify(gzip)(bytes, { level: 9 });
        await contents.write(packed);
        places.set(hash, { start: end, length: packed.length });
        end += packed.length;
      }
      files.push({ path: name, size: bytes.length, sha256: hash, ...places.get(hash) });
    }
  } finally {
    await contents.close();
  }
  await writeFile(path.join(out, LIST), JSON.stringify({ format: 1, boot: BOOT, ...about, files }));
  return { files: files.length, size: end };
}

/** The list comes from the internet, so nothing in it may point outside the program's folder. */
export function readList(list, version) {
  const isNumber = (value) => Number.isSafeInteger(value) && value >= 0;
  const isSafe = (name) =>
    typeof name === 'string' &&
    !/[\\:*?"<>|\u0000-\u001f]/.test(name) &&
    name.split('/').every((part) => part && !/^\.+$/.test(part) && !/[. ]$/.test(part));
  const isGood =
    list?.format === 1 &&
    list.version === version &&
    Array.isArray(list.files) &&
    list.files.some((file) => file?.path === PROGRAM) &&
    list.files.every(
      (file) => isSafe(file?.path) && /^[0-9a-f]{64}$/.test(file.sha256) &&
        isNumber(file.size) && isNumber(file.start) && isNumber(file.length),
    );
  if (!isGood) throw new Error('The list of files is not right');
  return list;
}

/** What must be collected, and where the rest already is on this computer. */
export async function compare(list, root, parts) {
  const here = new Map();
  for (const name of await filesIn(root)) {
    const file = path.join(root, name);
    here.set(await hashFile(file), file);
  }
  const missing = new Map();
  for (const file of list.files) {
    if (here.has(file.sha256) || missing.has(file.sha256)) continue;
    // Left from an earlier try that was interrupted.
    const part = path.join(parts, file.sha256);
    if ((await stat(part).catch(() => null)) && (await hashFile(part)) === file.sha256) here.set(file.sha256, part);
    else missing.set(file.sha256, file);
  }
  const wanted = [...missing.values()];
  return { here, wanted, size: wanted.reduce((sum, { length }) => sum + length, 0) };
}

/** Collects the missing files and puts the new version in its own folder, beside this one. */
export async function collect({ list, contents, root, versions, onProgress = () => {} }) {
  const parts = path.join(versions, 'parts');
  await mkdir(parts, { recursive: true });
  const { here, wanted } = await compare(list, root, parts);

  const groups = [];
  for (const file of wanted.sort((a, b) => a.start - b.start)) {
    const group = groups.at(-1);
    const isNext = group && group.end === file.start && file.start + file.length - group.start <= REQUEST;
    if (isNext) {
      group.files.push(file);
      group.end = file.start + file.length;
    } else groups.push({ start: file.start, end: file.start + file.length, files: [file] });
  }
  let done = 0;
  await doAll(groups, async ({ start, end, files }, stopped) => {
    const bytes = Buffer.alloc(end - start);
    let received = 0;
    try {
      await fetchRange(contents, start, end, stopped, (piece, at) => {
        bytes.set(piece, at - start);
        received += piece.length;
        onProgress((done += piece.length));
      });
      for (const file of files) {
        const from = file.start - start;
        const whole = await promisify(gunzip)(bytes.subarray(from, from + file.length), { maxOutputLength: file.size + 1 });
        if (sha256(whole) !== file.sha256) throw new Error(`${file.path} is not the right file`);
        const part = path.join(parts, file.sha256);
        await writeFile(`${part}.new`, whole);
        await rename(`${part}.new`, part);
        here.set(file.sha256, part);
      }
    } catch (error) {
      onProgress((done -= received));
      throw error;
    }
  });

  const folder = path.join(versions, list.version);
  await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  for (const file of list.files) {
    const target = path.join(folder, file.path);
    await mkdir(path.dirname(target), { recursive: true });
    // A second name for the same file needs no space. Some disks cannot do that.
    await link(here.get(file.sha256), target).catch(() => copyFile(here.get(file.sha256), target));
  }
  // Last, because this is what makes the next start use the new version.
  await choose(versions, list.version);
  await rm(parts, { recursive: true, force: true, maxRetries: 5 });
}

/** windows-app/boot.mjs reads this, and explains it. */
async function choose(versions, version) {
  const file = path.join(versions, 'current.json');
  const last = await readFile(file, 'utf8').then(JSON.parse).catch(() => null);
  const choice = { version, good: false, tries: 0, before: (last?.good ? last.version : last?.before) ?? null, bad: last?.bad ?? null };
  await writeFile(`${file}.new`, JSON.stringify(choice));
  await rename(`${file}.new`, file);
}
