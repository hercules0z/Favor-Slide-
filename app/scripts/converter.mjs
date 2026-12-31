// Starts the PowerPoint converter beside the app. The app works without it, for PDF files.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildHelper, HELPER } from './powerpoint.mjs';

const folder = fileURLToPath(new URL('../../converter/', import.meta.url));
// Its own Python packages, so it never disturbs, or depends on, the ones on the computer.
const python =
  process.platform === 'win32' ? `${folder}.venv\\Scripts\\python.exe` : `${folder}.venv/bin/python`;
/** In the Windows app, the converter needs no Python. It stops when its input closes. */
const packed = fileURLToPath(new URL('../../favor-converter/favor-converter.exe', import.meta.url));
const READY = `${folder}.venv/favor-ready`;

let running = null;
let stopping = false;
process.on('exit', () => {
  stopping = true;
  running?.kill();
});
for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(signal, () => process.exit());

function run(command, args, input = 'ignore') {
  return new Promise((resolve, reject) => {
    running = spawn(command, args, {
      cwd: existsSync(folder) ? folder : undefined,
      stdio: [input, 'ignore', 'inherit'],
      windowsHide: true,
      // Lets the converter use PowerPoint, where it is installed.
      env: { FAVOR_HELPER: HELPER, ...process.env },
    });
    running.on('error', reject);
    running.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command}: ${code}`))));
  });
}

/** Sets the converter up the first time, which needs internet, then runs it. */
export async function startConverter(port) {
  // Without the helper, LibreOffice makes the slides.
  if (process.platform === 'win32') await buildHelper().catch(console.error);
  try {
    if (existsSync(packed)) return await run(packed, [String(port)], 'pipe');
    if (!existsSync(READY)) {
      console.log('Setting up the PowerPoint converter. This happens once and needs internet.');
      await run(process.env.FAVOR_PYTHON ?? 'python', ['-m', 'venv', '.venv']);
      await run(python, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '-r', 'requirements.txt']);
      await run(python, ['-c', "open('.venv/favor-ready', 'w').close()"]);
      console.log('The PowerPoint converter is ready.');
    }
    await run(python, [
      '-m', 'uvicorn', 'converter:app',
      '--host', '127.0.0.1', '--port', String(port), '--log-level', 'warning',
    ]);
  } catch (error) {
    if (stopping) return;
    console.log(`\nThe PowerPoint converter is not running (${error.message}).`);
    console.log('PDF files still work. Check that Python 3.10 or newer is installed, then start again.\n');
  }
}
