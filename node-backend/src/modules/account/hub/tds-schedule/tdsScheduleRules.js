// What the TDS Schedule screen may save. The sections and their nature of payment come ready-made and are locked on
// the screen (as on iCAFFE's TDS Schedule); only the limits, the two rates and the dates of a section are changed.
// No database here, so the checks can be run on their own.

const MAX_RATE = 100;
// [key in the request, name on the screen]
export const TDS_SCHEDULE_BOXES = [
  ['cutOffAmount', 'Cut Off Amt'],
  ['rateHuf', 'Rate (HUF)'],
  ['rate', 'Rate (Other)'],
  ['invoiceLimit', 'Invoice Limit'],
  ['exemptionLimit', 'Max Limit'],
  ['effectiveFrom', 'Effective From'],
  ['effectiveTo', 'Effective To'],
];
const DATE_KEYS = ['effectiveFrom', 'effectiveTo'];
const RATE_KEYS = ['rateHuf', 'rate'];

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const isDay = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

/** The first thing wrong with a changed section, in the order of the boxes; nothing when it can be saved. */
export function tdsScheduleProblem(body) {
  for (const [key, label] of TDS_SCHEDULE_BOXES) {
    if (isBlank(body[key])) return 'Enter ' + label;
    if (DATE_KEYS.includes(key)) {
      if (!isDay(String(body[key]).slice(0, 10))) return label + ' must be a date';
      continue;
    }
    const number = Number(body[key]);
    if (!Number.isFinite(number) || number < 0) return label + ' must be a number, zero or more';
    if (RATE_KEYS.includes(key) && number > MAX_RATE) return label + ' cannot be more than 100';
  }
  if (Number(body.exemptionLimit) < Number(body.invoiceLimit)) return 'Max Limit cannot be less than Invoice Limit';
  return null;
}

/** The values of a changed section in the order the UPDATE writes them. */
export const tdsScheduleValues = (body) =>
  TDS_SCHEDULE_BOXES.map(([key]) => (DATE_KEYS.includes(key) ? String(body[key]).slice(0, 10) : Number(body[key])));
