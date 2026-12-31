// Looks for a newer Favor Slides on GitHub. Nothing about the presenter is sent.
import path from 'node:path';
import { sendJson } from './http.mjs';
import { BOOT, collect, compare, CONTENTS, LIST, readList } from './program-files.mjs';
import program from '../package.json' with { type: 'json' };

const INSTALLER = 'https://github.com/hercules0z/Favor-Slide-/releases/latest/download/FavorSlides-Setup.exe';
const GUIDE = 'https://github.com/hercules0z/Favor-Slide-/blob/main/INSTALL.md';
const PATIENCE_MS = 10_000;

export function isNewer(version, than) {
  const [a, b] = [version, than].map((text) => text.split('.').map(Number));
  const i = a.findIndex((part, i) => part !== b[i]);
  return i !== -1 && a[i] > b[i];
}

/** The newer version and the size of its installer, or null. */
export async function findUpdate(source = INSTALLER, current = program.version) {
  const ask = (url, redirect) =>
    fetch(url, { method: 'HEAD', redirect, signal: AbortSignal.timeout(PATIENCE_MS) });
  // This address always leads to the newest installer, and that address names the version.
  const target = (await ask(source, 'manual')).headers.get('location') ?? '';
  const version = /\/download\/v(\d+\.\d+\.\d+)\//.exec(target)?.[1];
  if (!version || !isNewer(version, current)) return null;
  // A release whose installer is still missing is not ready.
  const place = new URL(target, source);
  const file = await ask(place, 'follow');
  const size = Number(file.headers.get('content-length'));
  return file.ok && size ? { version, size, installer: INSTALLER, guide: GUIDE, place } : null;
}

/** The files of a version, if this program can collect them by itself. Otherwise null. */
async function findFiles({ version, place }, { electron, badVersion }) {
  if (badVersion() === version) return null;
  const response = await fetch(new URL(LIST, place), { signal: AbortSignal.timeout(PATIENCE_MS) });
  if (!response.ok) return null;
  const list = readList(await response.json(), version);
  // These two come only with the installer.
  return list.electron === electron && list.boot === BOOT ? list : null;
}

/** "here" is the Windows app: where its files are, and how it starts again. */
export function createUpdates(here = globalThis.favorProgram) {
  // FAVOR_UPDATES is another address, for tests, or "off".
  const source = process.env.FAVOR_UPDATES;
  /** What can be collected, for the version that was found last. */
  let found = null;
  let progress = { state: 'idle' };

  async function look() {
    const update = await findUpdate(source);
    if (!update) return null;
    const { place, ...news } = update;
    if (!here) return news;
    if (found?.list.version !== update.version) {
      found = null;
      const list = await findFiles(update, here).catch((error) => void console.error(error));
      if (list) {
        const { size } = await compare(list, here.root, path.join(here.versions, 'parts'));
        found = { list, size, contents: new URL(CONTENTS, place) };
      }
    }
    return found ? { ...news, parts: found.size } : news;
  }

  function start() {
    const { list, size, contents } = found;
    progress = { state: 'collecting', version: list.version, done: 0, size };
    const mine = progress;
    collect({ list, contents, root: here.root, versions: here.versions, onProgress: (done) => (mine.done = done) }).then(
      () => (progress = { state: 'ready', version: list.version }),
      (error) => {
        console.error(error);
        progress = { state: 'failed', version: list.version };
      },
    );
  }

  return async (request, response, action) => {
    if (!action) {
      if (request.method !== 'GET') return sendJson(response, 405);
      const answer = { current: program.version };
      if (source === 'off') return sendJson(response, 200, { ...answer, update: null });
      try {
        sendJson(response, 200, { ...answer, update: await look() });
      } catch {
        // Without internet there is simply no news.
        sendJson(response, 200, { ...answer, update: null, failed: true });
      }
    } else if (action === 'progress' && request.method === 'GET') {
      sendJson(response, 200, progress);
    } else if (action === 'collect' && request.method === 'POST') {
      if (!found) return sendJson(response, 409);
      if (progress.state !== 'collecting' && !(progress.state === 'ready' && progress.version === found.list.version)) start();
      sendJson(response, 200, progress);
    } else if (action === 'restart' && request.method === 'POST') {
      if (progress.state !== 'ready') return sendJson(response, 409);
      sendJson(response, 200);
      setTimeout(here.restart, 200);
    } else sendJson(response, 404);
  };
}
