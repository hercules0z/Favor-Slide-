import { t } from '../languages';

/** PowerPoint can be controlled only on Windows. */
export function PowerPointOffer({ onPowerPoint }: { onPowerPoint(): void }) {
  if (!navigator.userAgent.includes('Windows')) return null;
  return (
    <div className="powerpoint-offer">
      <p>
        <strong>{t('Slides with animations or videos?')}</strong>{' '}
        {t('Present them in PowerPoint itself, and move them with your voice.')}
      </p>
      <button type="button" className="button light" onClick={onPowerPoint}>
        {t('Present in PowerPoint')}
      </button>
    </div>
  );
}
