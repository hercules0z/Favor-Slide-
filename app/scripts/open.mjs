import { spawn } from 'node:child_process';

export async function isAppRunning(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return (await response.text()).includes('<title>Favor Slides</title>');
  } catch {
    return false;
  }
}

export function openInChrome(url) {
  if (process.platform !== 'win32') return;
  spawn('cmd', ['/c', 'start', '', 'chrome', url], { stdio: 'ignore' });
}
