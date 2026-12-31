import '@fontsource-variable/schibsted-grotesk/wght.css';
import './styles.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { listDecks, type SavedDeck } from './library/library';
import { holdUpdates, saveForOffline } from './offline';
import { AppHeader, type Tab } from './screens/AppHeader';
import { ChooseDeck } from './screens/ChooseDeck';
import { Home } from './screens/Home';
import { PowerPointShow } from './screens/PowerPointShow';
import { Presenter } from './screens/Presenter';
import { Projector } from './screens/Projector';
import { UpdateNotice, VersionLine } from './screens/UpdateNotice';
import { VoiceDownload } from './screens/VoiceDownload';
import { VoiceCheck } from './screens/VoiceCheck';
import { VoiceTraining } from './screens/VoiceTraining';
import { useSettings } from './settings';
import { t } from './languages';
import { readProjectorShowId } from './show/link';
import { useUpdate } from './updates';

function App() {
  const { language, voiceChecked } = useSettings();
  const [screen, setScreen] = useState<Tab | 'present' | 'powerpoint'>('slides');
  const [deck, setDeck] = useState<SavedDeck | null>(null);
  const [decks, setDecks] = useState<SavedDeck[] | null>(null);
  const [isUnreadable, setIsUnreadable] = useState(false);
  const updates = useUpdate();

  useEffect(() => {
    listDecks().then(
      // Keeps a presentation that was added while the others were being read.
      (saved) => setDecks((added) => [...(added ?? []), ...saved]),
      (error) => {
        console.error(error);
        setDecks((added) => added ?? []);
        setIsUnreadable(true);
      },
    );
  }, []);

  const isBusy = screen !== 'slides' && screen !== 'choose';
  useEffect(() => (isBusy ? holdUpdates() : undefined), [isBusy]);

  const openTab = (tab: Tab) => {
    setDeck(null);
    setScreen(tab);
  };
  const goHome = () => openTab('slides');
  const present = (chosen: SavedDeck) => {
    setDeck(chosen);
    // The first talk on this laptop starts with the voice check.
    setScreen(voiceChecked ? 'present' : 'check');
  };
  const openPowerPoint = () => setScreen('powerpoint');

  if (screen === 'present') return deck && <Presenter saved={deck} onEnd={goHome} />;
  if (screen === 'powerpoint') return <PowerPointShow onEnd={goHome} />;
  return (
    <div className="app">
      <AppHeader current={screen} onChoose={openTab} />
      <UpdateNotice {...updates} />
      <VoiceDownload language={language} />
      {screen === 'slides' && (
        <Home
          decks={decks}
          setDecks={setDecks}
          isUnreadable={isUnreadable}
          onPowerPoint={openPowerPoint}
          onPresent={present}
        />
      )}
      {screen === 'slides' && <VersionLine {...updates} />}
      {screen === 'check' && (
        <VoiceCheck
          key={language}
          deckName={deck?.name ?? null}
          onHome={goHome}
          onPresent={() => setScreen('present')}
        />
      )}
      {screen === 'train' && <VoiceTraining key={language} onDone={goHome} />}
      {screen === 'choose' && (
        <ChooseDeck
          decks={decks}
          onSlides={goHome}
          onPowerPoint={openPowerPoint}
          onPresent={present}
        />
      )}
    </div>
  );
}

const showId = readProjectorShowId();
if (showId) document.title = t('Favor Slides projector');
else void saveForOffline();

createRoot(document.getElementById('root')!).render(
  <StrictMode>{showId ? <Projector showId={showId} /> : <App />}</StrictMode>,
);
