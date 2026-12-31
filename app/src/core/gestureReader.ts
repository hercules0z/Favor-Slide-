/**
 * Reads hand signs the way the command reader reads speech: an open hand, held still, is
 * the "Hey Favor". Only then does a sign count. It knows nothing about cameras or slides.
 */

export type Sign = 'next' | 'back' | 'black';

/** One look at the camera picture. Positions and sizes are parts of the picture's width. */
export interface Hand {
  /** MediaPipe's name for the sign, or "None". */
  sign: string;
  score: number;
  x: number;
  y: number;
  size: number;
}

/** What the camera sees now, to help the presenter: nothing, some hand, or an open hand. */
export type Sight = 'nothing' | 'hand' | 'open';

export interface GestureEvents {
  onSight(sight: Sight): void;
  onReady(): void;
  onSign(sign: Sign): void;
  /** The open hand was seen, but no sign followed. */
  onExpired(): void;
}

const OPEN = 'Open_Palm';
const SIGNS: Record<string, Sign> = { Thumb_Up: 'next', Thumb_Down: 'back', Closed_Fist: 'black' };

const MIN_SCORE = 0.5;
export const OPEN_MS = 1000;
/** A hand closes to a fist on its way to a thumb, so the fist must stay longer. */
export const HOLD_MS: Record<Sign, number> = { next: 400, back: 400, black: 800 };
export const WAIT_MS = 6000;
/** The camera may miss a hand for a moment. A slow laptop looks less often, so looks count too. */
const GAP_MS = 300;
const GAP_LOOKS = 2;
/** After this long without a look, nobody knows what the hand did. */
const LOST_MS = 1500;
/** People who talk move their hands. A hand that asks for attention stays in place. */
const STILL = 0.6;

export class GestureReader {
  private held: { sign: string; since: number; last: number; x: number; y: number; size: number } | null = null;
  private readyUntil: number | null = null;
  private missed = 0;
  private sight: Sight = 'nothing';
  private unseen = 0;

  constructor(private readonly events: GestureEvents) {}

  reset(): void {
    this.held = null;
    this.readyUntil = null;
  }

  /** Give every look, also when there is no hand. Time is in milliseconds. */
  see(hand: Hand | null, time: number): void {
    this.follow(hand, time);
    this.tell(hand);
    const { held } = this;
    const heldFor = held ? held.last - held.since : 0;

    if (held?.sign === OPEN && heldFor >= OPEN_MS) {
      const isNew = this.readyUntil === null;
      this.readyUntil = held.last + WAIT_MS;
      if (isNew) this.events.onReady();
      return;
    }
    if (this.readyUntil === null) return;
    const sign = held && Object.hasOwn(SIGNS, held.sign) ? SIGNS[held.sign] : null;
    if (sign && heldFor >= HOLD_MS[sign]) {
      // One open hand gives one command, however long the sign is held.
      this.reset();
      this.events.onSign(sign);
    } else if (time > this.readyUntil) {
      this.reset();
      this.events.onExpired();
    }
  }

  private tell(hand: Hand | null): void {
    this.unseen = hand ? 0 : this.unseen + 1;
    // One missed picture must not make the message flicker.
    if (!hand && this.unseen < 4) return;
    const sight = !hand ? 'nothing' : this.held?.sign === OPEN ? 'open' : 'hand';
    if (sight === this.sight) return;
    this.sight = sight;
    this.events.onSight(sight);
  }

  private follow(hand: Hand | null, time: number): void {
    const { held } = this;
    const gap = held ? time - held.last : 0;
    const isSign = hand !== null && hand.score >= MIN_SCORE && hand.sign !== 'None';
    this.missed = isSign ? 0 : this.missed + 1;
    const isGone = gap > LOST_MS || (gap > GAP_MS && this.missed >= GAP_LOOKS);
    if (!isSign) {
      if (isGone) this.held = null;
      return;
    }
    const isSame =
      held !== null && !isGone && held.sign === hand.sign &&
      Math.hypot(hand.x - held.x, hand.y - held.y) <= STILL * held.size;
    if (isSame) held.last = time;
    else this.held = { sign: hand.sign, since: time, last: time, x: hand.x, y: hand.y, size: hand.size };
  }
}
