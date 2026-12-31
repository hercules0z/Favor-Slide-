import { t } from '../languages';
import type { ShowCommand } from './commandReader';

export interface Outcome {
  /** Something changed on the projector. */
  changed: boolean;
  /** Plain words for the presenter: what happened, or why nothing did. */
  message: string;
}

export interface Showing {
  /** The current slide, counted from 1. */
  slide: number;
  /** The projector is black. The slide is remembered. */
  black: boolean;
  /** When the countdown ends, in milliseconds since 1970. Null without a countdown. */
  countdownEnds: number | null;
}

/**
 * Controls a show. The slides may be ours, drawn from a PDF, or in PowerPoint,
 * which takes a moment to answer.
 */
export interface ShowControl {
  readonly total: number;
  getShowing(): Showing;
  subscribe(watcher: () => void): () => void;
  run(command: ShowCommand): Outcome | Promise<Outcome>;
}

/** Slide controller: the only place that knows and changes what is showing. */
export class SlideController implements ShowControl {
  private showing: Showing = { slide: 1, black: false, countdownEnds: null };
  private readonly watchers = new Set<() => void>();

  constructor(readonly total: number) {}

  getShowing = (): Showing => this.showing;

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  run(command: ShowCommand): Outcome {
    const { slide, black } = this.showing;
    switch (command.type) {
      case 'next':
        return slide === this.total ? unchanged(t('This is the last slide')) : this.moveTo(slide + 1);
      case 'back':
        return slide === 1 ? unchanged(t('This is the first slide')) : this.moveTo(slide - 1);
      case 'goto':
        return command.slide < 1 || command.slide > this.total
          ? unchanged(t('There is no slide {n}', { n: command.slide }))
          : this.moveTo(command.slide);
      case 'first':
        return this.moveTo(1);
      case 'last':
        return this.moveTo(this.total);
      case 'black':
        return black
          ? unchanged(t('The screen is already black'))
          : this.change({ black: true }, t('Screen is black'));
      case 'resume':
        return black
          ? this.change({ black: false }, t('Back on slide {n}', { n: slide }))
          : unchanged(t('The slide is already showing'));
      case 'timer':
      case 'stop-timer': {
        const { countdownEnds, outcome } = runCountdown(command, this.showing.countdownEnds);
        return outcome.changed ? this.change({ countdownEnds }, outcome.message) : outcome;
      }
    }
  }

  /** Moving to a slide also brings back a black screen. */
  private moveTo(slide: number): Outcome {
    if (slide === this.showing.slide && !this.showing.black) {
      return unchanged(t('Already on slide {n}', { n: slide }));
    }
    return this.change({ slide, black: false }, t('Moved to slide {n}', { n: slide }));
  }

  private change(change: Partial<Showing>, message: string): Outcome {
    this.showing = { ...this.showing, ...change };
    this.watchers.forEach((watcher) => watcher());
    return { changed: true, message };
  }
}

/** Countdown rules, the same for our slides and for PowerPoint. */
export function runCountdown(
  command: Extract<ShowCommand, { type: 'timer' | 'stop-timer' }>,
  countdownEnds: number | null,
): { countdownEnds: number | null; outcome: Outcome } {
  if (command.type === 'timer') {
    const { minutes } = command;
    return {
      countdownEnds: Date.now() + minutes * 60_000,
      outcome: { changed: true, message: t('Started a {n}-minute timer', { n: minutes }) },
    };
  }
  return {
    countdownEnds: null,
    outcome: countdownEnds
      ? { changed: true, message: t('Timer stopped') }
      : unchanged(t('There is no timer to stop')),
  };
}

const unchanged = (message: string): Outcome => ({ changed: false, message });
