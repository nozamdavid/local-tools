const DAY_MS = 86_400_000;
/** Serial number of 1970-01-01 in the 1900 date system. */
const UNIX_EPOCH_SERIAL = 25_569;

/** ExcelJS names for the two built-in formats that Excel shows in the reader's own regional format. */
const REGIONAL_DATE = 'mm-dd-yy';
const REGIONAL_DATE_TIME = 'm/d/yy "h":mm';

type Token =
  | { type: 'literal'; text: string }
  | { type: 'digit'; char: string }
  | { type: 'point' }
  | { type: 'comma' }
  | { type: 'percent' }
  | { type: 'exponent'; plus: boolean }
  | { type: 'general' }
  | { type: 'date'; text: string }
  | { type: 'elapsed'; unit: string };

interface Section {
  tokens: Token[];
  condition?: (value: number) => boolean;
}

const TOKEN = /"([^"]*)"?|\\(.)|_.|\*.|\[([^\]]*)\]|(General)|(AM\/PM|A\/P)|([Ee])([+-])|(y+|m+|d+|h+|s+)|([0#?])|(\.)|(,)|(%)|([^])/gi;

const COMPARISONS: Record<string, (value: number, limit: number) => boolean> = {
  '<': (value, limit) => value < limit,
  '<=': (value, limit) => value <= limit,
  '>': (value, limit) => value > limit,
  '>=': (value, limit) => value >= limit,
  '=': (value, limit) => value === limit,
  '<>': (value, limit) => value !== limit,
};

