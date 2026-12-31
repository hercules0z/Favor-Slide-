import type { ShowCommand } from '../core/commandReader';
import { runCountdown, type Outcome, type ShowControl, type Showing } from '../core/slideController';
import type { SlideText } from '../core/topicSearch';

/** What the helper sees in PowerPoint. */
export interface PowerPointState {
  status: 'no-powerpoint' | 'no-presentation' | 'ready' | 'showing';
  name?: string;
  total?: number;
  slide?: number;
  black?: boolean;
}

export type PowerPointSlide = SlideText & { notes: string };

async function ask(action: string, body?: unknown) {
  const response = await fetch(`powerpoint/${action}`, {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.detail ?? 'PowerPoint did not answer.');
  return answer;
}

export const startShow = () => ask('start', {});
export const endShow = () => ask('end', {});
export const readSlides = (): Promise<PowerPointSlide[]> => ask('slides');
export const pictureUrl = (slide: number) => `powerpoint/picture?slide=${slide}`;

/** Runs a show inside PowerPoint. PowerPoint knows the slide, so a clicker works as well. */
export class PowerPointControl implements ShowControl {
  private showing: Showing = { slide: 1, black: false, countdownEnds: null };
  private readonly watchers = new Set<() => void>();

  constructor(readonly total: number) {}

  getShowing = (): Showing => this.showing;

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  /** Takes over what PowerPoint reports. */
  follow({ slide, black }: PowerPointState): void {
    if (slide === undefined) return;
    this.change({ slide, black: black ?? false });
  }

  run(command: ShowCommand): Outcome | Promise<Outcome> {
    if (command.type === 'timer' || command.type === 'stop-timer') {
      const { countdownEnds, outcome } = runCountdown(command, this.showing.countdownEnds);
      this.change({ countdownEnds });
      return outcome;
    }
    return ask('run', command);
  }

  private change(change: Partial<Showing>): void {
    this.showing = { ...this.showing, ...change };
    this.watchers.forEach((watcher) => watcher());
  }
}
