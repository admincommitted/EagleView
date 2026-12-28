// The duty flag of a tariff line or a notification serial, as ICES and iCAFFE name it: how the rate % and the
// amount per unit of one duty are put together. The masters keep the word; the item screen works with one letter.
// frontend/src/utils/dutyFlags.js is the screen's copy of the same list (tests/dutyFlags.test.mjs holds them equal).

const text = (value) => String(value ?? '').trim();
const numberOf = (value) => parseFloat(String(value ?? '').replace(/,/g, '')) || 0;

// every spelling seen in the masters and in iCAFFE's lists -> the word that is kept
const WORD_OF = {
  A: 'ADVALOREM',
  ADVALOREM: 'ADVALOREM',
  'AD-VALOREM': 'ADVALOREM',
  'AD VALOREM': 'ADVALOREM',
  PERCENT: 'ADVALOREM',
  P: 'ADVALOREM',
  S: 'SPECIFIC',
  SPECIFIC: 'SPECIFIC',
  Q: 'SPECIFIC',
  '+': 'SUM',
  SUM: 'SUM',
  B: 'SUM',
  BOTH: 'SUM',
  '-': 'DIFFERENCE',
  DIFFERENCE: 'DIFFERENCE',
  DIFF: 'DIFFERENCE',
  D: 'DIFFERENCE',
  L: 'LOWER',
  LOWER: 'LOWER',
  MIN: 'LOWER',
  'WHICHEVER IS LOWER': 'LOWER',
  H: 'HIGHER',
  HIGHER: 'HIGHER',
  MAX: 'HIGHER',
  'WHICHEVER IS HIGHER': 'HIGHER',
  N: 'NEW_TYPE',
  NEW_TYPE: 'NEW_TYPE',
  'NEW TYPE': 'NEW_TYPE',
  X: 'CUSTOM_CESS',
  CUSTOM_CESS: 'CUSTOM_CESS',
  'CUSTOM CESS': 'CUSTOM_CESS',
  BLANK: 'BLANK',
};
const LETTER_OF = { ADVALOREM: 'A', SPECIFIC: 'S', SUM: 'B', DIFFERENCE: 'D', LOWER: 'L', HIGHER: 'H' };

/** The word a flag is kept as ('' when it is empty or not a flag): "H", "Higher" and "MAX" are all HIGHER. */
export const flagWord = (value) => WORD_OF[text(value).toUpperCase()] || '';

/** The letter the item's duty working uses: A, S, H, L, B (both added), D (rate less amount); '' = no flag. */
export const basisLetterOf = (value) => LETTER_OF[flagWord(value)] || '';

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
    if (!hasRate || !hasAmount)
      return `${name}: ${word.charAt(0)}${word.slice(1).toLowerCase()} needs both the rate % and the amount per unit`;
    return text(uqc) ? '' : `${name}: the amount needs its unit (UQC)`;
  }
  return '';
}

/**
 * The line as it is kept: the flag as its word, and the side the flag does not use at nothing. A rate that was not
 * given stays not given (null): 0 would read as "nil duty".
 */
export function tidyDutyLine({ flag, rate, amount, uqc }) {
  const word = flagWord(flag);
  const keepsRate = word !== 'SPECIFIC';
  const keepsAmount = word !== 'ADVALOREM';
  return {
    flag: word,
    rate: keepsRate && text(rate) !== '' ? Number(rate) || 0 : null,
    amount: keepsAmount ? numberOf(amount) : 0,
    uqc: keepsAmount ? text(uqc).toUpperCase() : '',
  };
}
