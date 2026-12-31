import { useCallback, useEffect, useState } from 'react';
import { changeSettings, useSettings } from './settings';

export interface Update {
  version: string;
  /** Of the installer, in bytes. */
  size: number;
  installer: string;
  guide: string;
  /** Bytes to collect when the program can update itself. */
  parts?: number;
}

export type Progress =
  | { state: 'idle' }
  | { state: 'collecting'; version: string; done: number; size: number }
  | { state: 'ready' | 'failed'; version: string }
  | { state: 'restarting' };

export type Check = 'none' | 'checking' | 'newest' | 'failed';

const LATER_MS = 7 * 24 * 60 * 60 * 1000;
const PROGRESS_MS = 500;

async function ask<T>(address: string, method = 'GET'): Promise<T> {
  const response = await fetch(address, { method });
  if (!response.ok) throw new Error(`${address}: ${response.status}`);
  return response.json();
}

/** A newer version of the program, or null. "Not now" hides it for a week. */
export function useUpdate() {
  const { updateLater } = useSettings();
  const [update, setUpdate] = useState<Update | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [check, setCheck] = useState<Check>('none');
  const [progress, setProgress] = useState<Progress>({ state: 'idle' });

  const look = useCallback(async () => {
    const news = await ask<{ current?: string; update: Update | null; failed?: boolean }>('updates');
    if (news.current) setCurrent(news.current);
    if (news.update) setUpdate(news.update);
    return news;
  }, []);

  useEffect(() => {
    // An older program, or the development server, does not know about updates.
    const quietly = () => void look().catch(() => {});
    quietly();
    // The laptop may get its internet after the app opens.
    window.addEventListener('online', quietly);
    return () => window.removeEventListener('online', quietly);
  }, [look]);

  // The program goes on collecting when this page is reloaded.
  useEffect(() => {
    ask<Progress>('updates/progress').then(setProgress, () => {});
  }, []);
  const isCollecting = progress.state === 'collecting';
  useEffect(() => {
    if (!isCollecting) return;
    const timer = setInterval(() => ask<Progress>('updates/progress').then(setProgress, () => {}), PROGRESS_MS);
    return () => clearInterval(timer);
  }, [isCollecting]);

  const failed = () => setProgress({ state: 'failed', version: update?.version ?? '' });
  const isLater = updateLater?.version === update?.version && Date.now() < (updateLater?.until ?? 0);
  return {
    update: isLater && progress.state === 'idle' ? null : update,
    current,
    check,
    progress,
    hide: () =>
      update && changeSettings({ updateLater: { version: update.version, until: Date.now() + LATER_MS } }),
    /** The presenter asks, so "Not now" from before does not count. */
    checkNow: () => {
      setCheck('checking');
      look().then(
        (news) => {
          if (news.update) changeSettings({ updateLater: null });
          setCheck(news.failed ? 'failed' : news.update ? 'none' : 'newest');
        },
        () => setCheck('failed'),
      );
    },
    collect: () => void ask<Progress>('updates/collect', 'POST').then(setProgress, failed),
    restart: () => {
      setProgress({ state: 'restarting' });
      ask('updates/restart', 'POST').catch(failed);
    },
  };
}
