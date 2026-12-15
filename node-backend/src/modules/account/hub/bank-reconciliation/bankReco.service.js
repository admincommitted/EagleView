import { sequelize } from '../../../../config/database.js';
import { VALID_VOUCHER, runSql, selectRows, selectRowsOrEmpty, sqlPlaceholders } from '../shared/hubQuery.service.js';
import { round2, toNumber } from '../shared/hubFormat.service.js';
import { signedOpening } from '../shared/ledgerMovements.service.js';
import { badRequest, notFound } from '../shared/hubHttp.js';
import {
  cleanRecoQuery,
  clearDateRows,
  isoDateOf,
  keepsRecoLine,
  matchClearDates,
  recoQueryProblem,
} from './bankRecoRules.js';

// Bank Reconciliation laid out as on iCAFFE: Search lists the cheques of a bank between two dates, each with its
// Clear Date; Update saves the dates typed (an emptied date un-clears the cheque); Upload takes them from a CSV.
// A clear date is kept on the bank's own line of the voucher (VoucherDetails.clearanceDate), where the older
// reconciliation screen and the reports read it too. Nothing else of a voucher is changed here, and this screen
// makes no table or column of its own.

// the grid shows this many lines; the search says how many there are
const ROW_LIMIT = 2000;
const ID_BATCH = 500;
const NO_BANK = 'Please Select Bank.';
// a date of the database as 2026-12-31, whether the driver hands it over as text or as a Date
const dayOf = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  return value ? String(value).slice(0, 10) : '';
};
const NOT_CLEARED_BY = '(d.clearanceDate IS NULL OR d.clearanceDate > ?)';

async function bankOf(ledgerId) {
  const ledger = (
    await selectRows('SELECT id, name, openingBalance, balanceType FROM AccountLedgers WHERE id = ?', [ledgerId])
  )[0];
  if (!ledger) throw notFound('Bank not found');
  return ledger;
}

// the bank's lines that meet a condition, each with its cheque and (unless `withoutAccounts`) the other account of
// its voucher
async function bankLines(ledgerId, condition, values, withoutAccounts = false) {
  const lines = await selectRows(
    `SELECT d.id, d.voucherId, d.dc, d.amount, d.clearanceDate, d.currency, d.amountFcy, v.date, v.voucherNumber, v.refNo, v.narration
       FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId
      WHERE ${VALID_VOUCHER} AND d.ledgerId = ? AND ${condition} ORDER BY v.date, v.id, d.id`,
    [ledgerId, ...values],
  );
  // the CH/DD No and date typed on Voucher Entry; a database where that screen was never used has no such table
  const cheques = await selectRowsOrEmpty(
    `SELECT e.voucherId, e.chqNo, e.chqDate
       FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId JOIN AccVoucherEntry e ON e.voucherId = v.id
      WHERE ${VALID_VOUCHER} AND d.ledgerId = ? AND ${condition}`,
    [ledgerId, ...values],
  );
  const chequeOf = new Map(cheques.map((cheque) => [cheque.voucherId, cheque]));
  const others = withoutAccounts
    ? []
    : await selectRows(
        `SELECT d2.voucherId, d2.amount, l2.name
           FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId
           JOIN VoucherDetails d2 ON d2.voucherId = v.id AND d2.ledgerId <> d.ledgerId JOIN AccountLedgers l2 ON l2.id = d2.ledgerId
          WHERE ${VALID_VOUCHER} AND d.ledgerId = ? AND ${condition}`,
        [ledgerId, ...values],
      );
  // the account a cheque was received from or paid to: the largest other line of its voucher
  const accountOf = new Map();
  for (const other of others) {
    const known = accountOf.get(other.voucherId);
    if (!known || toNumber(other.amount) > known.amount) {
      accountOf.set(other.voucherId, { name: other.name, amount: toNumber(other.amount) });
    }
  }
  return lines.map((line) => ({
    id: line.id,
    voucherId: line.voucherId,
    accountName: (accountOf.get(line.voucherId) || {}).name || '',
    voucherDate: dayOf(line.date),
    chequeDate: dayOf((chequeOf.get(line.voucherId) || {}).chqDate),
    chequeNo: (chequeOf.get(line.voucherId) || {}).chqNo || line.refNo || '',
    dc: line.dc,
    amount: round2(line.amount),
    clearDate: dayOf(line.clearanceDate),
    narration: line.narration || '',
    voucherNumber: line.voucherNumber || '',
    fcAmount: line.currency && line.currency !== 'INR' ? round2(line.amountFcy) : 0,
    currency: line.currency || 'INR',
  }));
}

/**
 * Search: the cheques of the bank between the two dates that the boxes ask for, and what the reconciliation
 * statement as on the To date needs - the balance of the books, and every cheque up to that date the bank had not
 * cleared by then (`openLines`), issued (`notPresented`) and deposited (`notCredited`).
 */
