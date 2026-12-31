import type { ShowCommand } from '../core/commandReader';
import { type Language } from '../languages';

export type PhoneCommand = Extract<ShowCommand, { type: 'next' | 'back' | 'black' | 'resume' }>;

export interface ShowState {
  type: 'state';
  language: Language;
  name: string;
  slide: number;
  total: number;
  black: boolean;
  isListening: boolean;
  /** The last thing heard and what happened. */
  said: string;
  did: string;
  acted: boolean;
}

export type ToPhone =
  | ShowState
  | { type: 'answer'; sdp: string }
  /** The laptop turned the link off. */
  | { type: 'closed' };

export type FromPhone =
  | { type: 'phone-here' }
  | { type: 'phone-gone' }
  | { type: 'command'; command: PhoneCommand }
  /** The phone offers its microphone. */
  | { type: 'offer'; sdp: string }
  | { type: 'mic-off' };

/** Waits until a connection knows its own addresses, so one message each way is enough. */
export function gatherAddresses(connection: RTCPeerConnection): Promise<string> {
  const done = () => connection.localDescription!.sdp;
  if (connection.iceGatheringState === 'complete') return Promise.resolve(done());
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      resolve(done());
    };
    // On one Wi-Fi the useful addresses come at once. Do not wait for the slow ones.
    const timer = setTimeout(finish, 2000);
    connection.addEventListener('icegatheringstatechange', () => {
      if (connection.iceGatheringState === 'complete') finish();
    });
  });
}
