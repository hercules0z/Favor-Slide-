import { useCallback, useEffect, useRef, useState } from 'react';
import { GestureReader, type GestureEvents, type Hand, type Sight } from '../core/gestureReader';
import { t } from '../languages';

export type CameraStatus =
  | { state: 'off'; problem?: string }
  | { state: 'starting' }
  | { state: 'watching'; stream: MediaStream; isReady: boolean; sight: Sight; isDark: boolean };

type Answer =
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'hand'; hand: Hand | null; light: number; time: number; took: number };

/** Ten looks a second are enough for a sign, and leave time for listening. */
const LOOK_MS = 100;
const WIDTH = 640;
/** Measured with a real hand: signs were clear from a light of 40 of 255, and often lost near 10. */
const DARK = 30;

/** Watches for hand signs, only while the presenter has the camera on. */
export function useGestures(events: Omit<GestureEvents, 'onSight'>) {
  const [status, setStatus] = useState<CameraStatus>({ state: 'off' });
  const stopRunning = useRef<(() => void) | null>(null);
  const latest = useRef(events);
  useEffect(() => {
    latest.current = events;
  });

  const stop = useCallback((problem?: string) => {
    stopRunning.current?.();
    stopRunning.current = null;
    setStatus({ state: 'off', problem });
  }, []);

  const start = useCallback(async () => {
    stopRunning.current?.();
    let running = true;
    let stream: MediaStream | undefined;
    let worker: Worker | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    stopRunning.current = () => {
      running = false;
      clearTimeout(timer);
      worker?.terminate();
      stream?.getTracks().forEach((track) => track.stop());
    };
    setStatus({ state: 'starting' });

    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: WIDTH, height: 480 } });
    } catch (error) {
      console.error(error);
      if (running) stop(explain(error));
      return;
    }
    if (!running) return stream.getTracks().forEach((track) => track.stop());
    const camera = stream;
    camera.getVideoTracks()[0].addEventListener('ended', () => running && stop(t('The camera stopped. Turn it on again.')));

    const video = document.createElement('video');
    video.muted = true;
    video.srcObject = camera;
    const seen = { isReady: false, sight: 'nothing' as Sight, isDark: false };
    const show = (change: Partial<typeof seen>) =>
      setStatus({ state: 'watching', stream: camera, ...Object.assign(seen, change) });
    const setReady = (isReady: boolean) => show({ isReady });
    const reader = new GestureReader({
      onSight: (sight) => show({ sight }),
      onReady: () => (setReady(true), latest.current.onReady()),
      onSign: (sign) => (setReady(false), latest.current.onSign(sign)),
      onExpired: () => (setReady(false), latest.current.onExpired()),
    });
    const fail = (reason: unknown) => {
      console.error(reason);
      if (running) stop(t('Hand signs could not start. Use your voice or the buttons.'));
    };

    const watcher = new Worker(new URL('gestures/worker.js', document.baseURI), { type: 'module' });
    worker = watcher;
    const look = async () => {
      const time = performance.now();
      try {
        const picture = await createImageBitmap(video, { resizeWidth: WIDTH });
        if (running) watcher.postMessage({ picture, time }, [picture]);
        else picture.close();
      } catch (error) {
        fail(error);
      }
    };
    watcher.onerror = (event) => fail(event.message);
    watcher.onmessage = ({ data }: MessageEvent<Answer>) => {
      if (!running) return;
      if (data.type === 'failed') return fail(data.message);
      if (data.type === 'ready') {
        video.play().then(() => {
          if (!running) return;
          setReady(false);
          void look();
        }, fail);
        return;
      }
      // A little more light is needed to end the warning, so it does not flicker.
      const isDark = data.light < (seen.isDark ? DARK + 5 : DARK);
      if (isDark !== seen.isDark) show({ isDark });
      reader.see(data.hand, data.time);
      timer = setTimeout(look, Math.max(0, LOOK_MS - (performance.now() - data.time)));
    };
  }, [stop]);

  // Never leave the camera on after the screen closes.
  useEffect(() => () => stopRunning.current?.(), []);

  return { status, start, stop: useCallback(() => stop(), [stop]) };
}

function explain(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError') return t('The camera is blocked. Allow it for Favor Slides, then turn it on again.');
  if (name === 'NotFoundError') return t('No camera was found. Plug one in, then turn it on again.');
  return t('Another app may be using the camera. Close it, then turn it on again.');
}
