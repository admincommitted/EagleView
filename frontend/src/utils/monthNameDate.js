// A date written with the month's name - 26-Dec-2026, 26 Dec 26, 26 December 2026, Dec 26, 2026, with or without a
// time behind it - as YYYY-MM-DD; '' for anything else.
// The sheet reader (SheetJS 0.20) hands such a cell of a CSV file over as the text that was typed. The older one
// turned it into a day number, so the date readers of the upload screens only knew day numbers and dd-mm-yyyy.
const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const DAY_FIRST = /^(\d{1,2})[-/. ]([A-Za-z]{3,9})\.?,?[-/. ](\d{4}|\d{2})(?:[ T]\d{1,2}:\d{2}.*)?$/;
const MONTH_FIRST = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4}|\d{2})(?:[ T]\d{1,2}:\d{2}.*)?$/;

// 'Dec', 'Sept', 'December' -> '12'; a word that only begins like a month (Marble, Mayur) is not one
function monthNumber(word) {
  const typed = String(word).toLowerCase();
  const index = MONTH_NAMES.findIndex((name) => name.startsWith(typed));
  return index < 0 ? '' : String(index + 1).padStart(2, '0');
}

export function monthNameDate(value) {
  const text = String(value ?? '').trim();
  let day;
  let word;
  let year;
  let found = DAY_FIRST.exec(text);
  if (found) [, day, word, year] = found;
  else {
    found = MONTH_FIRST.exec(text);
    if (!found) return '';
    [, word, day, year] = found;
  }
  const month = monthNumber(word);
  if (!month || Number(day) < 1 || Number(day) > 31) return '';
  return `${year.length === 2 ? '20' + year : year}-${month}-${day.padStart(2, '0')}`;
}
