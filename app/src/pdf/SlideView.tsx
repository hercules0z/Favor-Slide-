import { useEffect, useRef, useState } from 'react';
import type { Deck } from './deck';

interface Props {
  deck: Deck;
  slide: number;
  /** Draw the slides on each side early, so moving feels instant. */
  prepareNeighbours?: boolean;
}

/** Shows one slide, as large as fits in its parent. */
export function SlideView({ deck, slide, prepareNeighbours = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({
        width: Math.round(width * devicePixelRatio),
        height: Math.round(height * devicePixelRatio),
      });
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const { width, height } = size;
    if (!width || !height) return;
    let current = true;
    deck.draw(slide, width, height).then(
      (drawn) => {
        const target = canvas.current;
        if (!current || !target) return;
        // The old slide stays up until the new one is ready, so nothing flashes.
        target.width = drawn.width;
        target.height = drawn.height;
        target.getContext('2d')!.drawImage(drawn, 0, 0);
        target.dataset.slide = String(slide);
        setFailed(false);
        if (!prepareNeighbours) return;
        for (const near of [slide + 1, slide - 1]) {
          if (near >= 1 && near <= deck.total) deck.draw(near, width, height).catch(() => {});
        }
      },
      (error) => {
        console.error(error);
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [deck, slide, size, prepareNeighbours]);

  return (
    <div ref={box} className="slide-view">
      <canvas ref={canvas} role="img" aria-label={`Slide ${slide}`} hidden={failed} />
      {failed && <p>Slide {slide} could not be drawn.</p>}
    </div>
  );
}
