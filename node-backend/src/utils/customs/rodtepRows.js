// Does an item still have to say "RoDTEP: no" (SW Info DTY / RDT / RODTEPN)?
//
// Customs asks every item of a tariff line that is in the RoDTEP schedule to say whether RoDTEP is claimed. For a
// tariff line that is not eligible it wants no such row at all, and rejects the Shipping Bill that carries one:
//   "Tariff item is not eligible for RODTEP. RODTEPY/RODTEPN is not required in INFO TYPE For Inv./Item Ser No:1/1"
// (EXP/DEL/26/1014 on 02-01-2027, two days after the scheme's last day). A tariff line is not eligible when the scheme
// is not in force on the day of the Shipping Bill - Settings > Validity Alerts keeps its last day - or when the
// RoDTEP master does not have the line.
//
// Only the "no" row is left out. A claim (RODTEPY) is never dropped by the software: the checks speak of it instead.

const factsOfFile = new WeakMap();
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const ritcOf = (value) => String(value ?? '').replace(/\D/g, '');
const upper = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase();
const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''));

/** Today in India as yyyy-mm-dd: the day a fresh Shipping Bill counts for. */
export const indiaDay = (now = Date.now()) => new Date(now + INDIA_OFFSET_MS).toISOString().slice(0, 10);

/** yyyy-mm-dd of a date kept as 2027-01-02, 02-01-2027 or 20270102; '' when it is none of these. */
export function dayOf(value) {
  const text = String(value ?? '').trim();
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (parts) return `${parts[1]}-${parts[2]}-${parts[3]}`;
  parts = /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(text);
  if (parts) return `${parts[3]}-${parts[2]}-${parts[1]}`;
  parts = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  return parts ? `${parts[1]}-${parts[2]}-${parts[3]}` : '';
}

/**
 * What is known about RoDTEP for one Shipping Bill.
 *
 *   day        yyyy-mm-dd the Shipping Bill counts for (today; for an amendment the date of the filed SB)
 *   validTill  the scheme's last day as Settings > Validity Alerts has it; '' when the list does not say
 *   listed     Set of the RITCs of this Shipping Bill that the RoDTEP master has; null when the master was not read
 */
export function rodtepFacts({ day, validTill, listed } = {}) {
  const lastDay = isDay(validTill) ? validTill : '';
  const onDay = isDay(day) ? day : '';
  return {
    day: onDay,
    validTill: lastDay,
    ended: Boolean(lastDay && onDay && onDay > lastDay),
    listed: listed instanceof Set ? listed : null,
    leftOut: [],
  };
}

/** Why customs wants no RoDTEP row for an item of this RITC: 'ENDED', 'NOT_LISTED', or '' when a row is due. */
export function rodtepNotDue(facts, ritc) {
  if (!facts) return '';
  if (facts.ended) return 'ENDED';
  const code = ritcOf(ritc);
  return facts.listed && code.length === 8 && !facts.listed.has(code) ? 'NOT_LISTED' : '';
}

/** A row of the SW Info part that says "RoDTEP is not claimed". */
export const isRodtepNoRow = (row) =>
  Boolean(row) &&
  upper(row.infoType) === 'DTY' &&
  upper(row.infoQualifier) === 'RDT' &&
  upper(row.infoCode) === 'RODTEPN';

/**
 * The SW Info rows without the "RoDTEP: no" rows customs does not want. ritcOfPair: Map of "invoice/item" -> RITC.
 * What is left out is noted on the facts (leftOut: "invoice/item"), for the line the checks show.
 */
export function dueInfoRows(rows, facts, ritcOfPair) {
  if (!facts) return rows;
  return rows.filter((row) => {
    if (!isRodtepNoRow(row)) return true;
    const pair = `${Number(row.invoiceSerialNumber) || 1}/${Number(row.itemSerialNumber) || 0}`;
    if (!rodtepNotDue(facts, ritcOfPair.get(pair))) return true;
    if (!facts.leftOut.includes(pair)) facts.leftOut.push(pair);
    return false;
  });
}

/** Keeps the facts with the built file, where the checks find them again, and hands the file back. */
export function keepRodtepFacts(file, facts) {
  if (file && typeof file === 'object' && facts) factsOfFile.set(file, facts);
  return file;
}

/** The facts kept with this file; null for a file built without them. */
export const rodtepFactsOf = (file) => (file && factsOfFile.get(file)) || null;

const dashDay = (day) => String(day).split('-').reverse().join('-');

/** The line of the check window about "no" rows that were left out; '' when none was. */
export function leftOutNote(facts) {
  if (!facts || !facts.leftOut.length) return '';
  const where = facts.leftOut.join(', ');
  if (facts.ended) {
    return (
      `RoDTEP ended on ${dashDay(facts.validTill)} (Settings > Validity Alerts): the "RODTEPN" rows of SW Info are left` +
      ` out of the file (Inv/Item ${where}) - ICEGATE rejects them now ("Tariff item is not eligible for RODTEP").` +
      ' When the scheme is extended, put the new date in Settings > Validity Alerts and they are written again'
    );
  }
  return (
    `The RoDTEP master does not have the RITC of Inv/Item ${where}: the "RODTEPN" row of SW Info is left out of the` +
    ' file - ICEGATE rejects it for a tariff item that is not eligible for RoDTEP'
  );
}

/** What to tell about a RoDTEP claim (RODTEPY) on an item customs will not take it for; '' when nothing. */
export function claimNote(facts, ritc) {
  const why = rodtepNotDue(facts, ritc);
  if (why === 'NOT_LISTED') {
    return (
      `RODTEPY: RITC ${ritcOf(ritc)} is not in the RoDTEP master - ICEGATE rejects a RoDTEP row for a tariff item` +
      ' that is not eligible. Set RoDTEP to N, or add the line to the RoDTEP master if it is notified'
    );
  }
  // an ended scheme is told by the Validity Alerts warning of the check window
  return '';
}
