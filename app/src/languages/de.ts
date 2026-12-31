import { numbersFrom, type Voice } from './voice';

const BELOW_20 = ('null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn ' +
  'fünfzehn sechzehn siebzehn achtzehn neunzehn').split(' ');
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

function below100(n: number): string[] {
  if (n === 1) return ['eins', 'ein', 'eine', 'einen'];
  if (n === 2) return ['zwei', 'zwo'];
  if (n < 20) return [BELOW_20[n]];
  const ten = TENS[Math.floor(n / 10)];
  if (n % 10 === 0) return [ten];
  return [`${n % 10 === 1 ? 'ein' : BELOW_20[n % 10]}und${ten}`];
}

const { numberWords, readNumber } = numbersFrom((n) => {
  const hundreds = Math.floor(n / 100);
  if (hundreds === 0) return below100(n);
  const starts = hundreds === 1 ? ['hundert', 'einhundert'] : [`${BELOW_20[hundreds]}hundert`];
  if (n % 100 === 0) return starts;
  // In two words, because the engine does not know every long number as one word.
  return starts.flatMap((start) => below100(n % 100).map((rest) => `${start} ${rest}`));
});

export const voice: Voice = {
  wakePhrase: 'Okay Favor',
  // The engine does not know "favor", and hears it as the name "Faber".
  spelling: { favor: 'faber', ok: 'okay' },
  wakeSounds: { okay: ['ok'], faber: ['favor', 'fahrbar', 'favorit'] },
  say: [
    'nächste Folie', 'zurück', 'schwarzer Bildschirm', 'weitermachen', 'gehe zu Folie 5',
    'letzte Folie', 'erste Folie', 'starte einen Timer für 5 Minuten', 'stoppe den Timer',
  ],
  searchExample: 'zeige die Folie über…',
  searchWordings: ['zeige die folie über', 'zeig mir die folie über', 'suche'],
  otherWordings: [
    'weiter', 'nächste', 'nächste seite', 'gehe zur nächsten folie', 'vorherige folie',
    'vorherige seite', 'gehe zurück', 'geh zurück', 'bildschirm aus', 'fortsetzen', 'folie',
    'folie nummer', 'geh zu folie', 'zurück zu folie', 'öffne folie', 'seite', 'letzte seite',
    'erste seite', 'gehe zur letzten folie', 'gehe zur ersten folie', 'gehe zum anfang',
    'gehe zum ende', 'stopp den timer', 'timer stoppen', 'minuten', 'timer für',
  ],
  normalSpeech: [
    'auf der nächsten folie', 'das letzte', 'okay', 'okay aber', 'aber', 'okay also', 'favorit',
    'mein favorit', 'und', 'der', 'die', 'das', 'den', 'dem', 'ein', 'eine', 'ist', 'sind', 'nicht',
    'zu', 'in', 'im', 'von', 'mit', 'auf', 'für', 'es', 'er', 'sie', 'wir', 'ich', 'sich', 'auch',
    'so', 'wie', 'dass', 'hier', 'gott', 'herr', 'oder', 'wenn',
  ],
  commonWords: `aber alle alles als also am an auch auf aus bei bin bis da damit dann das dass dem den der des
    die dies diese doch du durch ein eine einen einer eins er es etwas für gott gut hab habe haben hallo hat
    herr hier ich ihm ihn ihr im in ist ja jetzt kann kein man mehr mein meine mich mir mit nach nicht nichts
    noch nun nur ob oder okay schon sehr sein sich sie sind so über um und uns unser vom von vor war was
    weil wenn wer wie wieder will wir wird wo zu zum zur zwei`.split(/\s+/),
  smallWords: ('am an auf aus bei das dass dem den der des die ein eine einen einer er es für hat ich im in ' +
    'ist man mit nach nicht oder sich sie sind so über um und uns unser vom von vor war was wie wir zu zum ' +
    'zur folie folien seite').split(' '),
  canGrow: ['gehe zurück', 'geh zurück'],
  please: ['bitte'],
  patterns: {
    next: /^(?:gehe? )?(?:zur )?nachsten? (?:folie|seite)\b|^(?:weiter|nachste)$/,
    back: /^(?:gehe? )?(?:zur )?vorherigen? (?:folie|seite)\b|^gehe? zuruck\b(?! zu)|^zuruck$/,
    goto: /^(?:(?:gehe?|offne|springe) )?(?:zuruck )?(?:zur? )?(?:folie|seite) (?:nummer )?(.+)$/,
    first: /^(?:gehe? )?(?:zur )?ersten? (?:folie|seite)\b|^gehe? zum anfang\b/,
    last: /^(?:gehe? )?(?:zur )?letzten? (?:folie|seite)\b|^gehe? zum ende\b/,
    black: /^schwarzer bildschirm\b|^bildschirm (?:aus|schwarz)\b/,
    resume: /^(?:weitermachen|fortsetzen)\b/,
    find: /^(?:(?:zeige?|suche?|finde) (?:mir )?(?:die )?(?:folie|seite) (?:uber|zu|mit)|suche?|finde) (.+)$/,
    timer: /^(?:(?:starte?|stelle?) )?(?:einen )?(?:timer (?:fur |auf |von )?(.+?) minuten?|(.+?) minuten timer)\b/,
    'stop-timer': /^stopp?e? (?:den )?timer\b|^timer stoppen\b/,
  },
  numberWords,
  five: 'fünf',
  readNumber,
  // "Netzwerke" and "Netzwerken" find "Netzwerk".
  stem: (word) => word.replace(/(.{4})(?:en|er|es|e|n|s)$/, '$1'),
};
