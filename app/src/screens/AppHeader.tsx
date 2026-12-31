import { useOfflineState } from '../offline';

export type Tab = 'slides' | 'check' | 'train' | 'choose';

const TABS: { tab: Tab; name: string }[] = [
  { tab: 'slides', name: 'My slides' },
  { tab: 'check', name: 'Voice check' },
  { tab: 'train', name: 'Train my voice' },
  { tab: 'choose', name: 'Present' },
];

export function AppHeader({ current, onChoose }: { current: Tab; onChoose(tab: Tab): void }) {
  const offline = useOfflineState();
  return (
    <header className="app-header">
      <div className="brand">
        <img src="./icon.svg" width="34" height="30" alt="" />
        <span>Favor Slides</span>
      </div>
      {offline && (
        <p className="offline-state" data-ready={offline === 'ready' || undefined}>
          {OFFLINE_WORDS[offline]}
        </p>
      )}
      <nav aria-label="Main">
        {TABS.map(({ tab, name }) => (
          <button
            key={tab}
            type="button"
            aria-current={tab === current ? 'page' : undefined}
            onClick={() => onChoose(tab)}
          >
            {name}
          </button>
        ))}
      </nav>
    </header>
  );
}

const OFFLINE_WORDS = {
  saving: 'Saving the app for use without internet…',
  ready: 'Ready to use without internet',
  failed: 'Not saved for use without internet yet. Reload to try again.',
};
