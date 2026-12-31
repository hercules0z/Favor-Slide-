import type { Showing } from '../core/slideController';

/** Messages between the laptop window and the projector window. No server is involved. */
export type ToProjector =
  | { type: 'deck'; file: Blob; name: string }
  | ({ type: 'show'; byVoice: boolean } & Showing)
  | { type: 'end' };

export type ToPresenter =
  /** The projector window opened, or reloaded, and needs the slides. */
  | { type: 'hello' }
  /** A key was pressed while the projector window had the focus. */
  | { type: 'key'; key: string };

export const openLink = (showId: string) => new BroadcastChannel(`favor-slides-${showId}`);

export const projectorUrl = (showId: string) => `?projector=${showId}`;

export const readProjectorShowId = () => new URLSearchParams(location.search).get('projector');
