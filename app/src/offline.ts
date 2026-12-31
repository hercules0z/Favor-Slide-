import { useSyncExternalStore } from 'react';
import { isDesktop } from './desktop';

type OfflineState = 'saving' | 'ready' | 'failed';

let state: OfflineState | null = null;
const watchers = new Set<() => void>();

function change(next: OfflineState): void {
  state = next;
  watchers.forEach((watcher) => watcher());
}

const RETRY_UPDATE_MS = 3000;
let holds = 0;

/** Keeps a new version of the app away, for example during a show. Returns the release. */
export function holdUpdates(): () => void {
  holds++;
  return () => void holds--;
}

/** Saves the app, with its speech model, so that it opens without internet. */
export async function saveForOffline(): Promise<void> {
  // The Windows app is on the laptop already. The development server has no such file.
  if (isDesktop || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  change('saving');
  // The new version asks before it loads this page again.
  navigator.serviceWorker.addEventListener('message', ({ data, ports }) => {
    if (data === 'may-update') ports[0].postMessage(holds === 0);
  });
  navigator.serviceWorker.startMessages();
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    setInterval(() => {
      if (holds === 0) registration.waiting?.postMessage('update');
    }, RETRY_UPDATE_MS);
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && !registration.active) change('failed');
    });
    await navigator.serviceWorker.ready;
    change('ready');
  } catch (error) {
    console.error(error);
    change('failed');
  }
}

/** Null when this copy of the app cannot work offline, as in development. */
export const useOfflineState = () =>
  useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => state,
  );
