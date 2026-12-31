// Packs the app into one Windows program: windows-app/out/FavorSlides.exe
// Usage: npm run build:exe (on Windows, after the app has run once with npm start)
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { buildHelper, COMPILER } from './powerpoint.mjs';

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
const server = await rolldown({ input: at('app', 'scripts', 'serve.mjs'), platform: 'node' });
await server.write({ dir: path.join(payload, 'app', 'scripts'), entryFileNames: '[name].mjs', chunkFileNames: '[name].mjs' });
cpSync(process.execPath, path.join(payload, 'node.exe'));

console.log('Building the PowerPoint helper…');
await buildHelper();
cpSync(at('powerpoint-helper', 'bin'), path.join(payload, 'powerpoint-helper', 'bin'), { recursive: true });

console.log('Building the converter…');
const python = at('windows-app', '.venv', 'Scripts', 'python.exe');
if (!existsSync(python)) {
  run(process.env.FAVOR_PYTHON ?? 'python', ['-m', 'venv', at('windows-app', '.venv')]);
  run(python, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', 'pyinstaller', '-r', at('converter', 'requirements.txt')]);
}
run(python, [
  '-m', 'PyInstaller', '--noconfirm', '--log-level', 'WARN', '--name', 'favor-converter',
  '--distpath', payload, '--workpath', path.join(work, 'pyinstaller'), '--specpath', work,
  '--collect-data', 'pptx', at('converter', 'run.py'),
]);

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
keep(path.dirname(process.execPath), 'Node.js');
writeFileSync(path.join(licenses, 'READ ME.txt'), [
  'Favor Slides contains these programs and data, each under its own license:',
  `- Node.js ${process.version}: https://github.com/nodejs/node/blob/${process.version}/LICENSE`,
  '- Python: https://docs.python.org/3/license.html',
  '- Speech model vosk-model-small-en-us-0.15, Apache License 2.0: https://alphacephei.com/vosk/models',
  '- The packages whose license files are in this folder.',
  '',
].join('\r\n'));

console.log('Packing…');
const { version } = JSON.parse(readFileSync(at('app', 'package.json'), 'utf8'));
const zip = path.join(work, 'payload.zip');
run(path.join(process.env.WINDIR, 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', payload, '.']);
const digest = createHash('sha256').update(readFileSync(zip)).digest('hex').slice(0, 8);
writeFileSync(path.join(work, 'version.txt'), `${version}-${digest}`);
writeFileSync(path.join(work, 'version.cs'), `[assembly: System.Reflection.AssemblyVersion("${version}.0")]`);
run(python, ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2], sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])',
  at('app', 'public', 'icon-512.png'), path.join(work, 'icon.ico')]);
const program = path.join(out, 'FavorSlides.exe');
run(COMPILER, [
  '/nologo', '/optimize', '/target:winexe', '/platform:x64', `/out:${program}`,
  `/win32icon:${path.join(work, 'icon.ico')}`,
  `/resource:${zip},payload`, `/resource:${path.join(work, 'version.txt')},version`,
  '/reference:System.IO.Compression.dll', '/reference:System.IO.Compression.FileSystem.dll',
  at('windows-app', 'FavorSlides.cs'), path.join(work, 'version.cs'),
]);
const bytes = readFileSync(program);
const sum = createHash('sha256').update(bytes).digest('hex');
writeFileSync(`${program}.sha256`, `${sum}  FavorSlides.exe\n`);
console.log(`\n${program}\n${(bytes.length / 1e6).toFixed(0)} MB, SHA-256 ${sum}`);
