import { LANGUAGES, t, type Language } from '../languages';
import { useOfflineState } from '../offline';
import { changeLanguage, useSettings } from '../settings';

export type Tab = 'slides' | 'check' | 'train' | 'choose';

const TABS: { tab: Tab; name: string }[] = [
  { tab: 'slides', name: 'My slides' },
  { tab: 'check', name: 'Voice check' },
  { tab: 'train', name: 'Train my voice' },
  { tab: 'choose', name: 'Present' },
];

export function AppHeader({ current, onChoose }: { current: Tab; onChoose(tab: Tab): void }) {
  const offline = useOfflineState();
  const { language } = useSettings();
  return (
    <header className="app-header">
      <div className="brand">
        <img src="./icon.svg" width="34" height="30" alt="" />
        <span>Favor Slides</span>
      </div>
      {offline && (
        <p className="offline-state" data-ready={offline === 'ready' || undefined}>
          {t(OFFLINE_WORDS[offline])}
        </p>
      )}
      <nav aria-label={t('Main')}>
        {TABS.map(({ tab, name }) => (
          <button
            key={tab}
            type="button"
            aria-current={tab === current ? 'page' : undefined}
            onClick={() => onChoose(tab)}
          >
            {t(name)}
          </button>
        ))}
      </nav>
      <select
        className="language"
        // In English too, so that anyone can find the way back.
        aria-label={language === 'en' ? 'Language' : `${t('Language')} (Language)`}
        value={language}
        onChange={(event) => changeLanguage(event.target.value as Language)}
      >
        {LANGUAGES.map(({ id, name }) => (
          <option key={id} value={id} lang={id}>
            {name}
          </option>
        ))}
      </select>
    </header>
  );
}

const OFFLINE_WORDS = {
  saving: 'Saving the app for use without internet…',
  ready: 'Ready to use without internet',
  failed: 'Not saved for use without internet yet. Reload to try again.',
};
