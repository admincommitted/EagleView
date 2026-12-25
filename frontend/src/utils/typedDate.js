// A date typed into a date box. Every date box of the software shows dd-mm-yyyy and has a calendar; the date can
// also simply be typed, as in iCAFFE: the digits alone (20122026), or with any separator (20/12/2026, 5.1.26).

/**
 * What the box shows while a date is typed: the digits as dd-mm-yyyy, the dashes put in by themselves. A day or a
 * month typed as one digit and followed by a separator gets its leading 0 (5/1/2026 -> 05-01-2026).
 */
export function typedDateText(typed) {
  const pieces = String(typed ?? '').split(/\D+/);
  let digits = '';
  pieces.forEach((piece, index) => {
    const isClosed = index < pieces.length - 1; // a separator was typed after it
    digits += index < 2 && isClosed && piece.length === 1 ? `0${piece}` : piece;
  });
  digits = digits.slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('-');
}

/** A date left with a two-digit year gets its century when the box is left: 20-12-26 -> 20-12-2026. */
export function withFullYear(text) {
  const parts = /^(\d{2})-(\d{2})-(\d{2})$/.exec(String(text ?? '').trim());
  return parts ? `${parts[1]}-${parts[2]}-20${parts[3]}` : String(text ?? '');
}

/** The date a full dd-mm-yyyy text stands for, or null when it is not a date of the calendar (31-02-2026). */
export function dateFromText(text) {
  const parts = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(text ?? '').trim());
  if (!parts) return null;
  const [day, month, year] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const date = new Date(year, month - 1, day);
  const isReal = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isReal && isSensibleYear(year) ? date : null;
}

/** Is the year one a document can carry? A year still being typed (2, 20, 202) is not a date yet. */
export const isSensibleYear = (year) => year >= 1900 && year <= 2200;
