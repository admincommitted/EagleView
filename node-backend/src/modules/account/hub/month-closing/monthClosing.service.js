import { runSql, selectRows, selectRowsOrEmpty } from '../shared/hubQuery.service.js';
import { nowIso, yearMonths } from '../shared/hubFormat.service.js';
import { ensureMonthClosingTable } from '../shared/hubTables.service.js';
import { findFinancialYear } from '../shared/financialYear.service.js';

const lastDayOfMonth = (date) =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);

/** The twelve months of the year with their closing state and voucher count. */
export async function listYearMonths(requestedYearId) {
  await ensureMonthClosingTable();
  const year = await findFinancialYear(requestedYearId);
  const stateByMonth = new Map((await selectRows('SELECT * FROM AccMonthClosings')).map((row) => [row.month, row]));
  const voucherCounts = await selectRowsOrEmpty(
    `SELECT LEFT(CONVERT(NVARCHAR(10), date, 23), 7) m, count(*) n FROM Vouchers WHERE date >= ? AND date <= ? GROUP BY LEFT(CONVERT(NVARCHAR(10), date, 23), 7)`,
    [year.startDate, year.endDate],
  );
  const vouchersByMonth = new Map(voucherCounts.map((row) => [row.m, row.n]));
  const months = yearMonths(year.startDate).map(({ key, date }) => {
    const state = stateByMonth.get(key) || {};
    return {
      id: key,
      month: key,
      periodName: date.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }) + '-' + date.getUTCFullYear(),
      startDate: key + '-01',
      endDate: lastDayOfMonth(date),
      isClosed: !!state.isClosed,
      closedBy: state.closedBy || '',
      closedOn: state.closedOn || '',
      vouchers: vouchersByMonth.get(key) || 0,
    };
  });
  return { fy: year, months };
}

/** Closes (action "close") or re-opens ("open") a month 'YYYY-MM'. */
export async function setMonthClosed(month, action, closedBy) {
  await ensureMonthClosingTable();
  const isClosed = action === 'close' ? 1 : 0;
  const stamp = nowIso();
  await runSql(
    `UPDATE AccMonthClosings SET isClosed = ?, closedBy = ?, closedOn = ?, updatedAt = ? WHERE month = ?;
      IF @@ROWCOUNT = 0 INSERT INTO AccMonthClosings (month, isClosed, closedBy, closedOn, createdAt, updatedAt) VALUES (?,?,?,?,?,?)`,
    [isClosed, closedBy, stamp, stamp, month, month, isClosed, closedBy, stamp, stamp, stamp],
  );
}

/**
 * Used before any voucher is saved: is the month of this date closed? When the month register cannot be read the
 * answer is an error, never "open": a posting into a closed month must not pass because the database did not answer.
 */
export async function isMonthClosed(date) {
  const month = String(date || '').slice(0, 7);
  try {
    await ensureMonthClosingTable();
    const rows = await selectRows('SELECT isClosed FROM AccMonthClosings WHERE month = ?', [month]);
    return !!(rows[0] && rows[0].isClosed);
  } catch (error) {
    console.error('[Accounts] month closing of', month, 'could not be read:', error.message);
    throw new Error(`Could not check whether month ${month} is closed. Nothing was saved - try again in a moment.`);
  }
}
