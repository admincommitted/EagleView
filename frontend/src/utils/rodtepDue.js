// RoDTEP on the Export screen once the scheme is not in force.
//
// The screen follows the Shipping Bill builder (node-backend/src/utils/customs/rodtepRows.js). Customs wants no
// "RoDTEP: no" row (SW Info DTY / RDT / RODTEPN) for a tariff line that is not eligible - the scheme has ended
// (Settings > Validity Alerts keeps its last day) or the RoDTEP schedule does not have the line - and rejects the
// Shipping Bill that carries one, so the builder leaves it out. The screen used to go on showing it. Now the row is
// not made there either, and after the last day the RoDTEP box of an item goes to N by itself, as it does on iCAFFE
// since 01-01-2027. A claim the operator keys himself (RoDTEP = Y) keeps its row: it is in the file, and the checks
// speak of it.

const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(text(value));
const ritcOf = (value) => text(value).replace(/\D/g, '');
const dashDay = (day) => text(day).split('-').reverse().join('-');

/** Today in India as yyyy-mm-dd. */
export const indiaDay = (now = Date.now()) => new Date(now + INDIA_OFFSET_MS).toISOString().slice(0, 10);

/** yyyy-mm-dd of a date kept as 2027-01-02, 02-01-2027 or 20270102; '' when it is none of these. */
export function dayOf(value) {
  const written = text(value);
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(written);
  if (parts) return `${parts[1]}-${parts[2]}-${parts[3]}`;
  parts = /^(\d{2})[-/](\d{2})[-/](\d{4})/.exec(written);
  if (parts) return `${parts[3]}-${parts[2]}-${parts[1]}`;
  parts = /^(\d{4})(\d{2})(\d{2})$/.exec(written);
  return parts ? `${parts[1]}-${parts[2]}-${parts[3]}` : '';
}

/**
 * The day a Shipping Bill of this job counts for: the date of the filed Shipping Bill when the job has an SB number
 * (whatever is sent after that is an amendment of that SB), else today. '' when neither is known.
 */
export function sbDayOf(job, today) {
  const filedOn = text(job && (job.sbNo || job.sbNumber)) ? dayOf(job && job.sbDate) : '';
  return filedOn || (isDay(today) ? text(today) : '');
}

/**
 * Has RoDTEP ended for a Shipping Bill of this job? days = { today, rodtepTill } as the server gives them
 * (GET /export-jobs/scheme-days). false whenever a day is not known: nothing changes on the screen then.
 */
export function rodtepEnded(days, job) {
  const lastDay = isDay(days && days.rodtepTill) ? text(days.rodtepTill) : '';
  const day = sbDayOf(job, days && days.today);
  return Boolean(lastDay && day && day > lastDay);
}

/**
 * The RITCs of the RoDTEP schedule as a Set, for the "is this tariff line in it" question. null when the schedule is
 * not read yet or was never filled: it then says nothing about a tariff line.
 */
export function listedRitcs(schedule) {
  const codes = (Array.isArray(schedule) ? schedule : [])
    .filter((row) => row && row.isActive !== false)
    .map((row) => ritcOf(row.tariffItem))
    .filter((code) => code.length === 8);
  return codes.length ? new Set(codes) : null;
}

/** Why customs wants no "RoDTEP: no" row for an item of this RITC: 'ENDED', 'NOT_LISTED', or '' when the row is due. */
export function rodtepRowNotDue({ ended, listed, ritc }) {
  if (ended) return 'ENDED';
  const code = ritcOf(ritc);
  return listed instanceof Set && code.length === 8 && !listed.has(code) ? 'NOT_LISTED' : '';
}

/** Does the item carry a DTY / RDT row? A claim always does; "no" only while customs wants it said. */
export const showsRodtepRow = ({ claims, ended, listed, ritc }) =>
  Boolean(claims) || !rodtepRowNotDue({ ended, listed, ritc });

// a row of the screen (swInfoField1..3 / type, qual, code) or of a Shipping Bill file (infoType, infoQualifier, infoCode)
const isRodtepNoRow = (row) =>
  Boolean(row) &&
  upper(row.swInfoField1 || row.type || row.infoType) === 'DTY' &&
  upper(row.swInfoField2 || row.qual || row.qualifier || row.infoQualifier) === 'RDT' &&
  upper(row.swInfoField3 || row.code || row.infoCode) === 'RODTEPN';

/** The SW Info rows of an item without the "RoDTEP: no" row customs does not want. */
export function withoutUndueRodtepRows(rows, { ended, listed, ritc }) {
  const list = Array.isArray(rows) ? rows : [];
  return rodtepRowNotDue({ ended, listed, ritc }) ? list.filter((row) => !isRodtepNoRow(row)) : list;
}

/** What the SW Info window says in place of the row; '' when nothing is to be said. */
export function noRodtepRowNote(reason, days) {
  if (reason === 'ENDED') {
    return (
      `RoDTEP ended on ${dashDay(days && days.rodtepTill)} (Settings > Validity Alerts): an item that does not claim it has no DTY / RDT row` +
      ' - ICEGATE rejects that row now. When the scheme is extended, put the new date in Settings > Validity Alerts and the row is made again.'
    );
  }
  if (reason === 'NOT_LISTED') {
    return 'The RITC of this item is not in the RoDTEP schedule: it has no DTY / RDT row - ICEGATE rejects that row for a tariff item that is not eligible for RoDTEP.';
  }
  return '';
}

/** What is told when the RoDTEP box of an item is put to N because the scheme has ended. */
export const rodtepEndedText = (days) =>
  `RoDTEP set to N: the scheme ended on ${dashDay(days && days.rodtepTill)} (Settings > Validity Alerts)`;
