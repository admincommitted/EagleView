// Bank Reconciliation: the boxes of the search and of the foot in the order of the iCAFFE page, the columns of the
// grid and of the CSV of clear dates, and the reconciliation statement worked from a search.
// Which lines a search keeps and how an uploaded CSV finds its cheques is decided on the server
// (hub/bank-reconciliation/bankRecoRules.js).

export const BANK_GROUPS = 'Bank Accounts,Bank OD A/c';
export const STATUSES = ['All', 'Cleared', 'Un-Cleared'];
export const SIDES = ['CR', 'DR'];
export const CONDITIONS = ['=', '<=', '>='];
export const NO_BANK = 'Please Select Bank.';
export const NOT_CSV = 'Upload a CSV file - use Sample CSV File for the layout';

// CR / DR and the condition belong to the Amount box: they ask nothing until an amount is typed
export const SEARCH_BOXES = [
  { key: 'ledgerId', label: 'Bank Name', type: 'book', required: true }, { key: 'from', label: 'From Date', type: 'date', required: true }, { key: 'to', label: 'To Date', type: 'date', required: true },
  { key: 'status', label: 'Cheques', type: 'select', options: STATUSES, required: true },
  { key: 'side', label: 'CR / DR', type: 'select', options: SIDES, required: true }, { key: 'condition', label: 'Condition', type: 'select', options: CONDITIONS, required: true },
  { key: 'amount', label: 'Amount', type: 'number', dec: [12, 2] },
];
export const blankSearch = (today) => ({ ledgerId: '', from: today, to: today, status: STATUSES[0], side: SIDES[0], condition: CONDITIONS[0], amount: '' });

/** Closing Balance as Per Bank Statement: Currency - Amount - CR / DR. The statement is worked in rupees. */
export const FOOT_BOXES = [
  { key: 'currency', label: 'Currency', type: 'shown' }, { key: 'amount', label: 'Amount', type: 'number', dec: [14, 2] }, { key: 'side', label: 'CR / DR', type: 'select', options: SIDES, required: true },
];
export const blankFoot = () => ({ currency: 'INR', amount: '', side: SIDES[0] });

/** The grid, and Print List. */
export const GRID_COLUMNS = [
  { key: 'accountName', label: 'Account Name' }, { key: 'voucherDate', label: 'Voucher Date', type: 'date' }, { key: 'chequeDate', label: 'Cheq. Date', type: 'date' }, { key: 'chequeNo', label: 'CH/DD NO' },
  { key: 'dr', label: 'Dr. Amount', type: 'money' }, { key: 'cr', label: 'Cr. Amount', type: 'money' }, { key: 'clearDate', label: 'Clear Date', type: 'date' },
  { key: 'narration', label: 'Narration' }, { key: 'voucherNumber', label: 'Voucher No' }, { key: 'fcAmount', label: 'FC Amt.', type: 'money' }, { key: 'currency', label: 'Curr.' },
];
export const FIRST_SORT = { key: 'accountName', descending: false };

const num = (value) => Number.parseFloat(String(value ?? '').replace(/,/g, '')) || 0;
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100 || 0;

/** A cheque of a search as a row of the grid, with the Clear Date as it stands on the screen. */
export const gridRowOf = (line, clearDate) => ({
  ...line, clearDate, dr: line.dc === 'Dr' ? line.amount : '', cr: line.dc === 'Cr' ? line.amount : '', fcAmount: num(line.fcAmount) ? line.fcAmount : '',
});

/** The rows in the order of a column (a click on its heading): figures by size, everything else as text. */
export function sortedRows(rows, sort) {
  const column = GRID_COLUMNS.find((entry) => entry.key === sort.key) || GRID_COLUMNS[0];
  const order = (left, right) => (column.type === 'money'
    ? num(left[column.key]) - num(right[column.key])
    : String(left[column.key] || '').localeCompare(String(right[column.key] || ''), 'en', { numeric: true, sensitivity: 'base' }));
  const direction = sort.descending ? -1 : 1;
  // rows that tie keep the order of the search (by voucher date), whichever way the column runs
  return rows.map((row, index) => ({ row, index })).sort((left, right) => order(left.row, right.row) * direction || left.index - right.index).map((entry) => entry.row);
}

export const gridTotalsOf = (rows) => ({ dr: round2(rows.reduce((sum, row) => sum + num(row.dr), 0)), cr: round2(rows.reduce((sum, row) => sum + num(row.cr), 0)) });

/**
 * The reconciliation statement as on the To date: the balance of the books, plus the cheques issued and not yet
 * presented, less the deposits not yet credited, is the balance the bank should show; against the closing balance
 * typed from the bank statement it leaves the difference. A balance is positive when the bank holds our money - Dr
 * in the books, CR on the bank's statement.
 */
export function recoStatementOf(figures, foot) {
  const asPerBank = round2(num(figures.bookBalance) + num(figures.notPresented) - num(figures.notCredited));
  const isTyped = String(foot.amount ?? '').trim() !== '';
  const statementBalance = isTyped ? round2(num(foot.amount) * (foot.side === 'DR' ? -1 : 1)) : null;
  return {
    bookBalance: round2(num(figures.bookBalance)), notPresented: round2(num(figures.notPresented)), notCredited: round2(num(figures.notCredited)),
    asPerBank, statementBalance, difference: isTyped ? round2(statementBalance - asPerBank) : null,
  };
}

// ---- the CSV of clear dates
export const CSV_COLUMNS = ['BANKBOOKID', 'BANKNAME', 'CHEQUENO', 'CHQAMOUNT', 'CLEARDATE', 'VoucherNo', 'VoucherDate', 'VMID', 'TRID'];
const slashDate = (isoDate) => (isoDate ? String(isoDate).slice(0, 10).split('-').reverse().join('/') : '');
// an apostrophe in front keeps Excel from turning a cheque no or a date into a number
const asText = (value) => "'" + (value ?? '');

/** Sample CSV File: the cheques of the grid, one row each, with CLEARDATE to fill in. */
export const sampleCsvRows = (bank, rows) => rows.map((row) => [
  bank.id, bank.name, asText(row.chequeNo), row.dc === 'Dr' ? row.dr : row.cr, slashDate(row.clearDate), asText(row.voucherNumber), asText(slashDate(row.voucherDate)), asText(row.voucherId), asText(row.id),
]);

/** Download Failed Cheque: the rows of the last upload that found no cheque, as they were sent, and why. */
export const FAILED_COLUMNS = [...CSV_COLUMNS, 'Reason'];
export const failedCsvRows = (failed) => failed.map((row) => [
  row.bankBookId || '', row.bankName, asText(row.chequeNo), row.amount || '', row.clearDateText, asText(row.voucherNo), asText(row.voucherDate), row.voucherId ? asText(row.voucherId) : '', row.lineId ? asText(row.lineId) : '', row.reason,
]);
