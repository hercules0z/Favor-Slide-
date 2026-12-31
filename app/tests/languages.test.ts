import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, test } from 'vitest';
import { matchCommand, readSpeech } from '../src/core/commandReader';
import { findSlides } from '../src/core/topicSearch';
import { spoken } from '../src/core/voiceTraining';
import { LANGUAGES, MENUS, setLanguage, voice, type Language } from '../src/languages';
import { COMMAND_ORDER, toWords } from '../src/languages/voice';

const SOURCES = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/languages[\\/]/.test(file))
  .map((file) => readFileSync(`src/${file}`, 'utf8'))
  .join('\n');

/** Texts that reach t() through a name: tables in the code, and answers from the helpers. */
const INDIRECT = [
  'My slides', 'Voice check', 'Train my voice', 'Present',
  'Saving the app for use without internet…', 'Ready to use without internet',
  'Not saved for use without internet yet. Reload to try again.',
  'Microphone is off', 'Getting ready…', 'Not listening',
  'Open your presentation in PowerPoint on this laptop.',
  'PowerPoint is open. Now open your presentation in it. If you see “Protected View”, choose Enable Editing.',
  'Heard', 'Skipped', 'Listening', 'Next', 'Waiting', 'Clear', 'Practised',
  'The PowerPoint converter cannot be reached. Save the file as PDF from PowerPoint and upload that, or try again later.',
  'This browser does not allow its speech service here. Try Chrome.',
  'This accent is not available. Choose another one.',
  'PowerPoint did not answer.',
  'The PowerPoint helper stopped.',
  'PowerPoint did not answer. Look for an open message in PowerPoint.',
  'Open your presentation in PowerPoint first.',
  'The file is larger than 100 MB. Make the pictures smaller first.',
  'The file is too large when unpacked.',
  'To open PowerPoint files, this laptop needs PowerPoint, or LibreOffice, which is free: libreoffice.org. You can also upload the slides as PDF.',
  'It could not be read. It may be damaged or have a password.',
  'It took too long to convert. Save it as PDF from PowerPoint.',
  'It could not be converted. Save it as PDF from PowerPoint.',
];

