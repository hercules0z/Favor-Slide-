import { useCallback, useEffect, useRef, useState } from 'react';
import type { SlideController } from '../core/slideController';
import type { Deck } from '../pdf/deck';
import { openLink, projectorUrl, type ToPresenter, type ToProjector } from './link';

export type ProjectorState = 'closed' | 'open' | 'blocked';

/** Opens the projector window and keeps it on the same slide as the laptop. */
export function useProjector(
  deck: Deck,
  name: string,
  controller: SlideController,
  onKey: (key: string) => void,
) {
  const [showId] = useState(() => crypto.randomUUID());
  const [state, setState] = useState<ProjectorState>('closed');
  const link = useRef<BroadcastChannel | null>(null);
  const projector = useRef<Window | null>(null);
  const latestOnKey = useRef(onKey);
  useEffect(() => {
    latestOnKey.current = onKey;
  });

  const send = useCallback((message: ToProjector) => link.current?.postMessage(message), []);

  useEffect(() => {
    const channel = openLink(showId);
    link.current = channel;
    channel.onmessage = ({ data }: MessageEvent<ToPresenter>) => {
      if (data.type === 'key') {
        latestOnKey.current(data.key);
      } else {
        send({ type: 'deck', file: deck.file, name });
        send({ type: 'show', ...controller.getShowing(), byVoice: false });
        setState('open');
      }
    };
    return () => {
      channel.close();
      link.current = null;
    };
  }, [showId, deck, name, controller, send]);

  useEffect(() => {
    if (state !== 'open') return;
    const timer = setInterval(() => {
      if (projector.current?.closed) setState('closed');
    }, 500);
    return () => clearInterval(timer);
  }, [state]);

  const open = useCallback(() => {
    if (projector.current && !projector.current.closed) {
      projector.current.focus();
      return;
    }
    projector.current = window.open(
      projectorUrl(showId),
      `favor-projector-${showId}`,
      'popup,width=960,height=540',
    );
    setState(projector.current ? 'open' : 'blocked');
  }, [showId]);

  const end = useCallback(() => {
    send({ type: 'end' });
    projector.current?.close();
  }, [send]);

  return { state, open, end, send };
}
