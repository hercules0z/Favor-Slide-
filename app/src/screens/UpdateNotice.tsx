import { isDesktop } from '../desktop';
import { t } from '../languages';
import type { useUpdate } from '../updates';

const inMegabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));

type Updates = ReturnType<typeof useUpdate>;

/** Offers a newer version. Nothing is collected or started before the presenter asks. */
export function UpdateNotice({ update, progress, collect, restart, hide }: Updates) {
  if (!update) return null;
  const { version, size, installer, guide, parts } = update;

  const later = (
    <button type="button" className="button white" onClick={hide}>
      {t('Not now')}
    </button>
  );
  const download = (
    <a className="button dark" href={isDesktop ? installer : guide} target="_blank" rel="noreferrer">
      {isDesktop ? t('Download') : t('How to update')}
    </a>
  );

  return (
    <section className="update-notice" aria-label={t('New version')}>
      {progress.state === 'collecting' ? (
        <>
          <p role="status">
            {t('Updating: {done} of {size} MB. You can keep working.', { done: Math.round(progress.done / 1e6), size: inMegabytes(progress.size) })}
          </p>
          {/* When everything is collected, the new version is still being put together. */}
          <progress value={progress.done < progress.size ? progress.done / progress.size : undefined} aria-label={t('Update')} />
        </>
      ) : progress.state === 'ready' || progress.state === 'restarting' ? (
        <>
          <p role="status">
            {t('The update is ready. Restart now, or it starts the next time you open Favor Slides.')}
          </p>
          <button type="button" className="button dark" disabled={progress.state === 'restarting'} onClick={restart}>
            {t('Restart now')}
          </button>
        </>
      ) : progress.state === 'failed' ? (
        <>
          <p role="alert">{t('The update did not finish. Nothing has changed. Check your internet, then try again.')}</p>
          <div>
            <button type="button" className="button dark" onClick={collect}>
              {t('Try again')}
            </button>
            {later}
          </div>
        </>
      ) : isDesktop && parts !== undefined ? (
        <>
          <p role="status">
            {t('Favor Slides {version} is ready ({size} MB). Your presentations stay.', { version, size: inMegabytes(parts) })}
          </p>
          <div>
            <button type="button" className="button dark" onClick={collect}>
              {t('Update now')}
            </button>
            {later}
          </div>
        </>
      ) : (
        <>
          <p role="status">
            {isDesktop
              ? t('Favor Slides {version} is ready. Download it ({size} MB), close Favor Slides, then open the file. Your presentations stay.', { version, size: inMegabytes(size) })
              : t('Favor Slides {version} is ready. Your presentations stay.', { version })}
          </p>
          <div>
            {download}
            {later}
          </div>
        </>
      )}
    </section>
  );
}

/** At the end of the first page: which version this is, and a button to look for a newer one. */
export function VersionLine({ current, check, checkNow }: Updates) {
  if (!current) return null;
  return (
    <footer className="version">
      <span>{t('Favor Slides {version}', { version: current })}</span>
      <button type="button" className="link" disabled={check === 'checking'} onClick={checkNow}>
        {t('Check for updates')}
      </button>
      <span role="status">
        {check === 'checking' && t('Checking…')}
        {check === 'newest' && t('You have the newest version.')}
        {check === 'failed' && t('Could not check. Is this laptop connected to the internet?')}
      </span>
    </footer>
  );
}
