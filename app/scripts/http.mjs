// Small helpers for the web servers.

/** Answers with an endless list of messages, which the page reads with EventSource. */
export function openEvents(response) {
  response.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-store',
    Connection: 'keep-alive',
  });
  response.write(':ok\n\n');
  // Finds out about a lost connection even when there is nothing to say.
  const beat = setInterval(() => response.write(':beat\n\n'), 5000);
  response.on('close', () => clearInterval(beat));
  return (message) => response.write(`data: ${JSON.stringify(message)}\n\n`);
}

export function sendJson(response, status, body = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

const MAX_BODY = 256 * 1024;

export async function readJson(request) {
  const pieces = [];
  let size = 0;
  for await (const piece of request) {
    size += piece.length;
    if (size > MAX_BODY) throw new Error('Too large');
    pieces.push(piece);
  }
  return JSON.parse(Buffer.concat(pieces).toString('utf8') || '{}');
}

/** False for requests that another website makes through the presenter's browser. */
export function isFromApp(request) {
  const { host, origin } = request.headers;
  const site = request.headers['sec-fetch-site'];
  return (
    /^localhost:\d+$/.test(host ?? '') &&
    (!origin || origin === `http://${host}`) &&
    (!site || site === 'same-origin' || site === 'none')
  );
}
