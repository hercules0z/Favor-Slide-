// A small web server for the built app. It also connects the app to the PowerPoint
// converter (/api), other languages (/languages), news of a newer version (/updates), a phone (/phone-link) and PowerPoint itself (/powerpoint).
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, request as forward } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startConverter } from './converter.mjs';
import { isFromApp, sendJson } from './http.mjs';
import { createLanguages } from './languages.mjs';
import { createPhoneLink } from './phone-link.mjs';
import { createPowerPoint } from './powerpoint.mjs';
import { createUpdates } from './updates.mjs';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.gz': 'application/gzip',
};

/** Only this computer can reach the app. The phone link opens its own door when asked. */
export function serve(port, { withConverter = true } = {}) {
  const converterPort = port + 1;
  if (withConverter) void startConverter(converterPort);

  const handlers = {
    'phone-link': createPhoneLink(port + 2, serveFile),
    powerpoint: createPowerPoint(),
    languages: createLanguages(),
    updates: createUpdates(),
  };

  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    const [, area, action] = pathname.split('/');
    try {
      if (area === 'api' || Object.hasOwn(handlers, area)) {
        if (!isFromApp(request)) sendJson(response, 403);
        else if (area === 'api') passOn(request, response, converterPort);
        else await handlers[area](request, response, action, searchParams);
      } else {
        await serveFile(pathname === '/' ? 'index.html' : pathname.slice(1), response);
      }
    } catch (error) {
      console.error(error);
      if (!response.headersSent) sendJson(response, 500);
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, 'localhost', () => resolve(server));
  });
}

/** Sends one file of the built app. */
async function serveFile(name, response) {
  const file = path.join(DIST, decodeURIComponent(name));
  const info = file.startsWith(DIST) ? await stat(file).catch(() => null) : null;
  if (!info?.isFile()) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, {
    'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': 'no-cache',
    // The program that sees the camera pictures cannot reach any other computer.
    ...(name === 'gestures/worker.js' && { 'Content-Security-Policy': "connect-src 'self'" }),
  });
  createReadStream(file).pipe(response);
}

function passOn(request, response, port) {
  const onward = forward(
    { host: '127.0.0.1', port, path: request.url, method: request.method, headers: request.headers },
    (answer) => {
      response.writeHead(answer.statusCode, answer.headers);
      answer.pipe(response);
    },
  );
  onward.on('error', () => {
    if (!response.headersSent) response.writeHead(502);
    response.end();
  });
  request.pipe(onward);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve(Number(process.argv[2] ?? 4321), {
    withConverter: !process.argv.includes('--no-converter'),
  });
}
