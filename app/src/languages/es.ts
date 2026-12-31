import { numbersFrom, type Voice } from './voice';

const BELOW_30 = ('cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince ' +
  'dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro ' +
  'veinticinco veintiséis veintisiete veintiocho veintinueve').split(' ');
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

function below100(n: number): string[] {
  if (n === 1) return ['uno', 'un', 'una'];
  if (n === 21) return ['veintiuno', 'veintiún'];
  if (n < 30) return [BELOW_30[n]];
  const ten = TENS[Math.floor(n / 10)];
  return n % 10 === 0 ? [ten] : below100(n % 10).map((one) => `${ten} y ${one}`);
}

const { numberWords, readNumber } = numbersFrom((n) => {
  if (n < 100) return below100(n);
  if (n === 100) return ['cien', 'ciento'];
  const start = ['ciento', 'doscientos', 'trescientos'][Math.floor(n / 100) - 1];
  return n % 100 === 0 ? [start] : below100(n % 100).map((rest) => `${start} ${rest}`);
});

export const voice: Voice = {
  wakePhrase: 'Oye Favor',
  spelling: {},
  wakeSounds: { oye: ['oyes', 'oiga'], favor: ['favores', 'fabor'] },
  say: [
    'siguiente diapositiva', 'atrás', 'pantalla negra', 'continuar', 've a la diapositiva 5',
    'última diapositiva', 'primera diapositiva', 'pon un temporizador de 5 minutos',
    'para el temporizador',
  ],
  searchExample: 'muestra la diapositiva sobre…',
  searchWordings: ['muestra la diapositiva sobre', 'muéstrame la diapositiva sobre', 'busca'],
  otherWordings: [
    'siguiente', 'diapositiva siguiente', 'siguiente lámina', 'página siguiente',
    've a la siguiente diapositiva', 'anterior', 'diapositiva anterior', 'lámina anterior',
    'página anterior', 'ir atrás', 've atrás', 'oculta la pantalla', 'continúa', 'diapositiva',
    'diapositiva número', 'lámina', 'página', 'vuelve a la diapositiva', 'última lámina',
    'primera lámina', 've a la última diapositiva', 've a la primera diapositiva', 've al principio',
    've al final', 'inicia un temporizador de', 'detén el temporizador', 'minutos',
  ],
  normalSpeech: [
    'en la siguiente diapositiva', 'la última', 'por favor', 'oye por favor', 'un favor', 'a favor de',
    'el favor', 'oye', 'hoy', 'oye hermano', 'y', 'el', 'la', 'los', 'las', 'de', 'del', 'que', 'en',
    'un', 'una', 'es', 'son', 'no', 'se', 'lo', 'por', 'para', 'con', 'su', 'como', 'más', 'pero',
    'nosotros', 'ustedes', 'esto', 'dios', 'señor', 'a', 'al', 'ya', 'muy',
  ],
  commonWords: `a ahora al algo allí antes aquí así aún bien bueno cada casa como cómo con cosa creo cuando
    dar de decir del desde después día dice dios donde dos el él ella ellos en entonces era es esa ese eso
    esta está están este esto favor fue gracias ha hacer hasta hay hola hombre hoy ir la las le les lo los
    más me mi mis muy nada ni no nos nosotros o otra otro oye para pero poco por porque pues que qué quien
    se sea señor ser si sí sin sobre son soy su sus también tan te tener tiene todo todos tres tu tus un
    una uno usted ustedes va vamos ver vez vida y ya yo`.split(/\s+/),
  smallWords: ('a al ante como con cual de del el ella ellos en es esa ese esta este esto ha hay la las le ' +
    'les lo los me mi muy más no nos o para pero por que se si sin sobre son su sus te tu un una y ya ' +
    'diapositiva diapositivas lámina láminas página').split(' '),
  canGrow: [],
  please: ['por', 'favor'],
  patterns: {
    next: /^(?:(?:ve|ir|pasa) )?(?:a )?(?:la )?(?:siguiente (?:diapositiva|lamina|pagina)|(?:diapositiva|lamina|pagina) siguiente)\b|^siguiente$/,
    back: /^(?:(?:ve|ir|vuelve|pasa) )?(?:a )?(?:la )?(?:anterior (?:diapositiva|lamina|pagina)|(?:diapositiva|lamina|pagina) anterior)\b|^(?:ir|ve|vuelve) atras\b|^(?:atras|anterior)$/,
    goto: /^(?:(?:ve|ir|abre|pasa|vuelve) )?(?:a )?(?:la )?(?:diapositiva|lamina|pagina) (?:numero )?(.+)$/,
    first: /^(?:(?:ve|ir) )?(?:a )?(?:la )?primera (?:diapositiva|lamina|pagina)\b|^(?:ve|ir) al (?:principio|inicio)\b/,
    last: /^(?:(?:ve|ir) )?(?:a )?(?:la )?ultima (?:diapositiva|lamina|pagina)\b|^(?:ve|ir) al final\b/,
    black: /^pantalla (?:en )?negr[ao]\b|^oculta la pantalla\b/,
    resume: /^(?:continuar|continua)\b/,
    find: /^(?:(?:muestra|muestrame|busca|encuentra) (?:la )?(?:diapositiva|lamina|pagina) (?:sobre|de)|busca|encuentra) (.+)$/,
    timer: /^(?:(?:pon|inicia|empieza) )?(?:un )?temporizador (?:de |para )?(.+?) minutos?\b/,
    'stop-timer': /^(?:para|deten) (?:el )?temporizador\b/,
  },
  numberWords,
  five: 'cinco',
  readNumber,
  // "redes" finds "red", and "clases" finds "clase".
  stem: (word) => (word.length < 4 ? word : word.replace(/s$/, '').replace(/ce$/, 'z').replace(/(.{3})e$/, '$1')),
};
