// Packs the app into an installer for Windows: windows-app/out/FavorSlides-Setup.exe
// Usage: npm run build:desktop (on Windows, after "npm install" in ../windows-app)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { buildHelper } from './powerpoint.mjs';
import { pack } from './program-files.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const at = (...parts) => path.join(root, ...parts);
const work = at('windows-app', 'build');
const payload = path.join(work, 'payload');
const out = at('windows-app', 'out');
const run = (command, args, options) => execFileSync(command, args, { stdio: 'inherit', ...options });

rmSync(work, { recursive: true, force: true });
mkdirSync(payload, { recursive: true });
mkdirSync(out, { recursive: true });

console.log('Building the app…');
run('npm', ['run', 'build'], { cwd: at('app'), shell: true });
cpSync(at('app', 'dist'), path.join(payload, 'app', 'dist'), { recursive: true });
const server = await rolldown({
  input: at('windows-app', 'main.mjs'),
  platform: 'node',
  external: ['electron'],
});
await server.write({ dir: path.join(payload, 'app', 'scripts'), entryFileNames: '[name].mjs', chunkFileNames: '[name].mjs' });

console.log('Building the PowerPoint helper…');
await buildHelper();
cpSync(at('powerpoint-helper', 'bin'), path.join(payload, 'powerpoint-helper', 'bin'), { recursive: true });

console.log('Building the converter…');
const python = at('windows-app', '.venv', 'Scripts', 'python.exe');
if (!existsSync(python)) {
  run(process.env.FAVOR_PYTHON ?? 'python', ['-m', 'venv', at('windows-app', '.venv')]);
  run(python, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', 'pyinstaller', '-r', at('converter', 'requirements.txt')]);
}
// Every build of the same converter is a little different. Keeping the finished one means that
// an update does not bring it again for nothing.
const converterKey = createHash('sha256');
for (const file of readdirSync(at('converter')).filter((name) => /\.(py|txt)$/.test(name)).sort()) {
  converterKey.update(file).update(readFileSync(at('converter', file)));
}
converterKey.update(execFileSync(python, ['-m', 'pip', 'freeze', '--all'])).update(execFileSync(python, ['-VV']));
const kept = at('windows-app', '.converter');
const keptFor = path.join(kept, `${converterKey.digest('hex')}.key`);
if (!existsSync(keptFor)) {
  rmSync(kept, { recursive: true, force: true });
  run(python, [
    '-m', 'PyInstaller', '--noconfirm', '--log-level', 'WARN', '--name', 'favor-converter',
    '--distpath', kept, '--workpath', path.join(work, 'pyinstaller'), '--specpath', work,
    '--collect-data', 'pptx', at('converter', 'run.py'),
  ]);
  writeFileSync(keptFor, '');
}
cpSync(path.join(kept, 'favor-converter'), path.join(payload, 'favor-converter'), { recursive: true });

console.log('Collecting licenses…');
const licenses = path.join(payload, 'licenses');
mkdirSync(licenses);
const keep = (folder, name) => {
  for (const file of existsSync(folder) ? readdirSync(folder) : []) {
    if (/^(licen[sc]e|copying|notice)/i.test(file)) {
      cpSync(path.join(folder, file), path.join(licenses, `${name.replace(/[\\/]/g, '-')}-${file}`), { recursive: true });
    }
  }
};
cpSync(at('LICENSE'), path.join(licenses, 'Favor Slides.txt'));
const lock = JSON.parse(readFileSync(at('app', 'package-lock.json'), 'utf8'));
for (const [folder, { dev }] of Object.entries(lock.packages)) {
  if (folder && !dev) keep(at('app', folder), folder.replace(/^.*node_modules\//, ''));
}
const packages = at('windows-app', '.venv', 'Lib', 'site-packages');
for (const name of readdirSync(packages).filter((name) => name.endsWith('.dist-info'))) {
  keep(path.join(packages, name), name);
  keep(path.join(packages, name, 'licenses'), name);
}
const pythonHome = execFileSync(python, ['-c', 'import sys; print(sys.base_prefix)'], { encoding: 'utf8' }).trim();
keep(pythonHome, 'Python');
writeFileSync(path.join(licenses, 'READ ME.txt'), [
  'Favor Slides contains these programs and data, each under its own license:',
  '- Electron: see LICENSE.electron.txt and LICENSES.chromium.html beside Favor Slides.exe',
  '- Python: https://docs.python.org/3/license.html',
  '- Speech model vosk-model-small-en-us-0.15, Apache License 2.0: https://alphacephei.com/vosk/models',
  '  Voices for other languages are downloaded only when you choose them, from the same makers.',
  '- MediaPipe Tasks Vision and its gesture model, by Google, Apache License 2.0. Our copy is',
  '  changed: it does not send usage reports to Google.',
  '- The packages whose license files are in this folder.',
  '',
].join('\r\n'));

console.log('Packing…');
const { version } = JSON.parse(readFileSync(at('app', 'package.json'), 'utf8'));
run(python, [
  '-c',
  'import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])',
  at('app', 'public', 'icon-512.png'), path.join(work, 'icon.ico'),
]);
writeFileSync(path.join(payload, 'package.json'), JSON.stringify({
  name: 'favor-slides',
  productName: 'Favor Slides',
  version,
  description: 'Favor Slides',
  author: 'Favor Slides',
  type: 'module',
  main: 'boot.mjs',
}));
cpSync(at('windows-app', 'boot.mjs'), path.join(payload, 'boot.mjs'));
const tools = createRequire(at('windows-app', 'package.json'));
const { build } = tools('electron-builder');
await build({
  projectDir: at('windows-app'),
  win: ['nsis'],
  x64: true,
  publish: 'never',
  config: {
    appId: 'io.github.hercules0z.favorslides',
    productName: 'Favor Slides',
    electronVersion: tools('electron/package.json').version,
    directories: { app: payload, output: path.join(work, 'installer') },
    // The converter and the PowerPoint helper are programs, which must be real files.
    asar: false,
    npmRebuild: false,
    electronLanguages: ['en-US'],
    win: { icon: path.join(work, 'icon.ico') },
    nsis: {
      artifactName: 'FavorSlides-Setup.exe',
      // For this user only, so it needs no administrator.
      oneClick: true,
      perMachine: false,
      createDesktopShortcut: 'always',
    },
  },
});
const packed = await pack(payload, out, { version, electron: tools('electron/package.json').version });
console.log(`Files for the Update button: ${packed.files}, ${(packed.size / 1e6).toFixed(0)} MB`);
const installer = path.join(out, 'FavorSlides-Setup.exe');
cpSync(path.join(work, 'installer', 'FavorSlides-Setup.exe'), installer);
const bytes = readFileSync(installer);
const sum = createHash('sha256').update(bytes).digest('hex');
writeFileSync(`${installer}.sha256`, `${sum}  FavorSlides-Setup.exe\n`);
console.log(`\n${installer}\n${(bytes.length / 1e6).toFixed(0)} MB, SHA-256 ${sum}`);
