// Favor Slides as a desktop app: its own window, and the projector view on the second screen.
// boot.mjs starts this file. ../app/scripts/build-desktop.mjs packs this with the app, the converter and the installer.
import { app, BrowserWindow, dialog, Menu, powerSaveBlocker, screen, session, shell } from 'electron';

// Always the same port, because the saved presentations belong to this address. It is
// not the port of "npm start", so both can run. The converter and phone use the next two.
const PORT = Number(process.env.FAVOR_PORT ?? 4721);
const ADDRESS = `http://localhost:${PORT}`;

let mainWindow = null;

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start).catch((error) => {
    console.error(error);
    dialog.showErrorBox(
      'Favor Slides could not start',
      error.code === 'EADDRINUSE'
        ? `Another program is using port ${error.port}. Restart the computer, then open Favor Slides again.`
        : String(error.message ?? error),
    );
    app.exit(1);
  });
} else {
  app.quit();
}

async function start() {
  // Read when the server is loaded, so it must be set first.
  process.env.FAVOR_DATA = app.getPath('userData');
  const { serve } = await import('../app/scripts/serve.mjs');
  await serve(PORT);

  Menu.setApplicationMenu(null);
  allowOnlyWhatIsNeeded();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 420,
    minHeight: 480,
    show: false,
    backgroundColor: '#EEF2F7',
    // The projector window may cover this one, and listening must go on.
    webPreferences: { backgroundThrottling: false },
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('closed', () => app.quit());
  guard(mainWindow.webContents);
  mainWindow.webContents.setWindowOpenHandler(openWindow);
  mainWindow.webContents.on('did-create-window', setUpProjector);
  await mainWindow.loadURL(ADDRESS);
  // Set by boot.mjs. This version works, so it stays.
  globalThis.favorProgram?.started();
}

const isOurs = (url) => URL.canParse(url) && new URL(url).origin === ADDRESS;

/** Only the app itself may use the microphone and the camera, and nothing may use the location. */
function allowOnlyWhatIsNeeded() {
  const allowed = ['media', 'fullscreen', 'screen-wake-lock'];
  session.defaultSession.setPermissionRequestHandler((_contents, permission, answer, details) => {
    answer(allowed.includes(permission) && isOurs(details.requestingUrl));
  });
  session.defaultSession.setPermissionCheckHandler(
    (_contents, permission, origin) => allowed.includes(permission) && isOurs(origin),
  );
}

/** The windows show only the app. Other pages open in the browser. */
function guard(contents) {
  contents.on('will-navigate', (event, url) => {
    if (!isOurs(url)) event.preventDefault();
  });
}

function openWindow({ url }) {
  if (isOurs(url) && new URL(url).searchParams.has('projector')) {
    const projector = findProjector();
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        ...(projector ? projector.bounds : besideTheControls()),
        title: 'Favor Slides projector',
        backgroundColor: '#000000',
        webPreferences: { backgroundThrottling: false },
      },
    };
  }
  if (url.startsWith('https://')) void shell.openExternal(url);
  return { action: 'deny' };
}

/** A screen without the presenter's window. Undefined when there is only one screen. */
function findProjector() {
  const laptop = screen.getDisplayMatching(mainWindow.getBounds());
  return screen.getAllDisplays().find(({ id }) => id !== laptop.id);
}

/** With one screen, over the presenter's copy of the slide, so the controls stay in view. */
function besideTheControls() {
  const { x, y, width } = screen.getDisplayMatching(mainWindow.getBounds()).workArea;
  const wide = Math.round(Math.min(960, width * 0.55));
  return { x, y, width: wide, height: Math.round((wide * 9) / 16) };
}

function setUpProjector(window) {
  guard(window.webContents);
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const fillsScreen = findProjector() !== undefined;
  window.webContents.on('did-finish-load', () => {
    if (!fillsScreen) return;
    // The same as a click on the slide, which fills the screen in the browser.
    window.webContents
      .executeJavaScript('document.documentElement.requestFullscreen()', true)
      .catch(console.error);
    // The keyboard and the controls stay on the laptop.
    mainWindow.focus();
  });
  const awake = powerSaveBlocker.start('prevent-display-sleep');
  window.on('closed', () => powerSaveBlocker.stop(awake));
}
