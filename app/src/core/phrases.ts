import { t, voice } from '../languages';
import { COMMAND_ORDER } from '../languages/voice';
import type { Command } from './commandReader';

/** The main wording of each command, in the order the voice check asks for them. */
export const commands = (): { say: string; command: Command }[] =>
  COMMAND_ORDER.map((command, i) => ({ command, say: voice().say[i] }));

export const quotePhrase = (wakePhrase: string, say: string) => t('“{wake}, {say}”', { wake: wakePhrase, say });

export const capital = (say: string) => say[0].toLocaleUpperCase() + say.slice(1);
