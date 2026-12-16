// Bank Reconciliation as iCAFFE has it: the cheques of a bank between two dates, each with the date the bank cleared
// it. Nothing here touches the database: the boxes of the search, which lines it keeps, the CSV of clear dates and the
// reconciliation statement.

export const STATUSES = ['All', 'Cleared', 'Un-Cleared'];
export const SIDES = ['CR', 'DR'];
export const CONDITIONS = ['=', '<=', '>='];
/** The columns of the CSV of clear dates, as iCAFFE's Sample CSV File has them. */
export const CSV_COLUMNS = [
  'BANKBOOKID',
  'BANKNAME',
  'CHEQUENO',
  'CHQAMOUNT',
  'CLEARDATE',
  'VoucherNo',
  'VoucherDate',
  'VMID',
  'TRID',
];

const SAME = 0.005;
const num = (value) => {
  const parsed = Number.parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100 || 0;
const idOf = (value) => Number.parseInt(value, 10) || 0;
const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const pad = (value) => String(value).padStart(2, '0');

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const fullYear = (year) => (String(year).length === 2 ? '20' + year : String(year));

/**
 * 24-11-2026, 24/11/2026, 24-Nov-26 and 2026-11-24 all come as a date (day first, the way a bank statement and
 * Excel in India write it); the answer is 2026-11-24, or '' when it is no date.
 */
export function isoDateOf(value) {
  const typed = text(value);
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(typed);
  let parts = match ? [match[1], match[2], match[3]] : null;
  if (!parts) {
    match = /^(\d{1,2})[-/. ](\d{1,2}|[A-Za-z]{3,9})[-/. ](\d{4}|\d{2})$/.exec(typed);
    const month =
      match && (/^\d+$/.test(match[2]) ? Number(match[2]) : MONTHS.indexOf(upper(match[2]).slice(0, 3)) + 1);
    parts = match && month ? [fullYear(match[3]), pad(month), pad(match[1])] : null;
  }
  if (!parts) return '';
  const day = parts.join('-');
  const date = new Date(day + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : '';
}

/**
 * The boxes of the search as they are used. CR / DR and the condition belong to the Amount box: they ask nothing
 * until an amount is typed.
 */
export const cleanRecoQuery = (query) => {
  const source = query || {};
  return {
    ledgerId: idOf(source.ledgerId),
    from: isoDateOf(source.from),
    to: isoDateOf(source.to),
    status: STATUSES.includes(source.status) ? source.status : STATUSES[0],
    side: SIDES.includes(upper(source.side)) ? upper(source.side) : SIDES[0],
    condition: CONDITIONS.includes(source.condition) ? source.condition : CONDITIONS[0],
    amount: text(source.amount) === '' ? null : round2(num(source.amount)),
  };
};

/** What stops a search, in iCAFFE's words: every box still missing, together. */
export function recoQueryProblem(query) {
  const missing = [
    !query.ledgerId && 'Please Select Bank.',
    !query.from && 'Please Select From Date.',
    !query.to && 'Please Select To Date.',
  ].filter(Boolean);
  if (missing.length) return missing.join(' ');
  return query.from > query.to ? 'From Date cannot be after To Date' : null;
}

const isCleared = (line) => Boolean(isoDateOf(line.clearDate));

/**
 * Whether a line of the bank is in the grid: All / Cleared / Un-Cleared by its clear date and, when an amount is
 * typed, only the lines of the side picked (CR or DR) whose amount meets the condition.
 */
export function keepsRecoLine(line, query) {
  if (query.status === 'Cleared' && !isCleared(line)) return false;
  if (query.status === 'Un-Cleared' && isCleared(line)) return false;
  if (query.amount === null) return true;
  if (upper(line.dc) !== query.side) return false;
  const amount = round2(num(line.amount));
  if (query.condition === '<=') return amount <= query.amount + SAME;
  if (query.condition === '>=') return amount >= query.amount - SAME;
  return Math.abs(amount - query.amount) < SAME;
}

// one row of a CSV: quoted values may hold commas and doubled quotes
function csvCells(row) {
  const cells = [];
  let cell = '';
  let isQuoted = false;
  for (let at = 0; at < row.length; at += 1) {
    const char = row[at];
    if (isQuoted && char === '"' && row[at + 1] === '"') {
      cell += '"';
      at += 1;
    } else if (char === '"') {
      isQuoted = !isQuoted;
    } else if (char === ',' && !isQuoted) {
      cells.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  // the sample file writes a cheque no as '000123 so that Excel leaves its zeros alone
  return cells.map((value) => value.trim().replace(/^'/, ''));
}

/**
 * The rows of an uploaded CSV of clear dates, by the names of its columns (in any order and letter case). A text
 * without the CLEARDATE column, or without one of TRID / VMID / CHEQUENO to find the cheque by, is refused.
 */
export function clearDateRows(csvText) {
  const rows = String(csvText ?? '')
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((row) => row.trim());
  if (!rows.length) throw new Error('The file is empty - use Sample CSV File for the layout');
  const heads = csvCells(rows[0]).map(upper);
  const at = (name) => heads.indexOf(upper(name));
  if (at('CLEARDATE') < 0 || ['TRID', 'VMID', 'CHEQUENO'].every((name) => at(name) < 0)) {
    throw new Error('This is not the CSV of clear dates - use Sample CSV File for the layout');
  }
  return rows.slice(1).map((row, index) => {
    const cells = csvCells(row);
    const cell = (name) => (at(name) < 0 ? '' : text(cells[at(name)]));
    return {
      rowNo: index + 2,
      bankBookId: idOf(cell('BANKBOOKID')),
      bankName: cell('BANKNAME'),
      chequeNo: cell('CHEQUENO'),
      amount: round2(num(cell('CHQAMOUNT'))),
      clearDateText: cell('CLEARDATE'),
      clearDate: isoDateOf(cell('CLEARDATE')),
      voucherNo: cell('VoucherNo'),
      voucherDate: cell('VoucherDate'),
      voucherId: idOf(cell('VMID')),
      lineId: idOf(cell('TRID')),
    };
  });
}

// a cheque no without its punctuation and leading zeros (Excel drops the zeros of 000123)
const bareNo = (value) =>
  upper(value)
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+(?=.)/, '');

/**
 * The uploaded rows against the cheques of the bank: a row finds its cheque by TRID (the line), else by VMID (the
 * voucher) and the amount, else by the cheque no and the amount. A row with a clear date and its cheque becomes an
 * update; a row with no date is left alone; every other row is a failed cheque, with the reason.
 * `lines` are the bank's lines ({ id, voucherId, chequeNo, amount, voucherNumber }).
 */
export function matchClearDates(csvRows, lines, bankLedgerId) {
  const used = new Set();
  const updates = [];
  const failed = [];
  const sameAmount = (line, row) => !row.amount || Math.abs(num(line.amount) - row.amount) < SAME;
  for (const row of csvRows) {
    if (!row.clearDateText) continue;
    const fail = (reason) => failed.push({ ...row, reason });
    if (!row.clearDate) {
      fail('CLEARDATE is not a date (dd/mm/yyyy)');
      continue;
    }
    if (row.bankBookId && bankLedgerId && row.bankBookId !== bankLedgerId) {
      fail('The row is of another bank');
      continue;
    }
    const free = lines.filter((line) => !used.has(line.id));
    const line =
      (row.lineId && free.find((entry) => entry.id === row.lineId)) ||
      (row.voucherId && free.find((entry) => entry.voucherId === row.voucherId && sameAmount(entry, row))) ||
      (row.chequeNo &&
        free.find((entry) => bareNo(entry.chequeNo) === bareNo(row.chequeNo) && sameAmount(entry, row))) ||
      null;
    if (!line) {
      fail('No cheque of this bank matches the row');
      continue;
    }
    if (!sameAmount(line, row)) {
      fail('The amount differs from the cheque (' + round2(num(line.amount)).toFixed(2) + ')');
      continue;
    }
    used.add(line.id);
    updates.push({ id: line.id, clearDate: row.clearDate });
  }
  return { updates, failed };
}