const TEXTS = [
  ...new Set([
    ...[...SOURCES.matchAll(/\bt\(\s*(?:[\w.]+ === [\w']+ \? )?'((?:[^'\\]|\\.)+)'(?: : '((?:[^'\\]|\\.)+)')?/g)].flatMap(
      ([, one, other]) => (other ? [one, other] : [one]),
    ),
    ...INDIRECT,
  ]),
];

const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

test.each(Object.entries(MENUS))('the menus are complete in %s', (_language, menu) => {
  expect(TEXTS.filter((text) => !menu[text])).toEqual([]);
  expect(Object.keys(menu).filter((text) => !TEXTS.includes(text))).toEqual([]);
  for (const [english, text] of Object.entries(menu)) expect(names(text)).toEqual(names(english));
});

afterEach(() => setLanguage('en'));

describe.each(LANGUAGES.map(({ id }) => id))('spoken commands in %s', (language) => {
  test('every main wording works, with digits and with number words', () => {
    setLanguage(language);
    COMMAND_ORDER.forEach((command, i) => {
      const say = voice().say[i];
      expect(readSpeech(`${voice().wakePhrase} ${say}`)[0].command, say).toEqual(command);
      expect(matchCommand(spoken(say)), say).toEqual(command);
    });
  });

  test('every wording the engine listens for can become a command', () => {
    setLanguage(language);
    const { otherWordings, searchWordings, five } = voice();
    const isCommand = (say: string) => matchCommand(toWords(say)) !== null;
    // "minutes" is a piece of a longer command, so it follows the timer's words.
    const timer = otherWordings.filter((say) => /timer|minuteur|chrono|temporizador|مؤقت/.test(say));
    const minutes = /^(?:minute timer|minutes|minutos|minuten|دقائق|دقيقة)$/;
    for (const say of otherWordings.filter((wording) => !minutes.test(wording))) {
      const endings = timer.includes(say)
        ? [`${five} minutes`, `${five} minutos`, `${five} minuten`, `${five} دقائق`]
        : [five, `${five} minute timer`];
      expect([say, ...endings.map((end) => `${say} ${end}`)].some(isCommand), say).toBe(true);
    }
    for (const say of searchWordings) {
      expect(matchCommand(toWords(`${say} internet`)), say).toEqual({ type: 'find', topic: 'internet' });
    }
  });

  test('normal speech does nothing without the wake phrase', () => {
    setLanguage(language);
    for (const words of voice().normalSpeech) {
      expect(readSpeech(words), words).toEqual([]);
    }
  });
});

const goto = (slide: number) => ({ type: 'goto', slide });
const timer = (minutes: number) => ({ type: 'timer', minutes });

test.each<[Language, string, object | null]>([
  ['fr', 'Dis Favor, va à la diapo soixante et onze', goto(71)],
  ['fr', 'dix faveur diapo quatre-vingt-dix-neuf', goto(99)],
  ['fr', 'Dis Favor, diapo septante-deux', goto(72)],
  ['fr', 'Dis Favor, diapo cent vingt et un', goto(121)],
  ['fr', "Dis Favor, diapo suivante, s'il te plaît", { type: 'next' }],
  ['fr', "Dis Favor, cache l'écran", { type: 'black' }],
  ['fr', "Dis Favor, montre la diapo sur l'école", { type: 'find', topic: 'école' }],
  ['fr', 'Dis Favor, lance un chrono de vingt minutes', timer(20)],
  ['fr', 'Dis Favor, la semaine suivante', null],
  ['es', 'Oye Favor, diapositiva treinta y uno', goto(31)],
  ['es', 'Oye Favor, ve a la diapositiva ciento veintidós', goto(122)],
  ['es', 'Oye Favor, atrás, por favor', { type: 'back' }],
  ['es', 'Oye Favor, pon un temporizador de veintiún minutos', timer(21)],
  ['es', 'Oye Favor, busca las redes', { type: 'find', topic: 'las redes' }],
  ['es', 'Oye, por favor, siguiente diapositiva', null],
  ['de', 'Okay Favor, gehe zu Folie einundzwanzig', goto(21)],
  ['de', 'okay faber folie zweihundert fünfunddreißig', goto(235)],
  ['de', 'Okay Favor, geh zurück zu Folie drei', goto(3)],
  ['de', 'Okay Favor, geh zurück', { type: 'back' }],
  ['de', 'Okay Favor, starte einen 10-Minuten-Timer', timer(10)],
  ['de', 'Okay Favor, zeige die Folie über Bücher', { type: 'find', topic: 'bücher' }],
  ['de', 'Okay Favor, nächste Woche', null],
  ['ar', 'مرحبا فيفر، اذهب إلى الشريحة ثلاثة وعشرين', goto(23)],
  ['ar', 'مرحبا فيفر، الشريحة ٢٣', goto(23)],
  ['ar', 'مرحبا فيفر، الشريحة الثالثة', goto(3)],
  ['ar', 'مرحبًا فيفر، الشريحه التاليه', { type: 'next' }],
  ['ar', 'مرحبا فيفر، ابدأ مؤقت عشرين دقيقة', timer(20)],
  ['ar', 'مرحبا فيفر، ابحث عن الميزانية', { type: 'find', topic: 'الميزانية' }],
  ['ar', 'مرحبا فيفر، السنة التالية', null],
])('in %s, "%s"', (language, speech, command) => {
  setLanguage(language);
  expect(readSpeech(speech)[0]?.command ?? null).toEqual(command);
});

test.each<[Language, string, string]>([
  ['fr', 'les réseaux', "Sécurité du réseau de l'école"],
  ['es', 'red', 'Seguridad de las redes'],
  ['de', 'Netzwerk', 'Sichere Netzwerke'],
  ['ar', 'شبكة', 'أمن الشبكات'],
])('in %s, "%s" finds the slide "%s"', (language, topic, title) => {
  setLanguage(language);
  const slides = [{ title: 'ABC', text: 'ABC' }, { title, text: title }];
  expect(findSlides(topic, slides).map(({ slide }) => slide)).toEqual([2]);
});
