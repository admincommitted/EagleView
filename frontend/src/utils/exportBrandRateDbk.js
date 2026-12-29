// Brand rate of drawback on the Shipping Bill: the DBK numbers that begin with 98.
//
// The drawback schedule (the All Industry Rates, CBIC notification 77/2023-Customs (N.T.)) ends with chapter 97 and has
// no line for a brand rate. ICES takes two numbers for it instead:
//   9801                   - the goods have no all-industry rate; the brand rate letter fixes the whole drawback
//   9807 + schedule number - the all-industry rate is paid first and the brand rate letter adds the rest later:
//                            8467B becomes 98078467B and is paid at the rate of 8467B until then
// iCAFFE keeps a second copy of every schedule line for the 9807 numbers (2,925 of them, December 2026), and two of
// those copies have fallen behind their own line. Here a 9807 number is made from its schedule line each time, so it
// can never show another rate, cap or unit than that line, and a change of the schedule needs nothing more.

const upper = (value) => String(value ?? '').trim().toUpperCase();
const listOf = (value) => (Array.isArray(value) ? value : []);

export const NO_AIR_DBK_NO = '9801';
export const BRAND_RATE_PREFIX = '9807';

/** Is this DBK No a brand-rate number (98..)? */
export const isBrandRateDbk = (dbkNo) => /^98/.test(upper(dbkNo));

/** The schedule number behind a 9807 number: 9807870899B -> 870899B. '' for any other number. */
export const scheduleNoOfBrandRate = (dbkNo) => {
  const key = upper(dbkNo);
  const isBrandNumber = key.startsWith(BRAND_RATE_PREFIX) && key.length > BRAND_RATE_PREFIX.length;
  return isBrandNumber ? key.slice(BRAND_RATE_PREFIX.length) : '';
};

/** The 9807 line of a schedule line: the same rates, cap, unit and description under the brand-rate number. */
export const brandRateLineOf = (line) => ({
  ...line,
  id: `brand-${line.id ?? upper(line.schemeCode)}`,
  schemeCode: BRAND_RATE_PREFIX + upper(line.schemeCode),
  isBrandRate: true,
});

/** The 9801 line: it has no rate of its own. */
export const NO_AIR_LINE = Object.freeze({
  id: 'brand-9801', tariffItem: '98', schemeCode: NO_AIR_DBK_NO, isBrandRate: true,
  description: 'Brand rate - goods without an all-industry rate',
  drawbackRate: 0, drawbackRateSpec: 0, drawbackCap: 0, uqc: '',
});

/**
 * The schedule line of a DBK No, as the Drawback tab looks it up: the number itself, else the number with the ICEGATE
 * suffix B (610901 -> 610901B), else a line known only by its tariff item. A brand-rate number that the master does
 * not hold is answered from the schedule: 9801 by its own line, 9807... by the line behind it. null when unknown.
 */
export function dbkLineOf(schedule, dbkNo) {
  const lines = listOf(schedule);
  const key = upper(dbkNo);
  if (!key) return null;
  const byCode = (code) => lines.find((line) => upper(line.schemeCode) === code);
  const ofSchedule = (code) => byCode(code) || (/\d$/.test(code) ? byCode(code + 'B') : null);
  const own = ofSchedule(key) || lines.find((line) => upper(line.tariffItem) === key);
  if (own) return own;
  if (key === NO_AIR_DBK_NO) return NO_AIR_LINE;
  const behind = scheduleNoOfBrandRate(key);
  const line = behind ? ofSchedule(behind) : null;
  return line && !isBrandRateDbk(line.schemeCode) ? brandRateLineOf(line) : null;
}

/**
 * The lines the DBK No list offers for iCAFFE's Drawback Type: Standard the schedule lines, Branded the brand-rate
 * numbers (9801 and one 9807 number for every schedule line), All both. A 98.. line the master itself holds is kept
 * as it is and not made a second time. dbkNoOf gives the number of a line.
 */
export function dbkLinesOfType(schedule, type, dbkNoOf = (line) => line.schemeCode) {
  const lines = listOf(schedule);
  const standard = lines.filter((line) => !isBrandRateDbk(dbkNoOf(line)));
  if (type === 'Standard') return standard;
  const kept = lines.filter((line) => isBrandRateDbk(dbkNoOf(line)));
  const keptNos = new Set(kept.map((line) => upper(dbkNoOf(line))));
  const made = [NO_AIR_LINE, ...standard.filter((line) => upper(line.schemeCode)).map(brandRateLineOf)]
    .filter((line) => !keptNos.has(upper(line.schemeCode)));
  const branded = [...kept, ...made];
  return type === 'Branded' ? branded : [...standard, ...branded];
}