function splitSections(format: string): string[] {
  return format.match(/(?:"[^"]*"?|\\.|\[[^\]]*\]|[^;])+|(?<=^|;)(?=;|$)/g) ?? [''];
}

function parseSection(source: string): Section {
  const tokens: Token[] = [];
  const section: Section = { tokens };
  for (const match of source.matchAll(TOKEN)) {
    const [text, quoted, escaped, bracket, general, meridiem, exponent, sign, date, digit, point, comma, percent, other] = match;
    if (quoted !== undefined) tokens.push({ type: 'literal', text: quoted });
    else if (escaped !== undefined) tokens.push({ type: 'literal', text: escaped });
    else if (bracket !== undefined) {
      const condition = bracket.match(/^(<=|>=|<>|<|>|=)\s*(-?[\d.]+)$/);
      if (condition) section.condition = (value) => COMPARISONS[condition[1]](value, Number(condition[2]));
      else if (/^(?:h+|m+|s+)$/i.test(bracket)) tokens.push({ type: 'elapsed', unit: bracket.toLowerCase() });
      else if (bracket.startsWith('$')) tokens.push({ type: 'literal', text: bracket.slice(1).replace(/-[^-]*$/, '') });
    } else if (general) tokens.push({ type: 'general' });
    else if (meridiem) tokens.push({ type: 'date', text: meridiem });
    else if (exponent) tokens.push({ type: 'exponent', plus: sign === '+' });
    else if (date) tokens.push({ type: 'date', text: date.toLowerCase() });
    else if (digit) tokens.push({ type: 'digit', char: digit });
    else if (point) tokens.push({ type: 'point' });
    else if (comma) tokens.push({ type: 'comma' });
    else if (percent) tokens.push({ type: 'percent' });
    else if (other) tokens.push({ type: 'literal', text: other });
    else if (text.startsWith('_')) tokens.push({ type: 'literal', text: ' ' });
  }
  return section;
}

/** Picks the section for a value. A second section already describes negatives, so it takes the value without its sign. */
function chooseSection(sections: Section[], value: number): { section: Section; unsigned: boolean } {
  const numeric = sections.slice(0, 3);
  if (numeric.some((section) => section.condition)) {
    const section = numeric.find((item) => item.condition?.(value)) ?? numeric.find((item) => !item.condition) ?? numeric[0];
    return { section, unsigned: false };
  }
  if (value < 0 && numeric[1]) return { section: numeric[1], unsigned: true };
  if (value === 0 && numeric[2]) return { section: numeric[2], unsigned: false };
  return { section: numeric[0], unsigned: false };
}

function generalNumber(value: number): string {
  return String(Number.isInteger(value) ? value : Number(value.toPrecision(11)));
}

/** Rounds the decimal digits that Excel shows, so 1.005 becomes 1.01. */
function fixed(value: number, decimals: number): string {
  const text = String(value);
  const rounded = text.includes('e') ? value : Number(`${Math.round(Number(`${text}e${decimals}`))}e-${decimals}`);
  return rounded.toFixed(decimals);
}

function formatDigits(value: number, tokens: Token[]): string {
  const pointAt = tokens.findIndex((token) => token.type === 'point');
  const exponentAt = tokens.findIndex((token) => token.type === 'exponent');
  const digitAt = tokens.flatMap((token, index) => (token.type === 'digit' ? [index] : []));
  const mantissaEnd = exponentAt < 0 ? tokens.length : exponentAt;
  const integerEnd = pointAt < 0 ? mantissaEnd : Math.min(pointAt, mantissaEnd);
  const integerAt = digitAt.filter((index) => index < integerEnd);
  const decimalAt = digitAt.filter((index) => index > integerEnd && index < mantissaEnd);
  const exponentDigits = digitAt.filter((index) => index > mantissaEnd);
  const lastInteger = integerAt.at(-1) ?? -1;

  let scaled = value;
  let grouped = false;
  tokens.forEach((token, index) => {
    if (token.type === 'percent') scaled *= 100;
    if (token.type !== 'comma' || index > mantissaEnd) return;
    // A comma after the last digit of its part divides by a thousand. One between digits groups them.
    if (index > (index < integerEnd ? lastInteger : (decimalAt.at(-1) ?? lastInteger))) scaled /= 1000;
    else if (index < integerEnd) grouped = true;
  });

  let exponent = 0;
  if (exponentAt >= 0 && scaled !== 0) {
    const step = Math.max(1, integerAt.length);
    exponent = Math.floor(Math.floor(Math.log10(scaled)) / step) * step;
    if (Number(fixed(scaled / 10 ** exponent, decimalAt.length)) >= 10 ** step) exponent += step;
    scaled /= 10 ** exponent;
  }

  const [integer, decimal = ''] = fixed(scaled, decimalAt.length).split('.');
  if (integer.includes('e')) return generalNumber(value);
  const significant = integer === '0' ? '' : integer;
  const exponentText = String(Math.abs(exponent)).padStart(exponentDigits.length, '0');
  const lastDecimal = decimal.replace(/0+$/, '').length;
  const placeholder = (char: string) => (char === '0' ? '0' : char === '?' ? ' ' : '');

  return tokens
    .map((token, index) => {
      switch (token.type) {
        case 'literal':
          return token.text;
        case 'percent':
          return '%';
        case 'point':
          return index < mantissaEnd ? '.' : '';
        case 'exponent':
          return `E${exponent < 0 ? '-' : token.plus ? '+' : ''}`;
        case 'digit': {
          if (index > mantissaEnd) return index === exponentDigits[0] ? exponentText : '';
          if (index > integerEnd) {
            const position = decimalAt.indexOf(index);
            return position < lastDecimal ? decimal[position] : placeholder(token.char);
          }
          const fromRight = integerAt.length - 1 - integerAt.indexOf(index);
          const separator = (place: number) => (grouped && place > 0 && place % 3 === 0 ? ',' : '');
          let text = '';
          // The first placeholder also takes the digits that have no placeholder of their own.
          const highest = index === integerAt[0] ? Math.max(fromRight, significant.length - 1) : fromRight;
          for (let place = highest; place >= fromRight; place--) {
            const digit = significant[significant.length - 1 - place] ?? placeholder(token.char);
            if (digit) text += digit + (digit === ' ' ? '' : separator(place));
          }
          return text;
        }
        default:
          return '';
      }
    })
    .join('');
}

function formatNumberTokens(value: number, tokens: Token[]): string {
  const isFraction = tokens.some(
    (token, index) =>
      token.type === 'literal' && token.text === '/' && tokens[index - 1]?.type === 'digit' && tokens[index + 1]?.type === 'digit',
  );
  if (isFraction) return generalNumber(value);
  if (tokens.some((token) => token.type === 'general')) {
    return tokens.map((token) => (token.type === 'general' ? generalNumber(value) : token.type === 'literal' ? token.text : '')).join('');
  }
  return formatDigits(value, tokens);
}

function formatDateTokens(serial: number, tokens: Token[]): string {
  const hasFraction = tokens.some((token, index) => token.type === 'point' && tokens[index + 1]?.type === 'digit');
  const precision = hasFraction ? 1 : 1000;
  const time = Math.round(((serial - UNIX_EPOCH_SERIAL) * DAY_MS) / precision) * precision;
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return generalNumber(serial);
  const twelveHour = tokens.some((token) => token.type === 'date' && token.text.includes('/'));
  const name = (options: Intl.DateTimeFormatOptions) => date.toLocaleString('en-US', { timeZone: 'UTC', ...options });
  const pad = (number: number, length: number) => String(number).padStart(length, '0');

  const timeUnit = (token: Token | undefined) =>
    token?.type === 'elapsed' ? token.unit[0] : token?.type === 'date' && !token.text.includes('/') ? token.text[0] : undefined;
  const units = tokens.map(timeUnit);
  const isMinute = (index: number) => units.slice(0, index).filter(Boolean).at(-1) === 'h' || units.slice(index + 1).find(Boolean) === 's';

  let fractionDone = false;
  return tokens
    .map((token, index) => {
      if (token.type === 'literal') return token.text;
      if (token.type === 'comma') return ',';
      if (token.type === 'point') return '.';
      if (token.type === 'digit') {
        if (fractionDone) return '';
        fractionDone = true;
        const length = tokens.filter((item) => item.type === 'digit').length;
        return pad(date.getUTCMilliseconds(), 3).padEnd(length, '0').slice(0, length);
      }
      if (token.type === 'elapsed') {
        const unitMs = { h: 3_600_000, m: 60_000, s: 1000 }[token.unit[0]] ?? 1000;
        return pad(Math.floor((time + UNIX_EPOCH_SERIAL * DAY_MS) / unitMs), token.unit.length);
      }
      if (token.type !== 'date') return '';
      const { text } = token;
      if (text.includes('/')) {
        const half = date.getUTCHours() < 12 ? 'AM' : 'PM';
        return text.length > 3 ? half : half[0];
      }
      switch (text[0]) {
        case 'y':
          return text.length > 2 ? String(date.getUTCFullYear()) : pad(date.getUTCFullYear() % 100, 2);
        case 'm':
          if (text.length <= 2) return pad(isMinute(index) ? date.getUTCMinutes() : date.getUTCMonth() + 1, text.length);
          return text.length === 3 ? name({ month: 'short' }) : text.length === 5 ? name({ month: 'long' })[0] : name({ month: 'long' });
        case 'd':
          if (text.length <= 2) return pad(date.getUTCDate(), text.length);
          return name({ weekday: text.length === 3 ? 'short' : 'long' });
        case 'h':
          return pad(twelveHour ? date.getUTCHours() % 12 || 12 : date.getUTCHours(), Math.min(2, text.length));
        default:
          return pad(date.getUTCSeconds(), Math.min(2, text.length));
      }
    })
    .join('');
}

/** Shows a number or date the way its Excel number format does. */
export function formatCellNumber(value: number | Date, numFmt: string | undefined): string {
  const format = numFmt || 'General';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    if (format === REGIONAL_DATE || format === 'General') return value.toLocaleDateString(undefined, { timeZone: 'UTC' });
    if (format === REGIONAL_DATE_TIME) {
      return value.toLocaleString(undefined, { timeZone: 'UTC', dateStyle: 'short', timeStyle: 'short' });
    }
  }

  const number = value instanceof Date ? value.getTime() / DAY_MS + UNIX_EPOCH_SERIAL : value;
  if (!Number.isFinite(number)) return String(number);
  const { section, unsigned } = chooseSection(splitSections(format).map(parseSection), number);
  if (section.tokens.some((token) => token.type === 'date' || token.type === 'elapsed')) return formatDateTokens(number, section.tokens);
  const text = formatNumberTokens(Math.abs(number), section.tokens);
  return number < 0 && !unsigned && /[1-9]/.test(text) ? `-${text}` : text;
}
