import { numbersFrom, type Voice } from './voice';

const ONES = ('zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze ' +
  'seize dix-sept dix-huit dix-neuf').split(' ');
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];

function below100(n: number): string[] {
  if (n < 20) return n === 1 ? ['un', 'une'] : [ONES[n]];
  const ten = Math.floor(n / 10);
  const one = n % 10;
  const join = (start: string, rest: number) =>
    [rest === 0 ? start : `${start}${rest === 1 || rest === 11 ? ' et ' : ' '}${ONES[rest]}`];
  if (n < 70) return join(TENS[ten], one);
  // France counts 60 + 10. Belgium, Congo and Switzerland have their own word for 70 and 90.
  if (n < 80) return [...join('soixante', n - 60), ...join('septante', one)];
  if (n < 90) return [one === 0 ? 'quatre-vingt' : `quatre-vingt ${ONES[one]}`, ...(one ? [] : ['quatre-vingts'])];
  return [`quatre-vingt ${ONES[n - 80]}`, ...join('nonante', one)];
}

const { numberWords, readNumber } = numbersFrom((n) => {
  const hundreds = Math.floor(n / 100);
  if (hundreds === 0) return below100(n);
  const start = hundreds === 1 ? 'cent' : `${ONES[hundreds]} cent`;
  if (n % 100 === 0) return [start, `${start}s`];
  return below100(n % 100).map((rest) => `${start} ${rest}`);
});

export const voice: Voice = {
  wakePhrase: 'Dis Favor',
  // The engine does not know "favor", and hears it as "faveur".
  spelling: { favor: 'faveur' },
  wakeSounds: {
    dis: ['dix', 'dit', 'dites'],
    faveur: ['favor', 'faveurs', 'favori'],
  },
  say: [
    'diapo suivante', 'retour', 'écran noir', 'reprendre', 'va à la diapo 5', 'dernière diapo',
    'première diapo', 'lance un minuteur de 5 minutes', 'arrête le minuteur',
  ],
  searchExample: 'montre la diapo sur…',
  searchWordings: ['montre la diapo sur', 'montre moi la diapo sur', 'cherche'],
  otherWordings: [
    'suivant', 'suivante', 'diapositive suivante', 'page suivante', 'va à la diapo suivante',
    'précédent', 'précédente', 'diapo précédente', 'diapositive précédente', 'page précédente',
    'retour en arrière', 'cache écran', 'reprends', 'va à la diapositive', 'diapo', 'diapositive',
    'diapo numéro', 'page', 'retourne à la diapo', 'dernière diapositive', 'première diapositive',
    'va à la dernière diapo', 'va à la première diapo', 'va au début', 'va à la fin',
    'lance un chrono de', 'arrête le chrono', 'minutes',
  ],
  normalSpeech: [
    'sur la diapo suivante', 'la dernière', 'une faveur', 'en faveur de', 'la faveur', 'dis',
    'dis moi', 'dix', 'dit', 'il dit', 'on dit', 'elle', 'et', 'la', 'le', 'les', 'de', 'des', 'du',
    'un', 'une', 'que', 'qui', 'nous', 'vous', 'il', 'on', 'est', 'sont', 'pas', 'pour', 'dans',
    'en', 'à', 'au', 'ce', 'cette', 'je', 'se', 'plus', 'avec', 'mais', 'dieu', 'seigneur',
  ],
  commonWords: `a à ai aller alors après as au aussi autre aux avant avec avez avoir bien bon ça ce cela
    ces cette chose comme dans de des deux dieu dire dis dit dix dites donc du elle en encore est et été
    être eu faire fait faut homme ici il ils je jour la là le les leur lui ma mais me même mes moi mon
    monde ne nos notre nous on ont ou où oui par pas peu peut plus pour quand que qui quoi sa sans se
    seigneur ses si son sont sur ta te temps tes toi ton tous tout toute très trois tu un une va vers vie
    voilà voir vos votre vous y`.split(/\s+/),
  smallWords: ('a à au aux avec ce ces cette comme dans de des du elle en est et il ils je la le les leur ' +
    'mais me mes moi mon ne nos notre nous on ou où par pas plus pour qu que qui sa se ses si son sont ' +
    'sur un une vos votre vous y diapo diapos diapositive diapositives page').split(' '),
  canGrow: [],
  please: ['plaît', 'plait'],
  patterns: {
    next: /^(?:(?:va|passe|passez) )?(?:a )?(?:la )?(?:diapo|diapositive|page) suivante\b|^suivante?$/,
    back: /^(?:(?:va|passe|passez|reviens|retour|retourne) )?(?:a )?(?:la )?(?:diapo|diapositive|page) precedente\b|^retour en arriere\b|^(?:retour|precedente?)$/,
    goto: /^(?:(?:va|passe|passez|ouvre|reviens|retour|retourne) )?(?:a )?(?:la )?(?:diapo|diapositive|page) (?:numero )?(.+)$/,
    first: /^(?:va )?(?:a )?(?:la )?premiere (?:diapo|diapositive|page)\b|^va au debut\b/,
    last: /^(?:va )?(?:a )?(?:la )?derniere (?:diapo|diapositive|page)\b|^va a la fin\b/,
    black: /^ecran noir\b|^cache ecran\b/,
    resume: /^(?:reprendre|reprends)\b/,
    find: /^(?:(?:montre|affiche|cherche|trouve) (?:moi )?(?:la )?(?:diapo|diapositive|page) sur|cherche|trouve) (.+)$/,
    timer: /^(?:(?:lance|demarre|mets) )?(?:un )?(?:minuteur|chrono) (?:de |a )?(.+?) minutes?\b/,
    'stop-timer': /^arrete (?:le )?(?:minuteur|chrono)\b/,
  },
  numberWords,
  five: 'cinq',
  readNumber,
  // "réseaux" finds "réseau", and "animaux" finds "animal".
  stem: (word) =>
    word.length < 4 || word.endsWith('ss')
      ? word
      : word.replace(/([^e])aux$/, '$1al').replace(/(eau|eu)x$/, '$1').replace(/s$/, ''),
};
