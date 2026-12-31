// Connects the app to PowerPoint on Windows, through the helper in ../powerpoint-helper.
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { openEvents, readJson, sendJson } from './http.mjs';

const folder = fileURLToPath(new URL('../../powerpoint-helper/', import.meta.url));
const SOURCE = path.join(folder, 'FavorPowerPoint.cs');
const PROGRAM = path.join(folder, 'bin', 'FavorPowerPoint.exe');
/** Part of every Windows 10 and 11. */
export const COMPILER = path.join(
  process.env.WINDIR ?? 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe',
);
const PAGE_GONE_MS = 10_000;
const ANSWER_MS = 20_000;
const COMMANDS = ['next', 'back', 'first', 'last', 'goto', 'black', 'resume'];

export async function buildHelper() {
  // The Windows program brings only the finished helper.
  if (!existsSync(SOURCE)) return;
  if (existsSync(PROGRAM) && statSync(PROGRAM).mtimeMs > statSync(SOURCE).mtimeMs) return;
  await mkdir(path.dirname(PROGRAM), { recursive: true });
  await promisify(execFile)(COMPILER, [
    '/nologo', '/optimize', '/target:exe', `/out:${PROGRAM}`,
    '/reference:Microsoft.CSharp.dll', '/reference:System.Web.Extensions.dll', SOURCE,
  ]);
}

export function createPowerPoint() {
  let starting = null;
  let helper = null;
  let state = null;
  let stopTimer;
  const pages = new Set();
  const waiting = new Map();

  async function start() {
    await buildHelper();
    const child = spawn(PROGRAM, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
    child.on('exit', () => {
      if (helper !== child) return;
      helper = starting = state = null;
      waiting.forEach(({ reject }) => reject(new Error('The PowerPoint helper stopped.')));
      waiting.clear();
    });
    child.stdin.on('error', () => {});
    createInterface({ input: child.stdout }).on('line', (line) => {
      const message = JSON.parse(line);
      if ('id' in message) {
        const request = waiting.get(message.id);
        waiting.delete(message.id);
        if (message.error) request?.reject(new Error(message.error));
        else request?.resolve(message.result);
      } else {
        state = message;
        pages.forEach((send) => send(state));
      }
    });
    helper = child;
  }

  function ensure() {
    starting ??= start().catch((error) => {
      starting = null;
      throw error;
    });
    return starting;
  }

  async function ask(request) {
    await ensure();
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error('PowerPoint did not answer. Look for an open message in PowerPoint.'));
      }, ANSWER_MS);
      const done = (settle) => (value) => {
        clearTimeout(timer);
        settle(value);
      };
      waiting.set(id, { resolve: done(resolve), reject: done(reject) });
      helper.stdin.write(`${JSON.stringify({ ...request, id })}\n`);
    });
  }

  async function sendPicture(slide, response) {
    const file = path.join(tmpdir(), `favor-slide-${randomUUID()}.png`);
    try {
      await ask({ do: 'picture', slide, file });
      const picture = await readFile(file);
      response.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      response.end(picture);
    } finally {
      await rm(file, { force: true });
    }
  }

  /** Requests from the presenter's page, under /powerpoint/. */
  return async function handle(request, response, action, searchParams) {
    if (process.platform !== 'win32') {
      return sendJson(response, 501, { detail: 'This works only on Windows.' });
    }
    try {
      if (request.method === 'GET' && action === 'events') {
        await ensure();
        clearTimeout(stopTimer);
        const send = openEvents(response);
        pages.add(send);
        if (state) send(state);
        response.on('close', () => {
          pages.delete(send);
          if (pages.size > 0) return;
          stopTimer = setTimeout(() => helper?.stdin.end(), PAGE_GONE_MS);
        });
      } else if (request.method === 'GET' && action === 'slides') {
        sendJson(response, 200, await ask({ do: 'slides' }));
      } else if (request.method === 'GET' && action === 'picture') {
        await sendPicture(Number(searchParams.get('slide')), response);
      } else if (request.method === 'POST' && (action === 'start' || action === 'end')) {
        sendJson(response, 200, { ok: await ask({ do: action }) });
      } else if (request.method === 'POST' && action === 'run') {
        const { type, slide } = await readJson(request);
        if (!COMMANDS.includes(type)) return sendJson(response, 400);
        sendJson(response, 200, await ask({ do: type, slide: Number(slide) || 0 }));
      } else {
        sendJson(response, 404);
      }
    } catch (error) {
      if (!response.headersSent) sendJson(response, 500, { detail: error.message });
    }
  };
}
