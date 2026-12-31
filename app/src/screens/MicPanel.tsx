import type { Settings } from '../settings';
import type { SpeechStatus } from '../speech/SpeechEngine';
import { VoiceBars } from './VoiceBars';
import { t } from '../languages';

interface Props {
  status: SpeechStatus;
  level: number;
  settings: Settings;
  /** The sound comes from a phone. */
  isPhone: boolean;
  onStart(): void;
  onStop(): void;
}

export function MicPanel({ status, level, settings, isPhone, onStart, onStop }: Props) {
  const isOn = status.state !== 'off' && status.state !== 'blocked';
  const isLocal = isPhone || settings.listening === 'laptop';
  return (
    <section className="panel" aria-label={t('Microphone')}>
      <div className="mic-state" data-state={status.state}>
        <VoiceBars level={status.state === 'listening' && isLocal ? level : null} />
        <div>
          <h2>
            {status.state === 'listening' ? t('Say “{wake}”', { wake: settings.wakePhrase }) : t(TITLES[status.state])}
          </h2>
          <p>{isPhone ? t('Your phone is the microphone') : isLocal ? t('Works without internet') : t('Uses the online service')}</p>
        </div>
      </div>
      <MicProblem status={status} />
      {!isOn && <MicNotice settings={settings} />}
      <button
        type="button"
        className={isOn ? 'button navy' : 'button yellow'}
        onClick={isOn ? onStop : onStart}
      >
        {isOn ? t('Turn off microphone') : t('Turn on microphone')}
      </button>
    </section>
  );
}

/** Where the sound goes. Always on screen before the microphone is turned on. */
export const MicNotice = ({ settings }: { settings: Settings }) => (
  <p className="mic-notice">
    {settings.listening === 'laptop'
      ? t('Sound stays on this laptop and is never saved.')
      : t('While the microphone is on, your browser may send the sound to its speech service to turn it into words. Favor Slides never saves sound.')}
  </p>
);

export function MicProblem({ status }: { status: SpeechStatus }) {
  if (status.state === 'blocked') return <p role="alert">{status.message}</p>;
  if (status.state !== 'reconnecting') return null;
  return (
    <p role="alert">{t('The speech service cannot be reached. Trying again. Use the buttons for now.')}</p>
  );
}

const TITLES: Record<Exclude<SpeechStatus['state'], 'listening'>, string> = {
  off: 'Microphone is off',
  starting: 'Getting ready…',
  reconnecting: 'Not listening',
  blocked: 'Microphone is off',
};
