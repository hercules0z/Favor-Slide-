/** The app's languages. English is the source: its words are the keys of the other menus. */
import { voice as ar } from './ar';
import { menu as arMenu } from './ar-menu';
import { voice as de } from './de';
import { menu as deMenu } from './de-menu';
import { voice as en } from './en';
import { voice as es } from './es';
import { menu as esMenu } from './es-menu';
import { voice as fr } from './fr';
import { menu as frMenu } from './fr-menu';
import type { Voice } from './voice';

export const LANGUAGES = [
  { id: 'en', name: 'English', accents: { 'en-US': 'United States', 'en-GH': 'Ghana', 'en-NG': 'Nigeria', 'en-GB': 'United Kingdom' } },
  { id: 'fr', name: 'Français', accents: { 'fr-FR': 'France', 'fr-CA': 'Canada' } },
  { id: 'es', name: 'Español', accents: { 'es-ES': 'España', 'es-MX': 'México' } },
  { id: 'de', name: 'Deutsch', accents: { 'de-DE': 'Deutschland' } },
  { id: 'ar', name: 'العربية', accents: { 'ar-EG': 'مصر', 'ar-SA': 'السعودية', 'ar-MA': 'المغرب' } },
] as const;

export type Language = (typeof LANGUAGES)[number]['id'];

const VOICES: Record<Language, Voice> = { en, fr, es, de, ar };
export const MENUS: Record<Exclude<Language, 'en'>, Record<string, string>> = {
  fr: frMenu, es: esMenu, de: deMenu, ar: arMenu,
};

let current: Language = 'en';

export const getLanguage = (): Language => current;
export const isLanguage = (id: unknown): id is Language => LANGUAGES.some((known) => known.id === id);

export function setLanguage(language: Language): void {
  current = language;
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
}

/** How commands are spoken in the current language. */
export const voice = (): Voice => VOICES[current];

/** The text in the current language. Give the English text, with {names} for the values. */
export function t(english: string, values: Record<string, string | number> = {}): string {
  const text = current === 'en' ? english : (MENUS[current][english] ?? english);
  return text.replace(/\{(\w+)\}/g, (whole, name) => String(values[name] ?? whole));
}
