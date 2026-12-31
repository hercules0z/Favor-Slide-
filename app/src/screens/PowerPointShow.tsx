import { useEffect, useState } from 'react';
import {
  endShow, PowerPointControl, pictureUrl, readSlides, startShow,
  type PowerPointSlide, type PowerPointState,
} from '../show/powerPointControl';
import { ShowView } from './ShowView';

const EMPTY: PowerPointState = { status: 'no-powerpoint' };

/** Controls a show inside PowerPoint, so its animations and videos are kept. */
export function PowerPointShow({ onEnd }: { onEnd(): void }) {
  const [state, setState] = useState(EMPTY);
  const [isHelperHere, setIsHelperHere] = useState<boolean | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');
  const [show, setShow] = useState<{ control: PowerPointControl; slides: PowerPointSlide[] } | null>(null);

  useEffect(() => {
    const events = new EventSource('powerpoint/events');
    events.onopen = () => setIsHelperHere(true);
    events.onerror = () => setIsHelperHere(false);
    events.onmessage = ({ data }) => setState(JSON.parse(data));
    return () => events.close();
  }, []);

  useEffect(() => show?.control.follow(state), [show, state]);

  const start = async () => {
    setProblem('');
    setStarting(true);
    try {
      const slides = show?.slides ?? (await readSlides());
      await startShow();
      setShow((before) => before ?? { slides, control: new PowerPointControl(slides.length) });
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'PowerPoint did not start the show.');
    }
    setStarting(false);
  };

  if (show) {
    return (
      <ShowView
        name={state.name ?? 'PowerPoint'}
        notes={show.slides.map(({ notes }) => notes)}
        texts={show.slides}
        control={show.control}
        renderSlide={(slide, isCurrent) => (
          <img
            // The next slide goes blank while it loads, so it never shows the wrong one.
            key={isCurrent ? 'current' : slide}
            className="slide-picture"
            src={pictureUrl(slide)}
            alt={`Slide ${slide}`}
          />
        )}
        onEnd={() => {
          endShow().catch(console.error);
          onEnd();
        }}
      >
        {state.status !== 'showing' && (
          <section className="panel">
            <h2>PowerPoint</h2>
            <p>The show is not running in PowerPoint.</p>
            {problem && <p role="alert">{problem}</p>}
            <button type="button" className="button white" disabled={starting} onClick={() => void start()}>
              Start it again
            </button>
          </section>
        )}
      </ShowView>
    );
  }

  const isReady = state.status === 'ready' || state.status === 'showing';
  return (
    <div className="presenter connect">
      <h1>Present in PowerPoint</h1>
      <p>PowerPoint shows the slides, with their animations and videos. Favor listens and moves them.</p>
      {isHelperHere === false ? (
        <p role="alert">
          PowerPoint cannot be reached. This needs Windows, and the Favor Slides program running on
          this laptop.
        </p>
      ) : (
        <p role="status" className={isReady ? 'connect-state ready' : 'connect-state'}>
          {isReady ? `Ready: ${state.name}, ${state.total} slides` : ADVICE[state.status]}
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}
      <div className="back-next">
        <button type="button" className="button navy" onClick={onEnd}>
          Back to my slides
        </button>
        <button
          type="button"
          className="button yellow"
          disabled={!isReady || !isHelperHere || starting}
          onClick={() => void start()}
        >
          {starting ? 'Starting…' : 'Start the show'}
        </button>
      </div>
    </div>
  );
}

const ADVICE: Record<string, string> = {
  'no-powerpoint': 'Open your presentation in PowerPoint on this laptop.',
  'no-presentation':
    'PowerPoint is open. Now open your presentation in it. If you see “Protected View”, choose Enable Editing.',
};
