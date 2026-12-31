// Runs the finished app with its PowerPoint converter, and opens it in Chrome.
// If it is already running, only opens it.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isAppRunning, openInChrome } from './open.mjs';
import { serve } from './serve.mjs';

const PORT = 4321;
const APP = `http://localhost:${PORT}/`;
const at = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));

function newest(name) {
  const info = statSync(at(name));
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(
    ...readdirSync(at(name), { recursive: true }).map((file) => statSync(`${at(name)}/${file}`).mtimeMs),
  );
}

const SOURCES = ['src', 'public', 'scripts', 'index.html', 'package.json', 'vite.config.ts'];
const isBuilt = () =>
  existsSync(at('dist/sw.js')) &&
  Math.max(...SOURCES.map(newest)) < statSync(at('dist/sw.js')).mtimeMs;

if (await isAppRunning(APP)) {
  console.log(`\nFavor Slides is already running. Opening ${APP} in Chrome.\n`);
} else {
  if (!isBuilt()) {
    console.log('Preparing Favor Slides…');
    execFileSync('npm', ['run', 'build'], { cwd: at('.'), stdio: 'inherit', shell: true });
  }
  await serve(PORT);
  console.log(`\nFavor Slides is running at ${APP}`);
  console.log('Keep this window open. Press Ctrl+C to stop.\n');
}
openInChrome(APP);
