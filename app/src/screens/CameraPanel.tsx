import { useEffect, useRef } from 'react';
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
    <section className="panel camera" aria-label={t('Hand signs (trial)')}>
      <h2>{t('Hand signs (trial)')}</h2>
      {status.state === 'watching' && (
        <>
          <Picture stream={status.stream} isReady={status.isReady} />
          <p className="camera-state" data-ready={status.isReady || undefined}>
            {status.isReady ? t('Open hand seen. Now make a sign.') : t('Camera is on. Hold up an open hand.')}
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

/** Lets the presenter see whether the camera can see the hand. */
function Picture({ stream, isReady }: { stream: MediaStream; isReady: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    video.current!.srcObject = stream;
  }, [stream]);
  return <video ref={video} data-ready={isReady || undefined} autoPlay muted playsInline aria-label={t('Your camera')} />;
}