export async function searchBankReco(rawQuery) {
  const query = cleanRecoQuery(rawQuery);
  const problem = recoQueryProblem(query);
  if (problem) throw badRequest(problem);
  const bank = await bankOf(query.ledgerId);
  const inPeriod = await bankLines(query.ledgerId, 'v.date >= ? AND v.date <= ?', [query.from, query.to]);
  const rows = inPeriod.filter((line) => keepsRecoLine(line, query));
  const moved = (
    await selectRows(
      `SELECT coalesce(sum(CASE WHEN d.dc = 'Dr' THEN d.amount ELSE -d.amount END), 0) n
         FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId WHERE ${VALID_VOUCHER} AND d.ledgerId = ? AND v.date <= ?`,
      [query.ledgerId, query.to],
    )
  )[0];
  const openLines = await bankLines(query.ledgerId, `v.date <= ? AND ${NOT_CLEARED_BY}`, [query.to, query.to]);
  const openOf = (dc) => round2(openLines.filter((line) => line.dc === dc).reduce((sum, line) => sum + line.amount, 0));
  return {
    bank: { id: bank.id, name: bank.name },
    from: query.from,
    to: query.to,
    rows: rows.slice(0, ROW_LIMIT),
    count: rows.length,
    statement: {
      bookBalance: round2(signedOpening(bank) + toNumber(moved.n)),
      notPresented: openOf('Cr'),
      notCredited: openOf('Dr'),
    },
    openLines,
  };
}

// the clear dates written on the lines of the bank named - never on a line of another account
async function saveClearDates(ledgerId, updates) {
  await sequelize.transaction(async (transaction) => {
    for (const update of updates) {
      await runSql(
        'UPDATE VoucherDetails SET clearanceDate = ? WHERE id = ? AND ledgerId = ?',
        [update.clearDate || null, update.id, ledgerId],
        transaction,
      );
    }
  });
}

// the clear date each of these lines of the bank has now; a line of another account is not among them
async function clearDatesNow(ledgerId, lineIds) {
  const datesNow = new Map();
  for (let start = 0; start < lineIds.length; start += ID_BATCH) {
    const batch = lineIds.slice(start, start + ID_BATCH);
    const lines = await selectRows(
      `SELECT id, clearanceDate FROM VoucherDetails WHERE ledgerId = ? AND id IN (${sqlPlaceholders(batch)})`,
      [ledgerId, ...batch],
    );
    for (const line of lines) datesNow.set(line.id, dayOf(line.clearanceDate));
  }
  return datesNow;
}

/**
 * Update: the rows of the grid as they stand - a row with a Clear Date is cleared on that date, a row whose date was
 * emptied is not cleared any more. Only the lines whose date really differs are written. Answers how many rows are
 * cleared, how many are not, and how many were changed.
 */
export async function updateBankReco(body) {
  const ledgerId = Number(body && body.ledgerId) || 0;
  if (!ledgerId) throw badRequest(NO_BANK);
  await bankOf(ledgerId);
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const updates = rows.map((row) => {
    const typed = String(row.clearDate || '').trim();
    const clearDate = isoDateOf(typed);
    if (typed && !clearDate) throw badRequest('Clear Date ' + typed + ' is not a date');
    return { id: Number(row.id) || 0, clearDate };
  });
  const datesNow = await clearDatesNow(ledgerId, updates.map((update) => update.id).filter(Boolean));
  if (updates.some((update) => !datesNow.has(update.id))) {
    throw badRequest('A row of the grid is not a cheque of this bank - Search again');
  }
  const changed = updates.filter((update) => datesNow.get(update.id) !== update.clearDate);
  await saveClearDates(ledgerId, changed);
  const cleared = updates.filter((update) => update.clearDate).length;
  return { cleared, uncleared: updates.length - cleared, changed: changed.length };
}

/**
 * Upload: the clear dates of a CSV (the layout of Sample CSV File) written on the cheques they name. Answers how
 * many cheques were cleared and the rows that found no cheque, with the reason - the list "Download Failed Cheque"
 * gives.
 */
export async function uploadBankReco(file, query) {
  const ledgerId = Number(query && query.ledgerId) || 0;
  if (!ledgerId) throw badRequest(NO_BANK);
  await bankOf(ledgerId);
  if (!file || !file.buffer || !/\.csv$/i.test(String(file.originalname || ''))) {
    throw badRequest('Upload a CSV file - use Sample CSV File for the layout');
  }
  let csvRows;
  try {
    csvRows = clearDateRows(file.buffer.toString('utf8'));
  } catch (error) {
    throw badRequest(error.message);
  }
  const lines = await bankLines(ledgerId, '1 = 1', [], true);
  const { updates, failed } = matchClearDates(csvRows, lines, ledgerId);
  await saveClearDates(ledgerId, updates);
  return { updated: updates.length, failed };
}
