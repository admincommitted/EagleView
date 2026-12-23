// The record of every change of a rate in the Currency master (CurrencyRateChange).
import { Op } from '../../config/database.js';
import { CurrencyRateChange } from '../../models/index.js';

const IST_OFFSET_MS = 330 * 60000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SAME_RATE = 5e-7;
const MAX_ROWS = 5000;
const MAX_NOTE = 250;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

let tableReady = null;
/** Makes the table when the database does not have it yet. Call before a transaction opens. */
export function rateChangesReady() {
  tableReady =
    tableReady ||
    CurrencyRateChange.sync().catch((error) => {
      tableReady = null;
      throw error;
    });
  return tableReady;
}

const rateOf = (value) => (value === null || value === undefined || value === '' ? null : Number(value));
const sameRate = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) < SAME_RATE);

/** The day in India: midnight IST is stored as 18:30 of the day before. */
function indiaDay(value) {
  if (!value) return null;
  if (typeof value === 'string' && ISO_DAY.test(value)) return value;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : new Date(time + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** What of a currency is kept with a change. Taken before the row is updated: the update changes the same object. */
export function rateSnapshot(row) {
  if (!row) return null;
  return {
    code: String(row.currencyCode || ''),
    name: String(row.currencyName || ''),
    standard: row.standard === true || Number(row.standard) === 1,
    importRate: rateOf(row.importRate),
    exportRate: rateOf(row.exportRate),
    effectiveDate: indiaDay(row.effectiveDate),
    notificationNo: row.notificationNo || null,
  };
}

const yesNo = (value) => (value ? 'YES' : 'NO');

function noteOf(before, after) {
  if (!before || !after) return null;
  const notes = [];
  if (before.code !== after.code) notes.push(`Code ${before.code} -> ${after.code}`);
  if (before.name !== after.name) notes.push(`Name ${before.name} -> ${after.name}`);
  if (before.standard !== after.standard) notes.push(`Standard ${yesNo(before.standard)} -> ${yesNo(after.standard)}`);
  return notes.length ? notes.join(', ').slice(0, MAX_NOTE) : null;
}

/** The row to write for a change, or null when nothing of the rate changed. before / after: rateSnapshot, null = none. */
export function rateChangeOf({ before, after, action, by }) {
  if (!before && !after) return null;
  const note = noteOf(before, after);
  const isSame =
    before &&
    after &&
    !note &&
    sameRate(before.importRate, after.importRate) &&
    sameRate(before.exportRate, after.exportRate) &&
    before.effectiveDate === after.effectiveDate &&
    before.notificationNo === after.notificationNo;
  if (isSame) return null;
  return {
    currencyCode: (after || before).code,
    action,
    oldImportRate: before ? before.importRate : null,
    newImportRate: after ? after.importRate : null,
    oldExportRate: before ? before.exportRate : null,
    newExportRate: after ? after.exportRate : null,
    oldEffectiveDate: before ? before.effectiveDate : null,
    newEffectiveDate: after ? after.effectiveDate : null,
    oldNotificationNo: before ? before.notificationNo : null,
    newNotificationNo: after ? after.notificationNo : null,
    note,
    changedBy: by || '',
  };
}

/** Writes the change; with a transaction it is saved together with the rate, or neither is. */
export async function recordRateChange(change, transaction) {
  const row = rateChangeOf(change);
  if (row) await CurrencyRateChange.create(row, { transaction });
}

const startOfIndiaDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MS);

/** The changes, newest first: of one currency (code) and / or made from one day to another (YYYY-MM-DD, India). */
export async function listRateChanges({ code, from, to }) {
  await rateChangesReady();
  const where = {};
  if (code) where.currencyCode = code;
  const made = {};
  if (ISO_DAY.test(String(from || ''))) made[Op.gte] = startOfIndiaDay(from);
  if (ISO_DAY.test(String(to || ''))) made[Op.lt] = new Date(startOfIndiaDay(to).getTime() + DAY_MS);
  if (Object.getOwnPropertySymbols(made).length) where.createdAt = made;
  const rows = await CurrencyRateChange.findAll({ where, order: [['id', 'DESC']], limit: MAX_ROWS });
  return rows.map((row) => {
    const data = row.get({ plain: true });
    for (const key of ['oldImportRate', 'newImportRate', 'oldExportRate', 'newExportRate'])
      data[key] = rateOf(data[key]);
    return data;
  });
}
