import { useCallback, useEffect, useRef, useState } from 'react';
import { gatherAddresses, type FromPhone, type PhoneCommand, type ToPhone } from './messages';
import { t } from '../languages';

export interface PhoneAddress {
  /** The network, for example "Wi-Fi". */
  name: string;
  url: string;
}

async function post(action: string, body: unknown = {}): Promise<Response> {
  const response = await fetch(`phone-link/${action}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Phone link: ${response.status}`);
  return response;
}

const PHONE_COMMANDS = ['next', 'back', 'black', 'resume'];

/** The laptop's side of the phone link. */
export function usePhone(onCommand: (command: PhoneCommand) => void) {
  const [addresses, setAddresses] = useState<PhoneAddress[] | null>(null);
  const [isHere, setIsHere] = useState(false);
  const [sound, setSound] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const events = useRef<EventSource | null>(null);
  const connection = useRef<RTCPeerConnection | null>(null);
  const latest = useRef(onCommand);
  useEffect(() => {
    latest.current = onCommand;
  });

  const send = useCallback((message: ToPhone) => {
    post('send', message).catch(console.error);
  }, []);

  const dropSound = useCallback(() => {
    connection.current?.close();
    connection.current = null;
    setSound(null);
  }, []);

  const answer = useCallback(
    async (sdp: string) => {
      dropSound();
      const peer = new RTCPeerConnection();
      connection.current = peer;
      peer.ontrack = ({ track }) => {
        if (connection.current === peer) setSound(new MediaStream([track]));
      };
      peer.onconnectionstatechange = () => {
        if (peer.connectionState === 'failed' && connection.current === peer) dropSound();
      };
      await peer.setRemoteDescription({ type: 'offer', sdp });
      await peer.setLocalDescription(await peer.createAnswer());
      send({ type: 'answer', sdp: await gatherAddresses(peer) });
    },
    [dropSound, send],
  );

  const open = useCallback(async () => {
    setProblem(null);
    try {
      const response = await post('open');
      const link: { addresses: { name: string; address: string }[]; port: number; secret: string } =
        await response.json();
      if (link.addresses.length === 0) {
        setProblem(t('This laptop is not on a Wi-Fi network. Join one, or turn on your phone’s hotspot and join that.'));
        return;
      }
      setAddresses(
        link.addresses.map(({ name, address }) => ({
          name,
          // After "#", so the secret stays out of the browser's requests for the page.
          url: `https://${address}:${link.port}/#${link.secret}`,
        })),
      );
      events.current?.close();
      const source = new EventSource('phone-link/events');
      events.current = source;
      source.onmessage = ({ data }) => {
        const message: FromPhone = JSON.parse(data);
        if (message.type === 'phone-here') setIsHere(true);
        else if (message.type === 'command') {
          if (PHONE_COMMANDS.includes(message.command?.type)) latest.current(message.command);
        } else if (message.type === 'offer') answer(message.sdp).catch(console.error);
        else if (message.type === 'mic-off') dropSound();
        else if (message.type === 'phone-gone') {
          setIsHere(false);
          dropSound();
        }
      };
    } catch (error) {
      console.error(error);
      setProblem(t('The phone link needs the Favor Slides program running on this laptop. Start it, then try again.'));
    }
  }, [answer, dropSound]);

  const stopHere = useCallback(() => {
    events.current?.close();
    events.current = null;
    dropSound();
  }, [dropSound]);

  const close = useCallback(() => {
    if (events.current) post('close').catch(console.error);
    stopHere();
    setAddresses(null);
    setIsHere(false);
  }, [stopHere]);

  useEffect(() => stopHere, [stopHere]);

  return { addresses, isHere, sound, problem, open, close, send };
}
