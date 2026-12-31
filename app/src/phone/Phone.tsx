import { useCallback, useEffect, useRef, useState } from 'react';
import { gatherAddresses, type FromPhone, type PhoneCommand, type ShowState, type ToPhone } from './messages';
import { isLanguage, setLanguage, t } from '../languages';

type Mic = 'off' | 'starting' | 'on';

/** The page on the phone: wireless microphone and remote. */
export function Phone({ secret }: { secret: string }) {
  const [show, setShow] = useState<ShowState | null>(null);
  const [link, setLink] = useState<'joining' | 'joined' | 'lost' | 'closed'>('joining');
  const [mic, setMic] = useState<Mic>('off');
  const [problem, setProblem] = useState('');
  const connection = useRef<RTCPeerConnection | null>(null);
  const microphone = useRef<MediaStream | null>(null);

  const send = useCallback(
    async (message: FromPhone) => {
      const response = await fetch(`send?secret=${encodeURIComponent(secret)}`, {
        method: 'POST',
        body: JSON.stringify(message),
      });
      if (!response.ok) throw new Error(`Laptop: ${response.status}`);
    },
    [secret],
  );

  const stopMic = useCallback(() => {
    microphone.current?.getTracks().forEach((track) => track.stop());
    microphone.current = null;
    connection.current?.close();
    connection.current = null;
    setMic('off');
  }, []);

  useEffect(() => {
    const events = new EventSource(`events?secret=${encodeURIComponent(secret)}`);
    events.onopen = () => setLink('joined');
    events.onerror = () => {
      // The browser tries again by itself, unless the laptop refused.
      setLink((now) =>
        now === 'closed' || events.readyState === EventSource.CLOSED ? 'closed' : 'lost',
      );
      stopMic();
    };
    events.onmessage = ({ data }) => {
      const message: ToPhone = JSON.parse(data);
      if (message.type === 'state') {
        if (isLanguage(message.language)) setLanguage(message.language);
        setShow(message);
      }
      else if (message.type === 'answer') {
        void connection.current?.setRemoteDescription({ type: 'answer', sdp: message.sdp });
      } else {
        events.close();
        stopMic();
        setLink('closed');
      }
    };
    return () => {
      events.close();
      stopMic();
    };
  }, [secret, stopMic]);

  useScreenAwake(link === 'joined');

  const startMic = async () => {
    setProblem('');
    setMic('starting');
    try {
      const sound = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true },
      });
      microphone.current = sound;
      const peer = new RTCPeerConnection();
      connection.current = peer;
      sound.getTracks().forEach((track) => peer.addTrack(track, sound));
      peer.onconnectionstatechange = () => {
        if (connection.current !== peer) return;
        if (peer.connectionState === 'connected') setMic('on');
        if (peer.connectionState === 'failed') {
          stopMic();
          setProblem(t('The sound cannot reach the laptop on this Wi-Fi. The buttons still work.'));
        }
      };
      await peer.setLocalDescription(await peer.createOffer());
      await send({ type: 'offer', sdp: await gatherAddresses(peer) });
    } catch (error) {
      console.error(error);
      stopMic();
      setProblem(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? t('The phone blocked the microphone. Allow it for this page, then try again.')
          : t('The microphone did not start. Try again. The buttons still work.'),
      );
    }
  };

  const mute = () => {
    stopMic();
    send({ type: 'mic-off' }).catch(console.error);
  };

  const press = (type: PhoneCommand['type']) => {
    setProblem('');
    send({ type: 'command', command: { type } }).catch(() =>
      setProblem(t('The laptop did not answer. Check the Wi-Fi.')),
    );
  };

  if (link === 'closed' || !secret) {
    return (
      <main className="phone">
        <h1>{t('This phone is not connected')}</h1>
        <p>{t('On the laptop, choose Connect a phone, then point the camera at the new code.')}</p>
      </main>
    );
  }

  return (
    <main className="phone">
      <header>
        <h1>{show?.name ?? 'Favor Slides'}</h1>
        <p>
          {link === 'joined'
            ? show
              ? t('Connected. Slide {n} of {total}', { n: show.slide, total: show.total })
              : t('Connected to your laptop')
            : link === 'lost'
              ? t('Connection lost. Trying again…')
              : t('Connecting…')}
        </p>
      </header>

      <div className="phone-heard" data-on={mic === 'on' || undefined}>
        <svg width="220" height="196" viewBox="0 0 220 196" aria-hidden="true">
          <path
            d="M22 0h176a22 22 0 0 1 22 22v118a22 22 0 0 1-22 22H76l-34 34v-34H22a22 22 0 0 1-22-22V22A22 22 0 0 1 22 0z"
            fill="currentColor"
          />
          <g fill="#14264A">
            <rect x="46" y="66" width="12" height="30" rx="6" />
            <rect x="70" y="48" width="12" height="66" rx="6" />
            <rect x="94" y="34" width="12" height="94" rx="6" />
            <rect x="118" y="52" width="12" height="58" rx="6" />
            <rect x="142" y="42" width="12" height="78" rx="6" />
            <rect x="166" y="68" width="12" height="26" rx="6" />
          </g>
        </svg>
        <div role="status">
          <p className="phone-said">{show?.said ?? t('Ready')}</p>
          <p className={show?.acted ? 'phone-did acted' : 'phone-did'}>{show?.did}</p>
        </div>
      </div>

      <div className="phone-buttons">
        {problem && <p role="alert">{problem}</p>}
        <div>
          <button type="button" className="button navy big" onClick={() => press('back')}>
            {t('Back')}
          </button>
          <button type="button" className="button white big" onClick={() => press('next')}>
            {t('Next')}
          </button>
        </div>
        <div>
          <button
            type="button"
            className="button navy"
            onClick={() => press(show?.black ? 'resume' : 'black')}
          >
            {show?.black ? t('Resume') : t('Black screen')}
          </button>
          <button
            type="button"
            className={mic === 'off' ? 'button yellow' : 'button navy'}
            disabled={mic === 'starting'}
            onClick={mic === 'on' ? mute : () => void startMic()}
          >
            {mic === 'on' ? t('Mute Favor') : mic === 'starting' ? t('Starting…') : t('Use microphone')}
          </button>
        </div>
        <p className="phone-note">
          {t('The sound goes only to your laptop and is never saved. Keep this page open.')}
        </p>
      </div>
    </main>
  );
}

/** A sleeping phone stops sending sound. */
function useScreenAwake(wanted: boolean) {
  useEffect(() => {
    if (!wanted) return;
    let lock: WakeLockSentinel | undefined;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then((got) => (lock = got), () => {});
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, [wanted]);
}
