import { useEffect, useRef } from 'react';
import type { Sight } from '../core/gestureReader';
import { t } from '../languages';
import type { CameraStatus } from '../show/useGestures';

interface Props {
  status: CameraStatus;
  onStart(): void;
  onStop(): void;
}

/** Hand signs in place of the voice. The camera stays off until the presenter turns it on. */
export function CameraPanel({ status, onStart, onStop }: Props) {
  const isOn = status.state !== 'off';
  return (
    <section className="panel camera" data-on={isOn || undefined} aria-label={t('Hand signs (trial)')}>
      <h2>{t('Hand signs (trial)')}</h2>
      {status.state === 'watching' && (
        <>
          <Picture stream={status.stream} isReady={status.isReady} />
          <p className="camera-state" data-ready={status.isReady || undefined}>
            {status.isReady ? t('Open hand seen. Now make a sign.') : advice(status.sight, status.isDark)}
          </p>
        </>
      )}
      {status.state === 'starting' && <p>{t('Getting ready…')}</p>}
      {status.state === 'off' && status.problem && <p role="alert">{status.problem}</p>}
      <p>{t('Hold up an open hand for one second. Then:')}</p>
      <ul>
        <li>{t('Thumb up: next slide')}</li>
        <li>{t('Thumb down: go back')}</li>
        <li>{t('Closed fist: black screen, or back to the slide')}</li>
      </ul>
      {!isOn && <p>{t('Pictures stay on this laptop and are never saved.')}</p>}
      <button type="button" className="button navy" onClick={isOn ? onStop : onStart}>
        {isOn ? t('Turn off camera') : t('Turn on camera')}
      </button>
    </section>
  );
}

/** Says what is missing, so that nobody has to guess why nothing happens. */
function advice(sight: Sight, isDark: boolean): string {
  if (sight === 'open') return t('Open hand. Keep it still…');
  if (sight === 'hand') return t('Hand seen. Show your palm, with straight fingers.');
  if (isDark) return t('Too dark to see your hand. Turn on a light in front of you.');
  return t('No hand seen. Hold it up closer, with light on it.');
}

/** Lets the presenter see whether the camera can see the hand. */
function Picture({ stream, isReady }: { stream: MediaStream; isReady: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    video.current!.srcObject = stream;
  }, [stream]);
  return <video ref={video} data-ready={isReady || undefined} autoPlay muted playsInline aria-label={t('Your camera')} />;
}
