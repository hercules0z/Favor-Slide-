// Starts the newest version of Favor Slides that is on this computer.
// The installer brings one version, beside this file. The Update button puts newer ones in
// "versions". If a new version cannot start, the one before it starts again.
// Updates cannot replace this file, so it stays small. See BOOT in ../app/scripts/program-files.mjs.
import { app } from 'electron';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TRIES = 2;
const installed = path.dirname(fileURLToPath(import.meta.url));
const versions = process.env.FAVOR_VERSIONS ?? path.join(process.resourcesPath, 'versions');
const file = path.join(versions, 'current.json');

const isVersion = (text) => /^\d+\.\d+\.\d+$/.test(text ?? '');
const main = (root) => path.join(root, 'app', 'scripts', 'main.mjs');

/**
 * version: the one to start, or null for the installed one. good: it has worked. tries: starts
 * before it worked. before: the one that worked before it. bad: one that could not start.
 */
function read() {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function write(choice) {
  writeFileSync(`${file}.new`, JSON.stringify(choice));
  renameSync(`${file}.new`, file);
}

const goBack = ({ version, before }) => write({ version: before ?? null, good: true, tries: 0, before: null, bad: version });

/** An installer that ran after an update may have brought something newer. */
function isNewerThanInstalled(version) {
  const own = JSON.parse(readFileSync(path.join(installed, 'package.json'), 'utf8')).version;
  return version.localeCompare(own, 'en', { numeric: true }) > 0;
}

/** The folder of the version to start. */
function findRoot() {
  // At most: the new one, the one before it, and then the installed one.
  for (let i = 0; i < 2; i++) {
    const choice = read();
    if (!isVersion(choice?.version) || !isNewerThanInstalled(choice.version)) return installed;
    const root = path.join(versions, choice.version);
    if (existsSync(main(root)) && (choice.good || choice.tries < TRIES)) {
      if (!choice.good) write({ ...choice, tries: choice.tries + 1 });
      return root;
    }
    goBack(choice);
  }
  return installed;
}

function restart() {
  app.relaunch();
  app.quit();
}

// The first one to start keeps running. Another one only shows its window.
if (app.requestSingleInstanceLock()) {
  let root = installed;
  try {
    root = findRoot();
  } catch (error) {
    console.error(error);
  }
  globalThis.favorProgram = {
    root,
    versions,
    electron: process.versions.electron,
    badVersion: () => read()?.bad ?? null,
    restart,
    /** The window is open and shows the app, so this version works. */
    started() {
      if (root === installed) return;
      try {
        // An update may already be waiting for the next start.
        const choice = read();
        if (choice?.version !== path.basename(root)) return;
        write({ ...choice, good: true, tries: 0, before: null });
        for (const name of readdirSync(versions)) {
          if (isVersion(name) && name !== path.basename(root)) {
            rmSync(path.join(versions, name), { recursive: true, force: true });
          }
        }
      } catch (error) {
        console.error(error);
      }
    },
  };
  try {
    await import(pathToFileURL(main(root)).href);
  } catch (error) {
    if (root === installed) throw error;
    console.error(error);
    goBack(read());
    app.relaunch();
    app.exit(1);
  }
} else {
  app.quit();
}
