// The duty flag of a tariff line or a notification serial, as ICES and iCAFFE name it: it says how the rate % and
// the amount per unit of one duty are put together. The masters keep the word; the item screen works with one
// letter (A, S, H, L, B, D). node-backend/src/utils/customs/dutyFlags.js is the server's copy of the same list.

const text = (value) => String(value ?? '').trim();
const numberOf = (value) => parseFloat(String(value ?? '').replace(/,/g, '')) || 0;

// every spelling seen in the masters and in iCAFFE's lists -> the word that is kept
const WORD_OF = {
  A: 'ADVALOREM', ADVALOREM: 'ADVALOREM', 'AD-VALOREM': 'ADVALOREM', 'AD VALOREM': 'ADVALOREM', PERCENT: 'ADVALOREM', P: 'ADVALOREM',
  S: 'SPECIFIC', SPECIFIC: 'SPECIFIC', Q: 'SPECIFIC',
  '+': 'SUM', SUM: 'SUM', B: 'SUM', BOTH: 'SUM',
  '-': 'DIFFERENCE', DIFFERENCE: 'DIFFERENCE', DIFF: 'DIFFERENCE', D: 'DIFFERENCE',
  L: 'LOWER', LOWER: 'LOWER', MIN: 'LOWER', 'WHICHEVER IS LOWER': 'LOWER',
  H: 'HIGHER', HIGHER: 'HIGHER', MAX: 'HIGHER', 'WHICHEVER IS HIGHER': 'HIGHER',
  N: 'NEW_TYPE', NEW_TYPE: 'NEW_TYPE', 'NEW TYPE': 'NEW_TYPE',
  X: 'CUSTOM_CESS', CUSTOM_CESS: 'CUSTOM_CESS', 'CUSTOM CESS': 'CUSTOM_CESS',
  BLANK: 'BLANK',
};
const LETTER_OF = { ADVALOREM: 'A', SPECIFIC: 'S', SUM: 'B', DIFFERENCE: 'D', LOWER: 'L', HIGHER: 'H' };

const option = (value, label) => ({ value, label });
/** The flags of a tariff line, in iCAFFE's order (CTH / CETH Master). */
export const TARIFF_FLAGS = [
  option('ADVALOREM', 'Advalorem (rate %)'),
  option('SPECIFIC', 'Specific (amount per unit)'),
  option('SUM', 'Sum (rate + amount)'),
  option('DIFFERENCE', 'Difference (rate less amount)'),
  option('LOWER', 'Lower of the two'),
  option('HIGHER', 'Higher of the two'),
  option('BLANK', 'Blank'),
];
/** The flags of a notification serial (iCAFFE's Notification Master has no Sum, and two of its own). */
export const NOTIFICATION_FLAGS = [
  option('ADVALOREM', 'Advalorem (rate %)'),
  option('SPECIFIC', 'Specific (amount per unit)'),
  option('DIFFERENCE', 'Difference (rate less amount)'),
  option('LOWER', 'Lower of the two'),
  option('HIGHER', 'Higher of the two'),
  option('NEW_TYPE', 'New Type'),
  option('CUSTOM_CESS', 'Custom Cess'),
  option('BLANK', 'Blank'),
];

/** The word a flag is kept as ('' when it is empty or not a flag): "H", "Higher" and "MAX" are all HIGHER. */
export const flagWord = (value) => WORD_OF[text(value).toUpperCase()] || '';

/** The letter the item's duty working uses: A, S, H, L, B (both added), D (rate less amount); '' = decide from the rates. */
export const basisLetterOf = (value) => LETTER_OF[flagWord(value)] || '';

/** Which boxes a flag leaves open, as iCAFFE's masters do: Advalorem the rate, Specific the amount and its unit. */
export function sidesOfFlag(value) {
  const word = flagWord(value);
  return { rate: word !== 'SPECIFIC', amount: word !== 'ADVALOREM' };
}

/** A row after its flag is changed: the boxes the new flag closes are emptied. names = the row's own field names. */
export function withFlag(row, flag, names = {}) {
  const { flag: flagName = 'calculationFlag', rate = 'rate', amount = 'amount', uqc = 'uqc' } = names;
  const sides = sidesOfFlag(flag);
  return {
    ...row,
    [flagName]: flag,
    [rate]: sides.rate ? row[rate] : '',
    [amount]: sides.amount ? row[amount] : '',
    [uqc]: sides.amount ? row[uqc] : '',
  };
}

/** '' when the duty line can be kept, else what is missing. name = "BCD", "Effective Duty" ... */
export function dutyLineProblem({ flag, rate, amount, uqc }, name = 'Duty') {
  const word = flagWord(flag);
  if (!word) return `${name}: choose the flag`;
  const hasRate = text(rate) !== '' && !Number.isNaN(Number(rate));
  const hasAmount = numberOf(amount) > 0;
  if (word === 'ADVALOREM') return hasRate ? '' : `${name}: Advalorem needs the rate %`;
  if (word === 'SPECIFIC') {
    if (!hasAmount) return `${name}: Specific needs the amount per unit`;
    return text(uqc) ? '' : `${name}: Specific needs the unit (UQC) of the amount`;
  }
  if (['SUM', 'DIFFERENCE', 'LOWER', 'HIGHER'].includes(word)) {
    if (!hasRate || !hasAmount) return `${name}: ${word.charAt(0)}${word.slice(1).toLowerCase()} needs both the rate % and the amount per unit`;
    return text(uqc) ? '' : `${name}: the amount needs its unit (UQC)`;
  }
  return '';
}

const JOINERS = { SUM: ' + ', DIFFERENCE: ' less ', LOWER: ' or ', HIGHER: ' or ' };
const ENDINGS = { LOWER: ' (lower)', HIGHER: ' (higher)' };

/** How a duty line reads in a list: "20%", "Rs 115 / KGS", "20% or Rs 115 / KGS (higher)". */
export function dutyText({ flag, rate, amount, uqc }) {
  const word = flagWord(flag);
  const hasRate = text(rate) !== '' && rate !== null;
  const percent = hasRate ? `${Number(rate)}%` : '';
  const specific = numberOf(amount) > 0 ? `Rs ${Number(amount)}${text(uqc) ? ` / ${text(uqc).toUpperCase()}` : ''}` : '';
  if (word === 'SPECIFIC') return specific || '-';
  if (JOINERS[word] && percent && specific) return percent + JOINERS[word] + specific + (ENDINGS[word] || '');
  return percent || specific || '-';
}
