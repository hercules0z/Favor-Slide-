// Looks for a newer Favor Slides on GitHub. Nothing about the presenter is sent.
import { sendJson } from './http.mjs';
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
  const file = await ask(new URL(target, source), 'follow');
  const size = Number(file.headers.get('content-length'));
  return file.ok && size ? { version, size, installer: INSTALLER, guide: GUIDE } : null;
}

export function createUpdates() {
  // FAVOR_UPDATES is another address, for tests, or "off".
  const source = process.env.FAVOR_UPDATES;
  return async (request, response) => {
    if (request.method !== 'GET') return sendJson(response, 405);
    // Without internet there is simply no news.
    const update = source === 'off' ? null : await findUpdate(source).catch(() => null);
    sendJson(response, 200, { update });
  };
}
