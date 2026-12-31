// Lets one phone on the same Wi-Fi act as microphone and remote.
//
// The phone talks straight to this laptop. The door to the network is open only
// while the presenter has the phone link on, and only for the phone page and for
// messages that carry the secret from the QR code.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';
import { openEvents, readJson, sendJson } from './http.mjs';

/** The Windows program keeps its data outside the app's folder, so that updates do not lose it. */
const KEEP = process.env.FAVOR_DATA
  ? pathToFileURL(`${process.env.FAVOR_DATA}/phone-link/`)
  : new URL('../.phone-link/', import.meta.url);
/** How long the link survives after the presenter's page has gone, for example in a reload. */
const LAPTOP_GONE_MS = 15_000;

/** Networks a phone can be on come first. Virtual ones come last. */
function findAddresses() {
  const rank = (name) => {
    if (/vmware|virtual|vethernet|vbox|docker|wsl|loopback|tailscale|vpn/i.test(name)) return 2;
    return /wi-?fi|wlan|wireless|hotspot|local area connection/i.test(name) ? 0 : 1;
  };
  return Object.entries(networkInterfaces())
    .flatMap(([name, list]) =>
      list.filter((info) => info.family === 'IPv4' && !info.internal && !info.address.startsWith('169.254.'))
        .map(({ address }) => ({ name, address })),
    )
    .sort((a, b) => rank(a.name) - rank(b.name));
}

/** Phones allow the microphone only on secure pages, so the laptop makes its own certificate. */
async function getCertificate() {
  const file = new URL('certificate.json', KEEP);
  try {
    const saved = JSON.parse(await readFile(file, 'utf8'));
    if (saved.until > Date.now()) return saved;
  } catch {
    // None yet.
  }
  // Loaded only when needed: it would slow down every start of the app.
  const { generate } = await import('selfsigned');
  const until = Date.now() + 365 * 24 * 3600 * 1000;
  const { private: key, cert } = await generate([{ name: 'commonName', value: 'Favor Slides on this laptop' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate: new Date(until),
  });
  await mkdir(KEEP, { recursive: true });
  // Kept, so that a phone that has accepted it does not ask every time.
  await writeFile(file, JSON.stringify({ key, cert, until }), { mode: 0o600 });
  return { key, cert, until };
}

export function createPhoneLink(port, serveFile) {
  let door = null;
  let secret = null;
  let toLaptop = null;
  let toPhone = null;
  /** What the show looked like last, for a phone that joins or reloads. */
  let lastState = null;
  let closeTimer;

  const hasSecret = (given) => {
    if (!secret || !given) return false;
    const [a, b] = [Buffer.from(given), Buffer.from(secret)];
    return a.length === b.length && timingSafeEqual(a, b);
  };

  async function handlePhone(request, response) {
    const { pathname, searchParams } = new URL(request.url, 'https://phone');
    if (request.method === 'GET' && pathname === '/') return serveFile('phone.html', response);
    if (request.method === 'GET' && /^\/(assets\/[\w.-]+|icon(-\d+)?\.(svg|png))$/.test(pathname)) {
      return serveFile(pathname.slice(1), response);
    }
    if (!hasSecret(searchParams.get('secret'))) return sendJson(response, 403);
    if (request.method === 'GET' && pathname === '/events') {
      toPhone?.end();
      const send = openEvents(response);
      const connection = { send, end: () => response.end() };
      toPhone = connection;
      if (lastState) send(lastState);
      response.on('close', () => {
        if (toPhone !== connection) return;
        toPhone = null;
        toLaptop?.({ type: 'phone-gone' });
      });
      toLaptop?.({ type: 'phone-here' });
      return;
    }
    if (request.method === 'POST' && pathname === '/send') {
      toLaptop?.(await readJson(request));
      return sendJson(response, 200);
    }
    sendJson(response, 404);
  }

  async function open() {
    clearTimeout(closeTimer);
    const addresses = findAddresses();
    if (!door) {
      const { key, cert } = await getCertificate();
      secret = randomBytes(18).toString('base64url');
      const server = createServer({ key, cert }, (request, response) => {
        handlePhone(request, response).catch(() => {
          if (!response.headersSent) sendJson(response, 400);
        });
      });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, '0.0.0.0', resolve);
      });
      door = server;
    }
    return { addresses, port, secret, phoneHere: toPhone !== null };
  }

  function close() {
    clearTimeout(closeTimer);
    toPhone?.send({ type: 'closed' });
    toPhone?.end();
    toPhone = null;
    secret = null;
    lastState = null;
    door?.close();
    door?.closeAllConnections();
    door = null;
  }

  /** Requests from the presenter's page, under /phone-link/. */
  return async function handleLaptop(request, response, action) {
    if (request.method === 'GET' && action === 'events') {
      clearTimeout(closeTimer);
      const send = openEvents(response);
      toLaptop = send;
      response.on('close', () => {
        if (toLaptop !== send) return;
        toLaptop = null;
        closeTimer = setTimeout(close, LAPTOP_GONE_MS);
      });
      if (toPhone) send({ type: 'phone-here' });
    } else if (request.method === 'POST' && action === 'open') {
      sendJson(response, 200, await open());
    } else if (request.method === 'POST' && action === 'send') {
      const message = await readJson(request);
      if (message.type === 'state') lastState = message;
      toPhone?.send(message);
      sendJson(response, 200);
    } else if (request.method === 'POST' && action === 'close') {
      close();
      sendJson(response, 200);
    } else {
      sendJson(response, 404);
    }
  };
}
