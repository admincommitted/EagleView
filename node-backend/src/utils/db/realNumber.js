// A REAL column of MS SQL keeps about 7 digits. Read into JavaScript, which works with 16, the exchange rate 93.7 comes
// back as 93.69999694824219: it looks wrong on the screen, and 93.7 typed on a job is then "another rate" than the master.

const MOST_DIGITS_OF_A_REAL = 9;

/**
 * The number that was stored: the shortest one that a REAL column keeps as this same value. A number that cannot come
 * from a REAL column (one of a FLOAT column, or a sum) is given back untouched.
 */
export function realNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.fround(value) !== value) return value;
  for (let digits = 1; digits < MOST_DIGITS_OF_A_REAL; digits += 1) {
    const shorter = Number(value.toPrecision(digits));
    if (Math.fround(shorter) === value) return shorter;
  }
  return value;
}
