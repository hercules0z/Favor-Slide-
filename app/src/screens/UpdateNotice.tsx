import { isDesktop } from '../desktop';
import { t } from '../languages';
import type { Update } from '../updates';

/** Says that a newer version can be downloaded. Nothing is installed by itself. */
export function UpdateNotice({ update, onHide }: { update: Update; onHide(): void }) {
  const { version, size, installer, guide } = update;
  return (
    <section className="update-notice" aria-label={t('New version')}>
      <p role="status">
        {isDesktop
          ? t('Favor Slides {version} is ready. Download it ({size} MB), close Favor Slides, then open the file. Your presentations stay.', { version, size: Math.round(size / 1e6) })
          : t('Favor Slides {version} is ready. Your presentations stay.', { version })}
      </p>
      <div>
        <a className="button dark" href={isDesktop ? installer : guide} target="_blank" rel="noreferrer">
          {isDesktop ? t('Download') : t('How to update')}
        </a>
        <button type="button" className="button white" onClick={onHide}>
          {t('Not now')}
        </button>
      </div>
    </section>
  );
}
