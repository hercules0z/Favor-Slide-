import { useEffect, useState } from 'react';
import { changeSettings, useSettings } from './settings';

export interface Update {
  version: string;
  /** Of the installer, in bytes. */
  size: number;
  installer: string;
  guide: string;
}

const LATER_MS = 7 * 24 * 60 * 60 * 1000;

/** A newer version of the program, or null. "Not now" hides it for a week. */
export function useUpdate() {
  const { updateLater } = useSettings();
  const [update, setUpdate] = useState<Update | null>(null);

  useEffect(() => {
    let current = true;
    const look = () =>
      fetch('updates')
        .then((response) => (response.ok ? response.json() : { update: null }))
        .then((news) => current && news.update && setUpdate(news.update))
        // An older program, or the development server, does not know about updates.
        .catch(() => {});
    void look();
    // The laptop may get its internet after the app opens.
    window.addEventListener('online', look);
    return () => {
      current = false;
      window.removeEventListener('online', look);
    };
  }, []);

  const isLater = updateLater?.version === update?.version && Date.now() < (updateLater?.until ?? 0);
  return {
    update: isLater ? null : update,
    hide: () =>
      update && changeSettings({ updateLater: { version: update.version, until: Date.now() + LATER_MS } }),
  };
}
