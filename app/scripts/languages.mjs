// The speech models for other languages. English is part of the app. The others are
// downloaded once, when the presenter asks, and then stay on the laptop.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, sendJson } from './http.mjs';
import { repack } from './voice-file.mjs';

const SOURCE =
  process.env.FAVOR_VOICES ??
  'https://github.com/hercules0z/Favor-Slide-/releases/download/voices-1/';
/** A changed model gets a new release above, and a new checksum here. */
export const MODELS = {
  fr: { size: 42304943, sha256: '73043283975105d5dce8f50ae4dfc2acc405acddfaa53cc37de3d92761425fd3' },
  es: { size: 39897059, sha256: 'fbd3dbc6c0e21149a7cd96dc949ba4c31bf41c6af0b89fbcf0a36cc651f11585' },
  de: { size: 46510889, sha256: 'c6bcb2f0b999b83275c8edf09d0904b3661a1e6f246155dd016be5e39b945eb5' },
  // Its makers state no licence for this one, so it is not in our release. It comes from them.
  ar: {
    size: 104351896,
    sha256: '8696c91f39ec67a08c513845cfac26dbd4e81937be4fba25233e6c5435c18ca9',
    source: 'https://alphacephei.com/vosk/models/vosk-model-small-ar-0.3.zip',
  },
};
/** The Windows app keeps its data apart from its program files. */
const folder = path.join(
  process.env.FAVOR_DATA ?? fileURLToPath(new URL('../', import.meta.url)),
  process.env.FAVOR_DATA ? 'voices' : '.voices',
);
const nameOf = (id) => `model-${id}.tar.gz`;

export function createLanguages() {
  /** Downloads that are running, or that failed, for each language. */
  const downloads = {};

  const stateOf = async (id) => {
    const { size } = MODELS[id];
    // A file gets its name only when it is complete and checked.
    if (await stat(path.join(folder, nameOf(id))).catch(() => null)) return { state: 'ready', size };
    return { state: 'missing', size, ...downloads[id] };
  };

  return async (request, response, action) => {
    const id = /^model-([a-z]{2})\.tar\.gz$/.exec(action ?? '')?.[1] ?? action;
    if (!Object.hasOwn(MODELS, id)) return sendJson(response, 404);
    if (action !== id && request.method === 'GET') {
      if ((await stateOf(id)).state !== 'ready') return sendJson(response, 404);
      const file = path.join(folder, nameOf(id));
      const { size } = await stat(file);
      response.writeHead(200, { 'Content-Type': 'application/gzip', 'Content-Length': size });
      createReadStream(file).pipe(response);
    } else if (request.method === 'GET') {
      sendJson(response, 200, await stateOf(id));
    } else if (request.method === 'POST') {
      await readJson(request);
      if ((await stateOf(id)).state === 'missing' || downloads[id]?.state === 'failed') {
        downloads[id] = { state: 'downloading', done: 0 };
        download(id, downloads[id]).then(
          () => delete downloads[id],
          (error) => {
            console.error(error);
            downloads[id] = { state: 'failed' };
          },
        );
      }
      sendJson(response, 200, await stateOf(id));
    } else sendJson(response, 405);
  };
}

const PART = 2 * 1024 * 1024;
const CONNECTIONS = 4;
const TRIES = 4;
const SILENCE_MS = 60_000;

async function download(id, progress) {
  const { size, sha256, source } = MODELS[id];
  // With FAVOR_VOICES every file comes from one place, for tests.
  const url = source && !process.env.FAVOR_VOICES ? source : new URL(source ? path.basename(source) : nameOf(id), SOURCE);
  await mkdir(folder, { recursive: true });
  const file = path.join(folder, nameOf(id));
  const partial = `${file}.partial`;
  const packed = `${file}.packed`;
  try {
    const output = await open(partial, 'w');
    try {
      await fetchParts(url, size, output, progress);
    } finally {
      await output.close();
    }
    const hash = createHash('sha256');
    for await (const piece of createReadStream(partial)) hash.update(piece);
    if (hash.digest('hex') !== sha256) throw new Error('The downloaded file is not the right one');
    if (source) await repack(partial, packed);
    await rename(source ? packed : partial, file);
  } finally {
    await rm(partial, { force: true });
    await rm(packed, { force: true });
  }
}

/** Several parts at a time, because the makers' website is slow for each connection. */
async function fetchParts(url, size, output, progress) {
  const starts = Array.from({ length: Math.ceil(size / PART) }, (_, i) => i * PART);
  const stop = new AbortController();
  const work = async () => {
    for (let start = starts.shift(); start !== undefined; start = starts.shift()) {
      for (let tries = 1; ; tries++) {
        let received = 0;
        try {
          await fetchPart(url, start, Math.min(start + PART, size), output, stop.signal, (length) => {
            received += length;
            progress.done += length;
          });
          break;
        } catch (error) {
          progress.done -= received;
          if (tries === TRIES || stop.signal.aborted) throw error;
          await new Promise((resolve) => setTimeout(resolve, 500 * tries));
        }
      }
    }
  };
  const workers = Array.from({ length: CONNECTIONS }, work);
  try {
    await Promise.all(workers);
  } catch (error) {
    stop.abort(error);
    // Nothing may still write when the file closes.
    await Promise.allSettled(workers);
    throw error;
  }
}

async function fetchPart(url, start, end, output, stopped, onPiece) {
  // Without this, a lost connection could leave the download waiting for ever.
  const lost = new AbortController();
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => lost.abort(new Error('The connection was lost')), SILENCE_MS);
  };
  try {
    alive();
    const response = await fetch(url, {
      headers: { Range: `bytes=${start}-${end - 1}` },
      signal: AbortSignal.any([lost.signal, stopped]),
    });
    if (response.status !== 206) throw new Error(`Voice download: ${response.status}`);
    let at = start;
    for await (const piece of response.body) {
      alive();
      if (at + piece.length > end) throw new Error('The part is too large');
      await output.write(piece, 0, piece.length, at);
      at += piece.length;
      onPiece(piece.length);
    }
    if (at !== end) throw new Error('The part is not complete');
  } finally {
    clearTimeout(timer);
  }
}
