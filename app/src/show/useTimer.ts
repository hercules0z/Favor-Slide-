import { useCallback, useEffect, useRef, useState } from 'react';

/** Counts the seconds of a talk. Uses the clock, so a sleepy window does not lose time. */
export function useTimer() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const before = useRef(0);
  const touched = useRef(false);

  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now();
    const passed = () => before.current + (Date.now() - startedAt) / 1000;
    const timer = setInterval(() => setSeconds(Math.floor(passed())), 250);
    return () => {
      clearInterval(timer);
      before.current = passed();
    };
  }, [running]);

  const toggle = useCallback(() => {
    touched.current = true;
    setRunning((value) => !value);
  }, []);

  /** Starts with the first slide move, unless the presenter already used the timer. */
  const startOnce = useCallback(() => {
    if (touched.current) return;
    touched.current = true;
    setRunning(true);
  }, []);

  return { seconds, running, toggle, startOnce };
}

export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
