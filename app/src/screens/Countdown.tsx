import { useEffect, useState } from 'react';
import { formatTime } from '../show/useTimer';
import { t } from '../languages';

const SHOW_END_MS = 15_000;

/** A countdown that everyone can see. "Time is up" stays for a short while. */
export function Countdown({ ends }: { ends: number | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (ends === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, [ends]);

  if (ends === null || now > ends + SHOW_END_MS) return null;
  const left = Math.ceil((ends - now) / 1000);
  return (
    <div className="countdown" role="timer" aria-label={t('Countdown')}>
      {left > 0 ? formatTime(left) : t('Time is up')}
    </div>
  );
}
