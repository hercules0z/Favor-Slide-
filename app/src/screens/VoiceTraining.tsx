import { useEffect, useState, useSyncExternalStore } from 'react';
import { capital, commands, quotePhrase } from '../core/phrases';
import { changeSettings, learnedFor, useSettings } from '../settings';
import { VoiceTrainer, type TrainingResult } from '../speech/VoiceTrainer';
import { MicNotice, MicProblem } from './MicPanel';
import { VoiceBars } from './VoiceBars';
import { t } from '../languages';

/** The presenter says each command a few times, and Favor learns how they sound. */
export function VoiceTraining({ onDone }: { onDone(): void }) {
  const settings = useSettings();
  const { language, wakePhrase } = settings;
  const COMMANDS = commands();
  const [level, setLevel] = useState(0);
  const [trainer] = useState(
    () =>
      new VoiceTrainer(wakePhrase, setLevel, ({ learned }) => {
        if (learned.length > 0) changeSettings({ training: { language, wakePhrase, learned } });
      }),
  );
  useEffect(() => trainer.close, [trainer]);
  const { phase, status, step, tries, hint, progress, result } = useSyncExternalStore(
    trainer.subscribe,
    trainer.getState,
  );

  const isOn = status.state === 'listening';
  const isBusy = phase === 'checking';
  const isPractising = phase === 'listening' || phase === 'thinking';
  const isTrained = learnedFor(settings).length > 0;
  const current = COMMANDS[Math.min(step, COMMANDS.length - 1)];

  return (
    <main className="check">
      <section className="check-say">
        <div>
          <p>
            {phase === 'done'
              ? t('The training is finished')
              : isBusy
                ? t('Playing your voice back to Favor, to check what it learned')
                : t('Say this the way you always speak')}
          </p>
          <h1>
            {phase === 'done'
              ? titleFor(result!)
              : isBusy
                ? t('Checking…')
                : quotePhrase(wakePhrase, current.say)}
          </h1>
          {isBusy && <progress value={progress} aria-label={t('Check')} />}
          <p role="status" className="check-hint">
            {phase === 'done' ? explain(result!) : hint}
          </p>
        </div>
        <div>
          <MicProblem status={status} />
          {phase === 'done' ? (
            <button type="button" className="button dark" onClick={trainer.start}>
              {t('Train again')}
            </button>
          ) : isOn ? (
            <div className="check-live">
              <VoiceBars level={level} />
              <button type="button" className="button dark" onClick={trainer.skip}>
                {t('Skip this one')}
              </button>
              {tries.some((some) => some.length > 0) && (
                <button type="button" className="link" onClick={() => void trainer.finish()}>
                  {t('Finish now')}
                </button>
              )}
            </div>
          ) : (
            !isBusy && (
              <>
                <button
                  type="button"
                  className="button dark"
                  disabled={status.state === 'starting'}
                  onClick={trainer.start}
                >
                  {status.state === 'starting' ? t('Getting ready…') : t('Start training')}
                </button>
                <MicNotice settings={{ ...settings, listening: 'laptop' }} />
              </>
            )
          )}
        </div>
      </section>

      <section className="check-side">
        <div>
          <h2>{t('Train my voice')}</h2>
          <p className="quiet">
            {t('Say each command two or three times. When Favor mishears you, it learns what your voice sounds like to it. It takes about three minutes, and once is enough on each laptop.')}
          </p>
        </div>

        <ul className="check-list">
          {COMMANDS.map(({ say }, i) => {
            const mine = tries[i] ?? [];
            const state =
              phase === 'off' || (isPractising && i > step)
                ? 'waiting'
                : isPractising && i === step
                  ? 'now'
                  : mine.filter(Boolean).length >= 2
                    ? 'heard'
                    : mine.length > 0
                      ? 'learning'
                      : 'skipped';
            return (
              <li key={say} data-state={state}>
                <span>{capital(say)}</span>
                <span>{state === 'now' ? t('Try {n}', { n: mine.length + 1 }) : t(STATE_WORDS[state])}</span>
              </li>
            );
          })}
        </ul>

        <p className="quiet">
          {t('Favor keeps only the words it learned, never your recordings. The training works with listening on this laptop, for “{wake}”. If you change that phrase, train again.', { wake: wakePhrase })}
        </p>
        {isTrained && phase !== 'checking' && (
          <div className="trained">
            <p>{t('Favor is trained for your voice.')}</p>
            <button
              type="button"
              className="link"
              onClick={() => changeSettings({ training: null })}
            >
              {t('Forget my training')}
            </button>
          </div>
        )}
        <button type="button" className="button dark" onClick={onDone}>
          {t('Back to my slides')}
        </button>
      </section>
    </main>
  );
}

function titleFor({ total, after, before }: TrainingResult): string {
  if (total === 0) return t('Nothing was heard');
  if (after > before) return t('Favor knows your voice better');
  return before === total ? t('Favor already understands you') : t('Favor could not learn more');
}

function explain({ total, before, after }: TrainingResult): string {
  if (total === 0) return t('Check your microphone, then train again.');
  if (after > before) {
    return t('Before, Favor understood {before} of your {total} tries. Now it understands {after}.', { before, total, after });
  }
  return before === total
    ? t('It understood all {total} tries, so there was nothing to change.', { total })
    : t('It understood {before} of your {total} tries, and nothing was changed. Move closer to the microphone, or change what you say before a command in Voice check.', { before, total });
}

const STATE_WORDS = { heard: 'Clear', learning: 'Practised', skipped: 'Skipped', waiting: 'Waiting' };
