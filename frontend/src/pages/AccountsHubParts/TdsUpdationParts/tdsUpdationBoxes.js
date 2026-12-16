// TDS Payable Updation: the boxes in the order of the iCAFFE page - the Query of the payment vouchers, the challan,
// the Search of the deductions - the columns of the two lists, and what stops Query, Search and Save before they
// are sent. The amounts are checked again on the server (hub/tds-payable/tdsChallanRules.js).

export const SCOPES = ['Company', 'Branch', 'Division'];
export const QUARTERS = ['1', '2', '3', '4'];
const TOLERANCE = 0.005;
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export const QUERY_BOXES = [
  { key: 'from', label: 'From Date', type: 'date', required: true }, { key: 'to', label: 'To Date', type: 'date', required: true },
  { key: 'bankLedgerId', label: 'Bank Name', type: 'bank' }, { key: 'voucherNo', label: 'Voucher No', type: 'text', max: 250 },
];
/** Details: the payment vouchers found; Select comes before these. */
export const VOUCHER_COLUMNS = [
  { key: 'voucherNo', label: 'Voucher No.' }, { key: 'voucherDate', label: 'Voucher Date', type: 'date' }, { key: 'bankName', label: 'Bank Name' },
  { key: 'tdsAmount', label: 'TDS Amount', type: 'money' }, { key: 'tdsSection', label: 'TDS Section' },
];

/** The challan. Date, Voucher No, Bank Name and the three amounts come from the voucher picked and are only shown. */
export const CHALLAN_BOXES = [
  { key: 'voucherDate', label: 'Date', type: 'shown' }, { key: 'challanNo', label: 'Challan No', type: 'text', max: 50, required: true },
  { key: 'voucherNo', label: 'Voucher No', type: 'shown' }, { key: 'bankName', label: 'Bank Name', type: 'shown' },
  { key: 'challanDate', label: 'Challan Date', type: 'date', required: true }, { key: 'tdsAmount', label: 'TDS Amount', type: 'shown' },
  { key: 'bankBranch', label: 'Branch', type: 'text', max: 50 }, { key: 'bankChallanNo', label: 'Bank Challan', type: 'text', max: 50 },
  { key: 'balance', label: 'Balance Amt.', type: 'shown' }, { key: 'instrument', label: 'Instrument', type: 'text', max: 50 },
  { key: 'bsrCode', label: 'BSR Code', type: 'text', max: 50 }, { key: 'adjusted', label: 'Amt. Adjusted', type: 'shown' },
  { key: 'interest', label: 'Interest', type: 'number', dec: 2 }, { key: 'penalty', label: 'Penalty', type: 'number', dec: 2 },
];

export const SEARCH_BOXES = [
  { key: 'tdsLedgerIds', label: 'TDS Account', type: 'accounts', required: true, span: 2 },
  { key: 'scope', label: 'Scope', type: 'select', options: SCOPES }, { key: 'unit', label: 'Select Company Branch Division', type: 'unit' },
  { key: 'partyLedgerId', label: 'Party Name', type: 'party' },
  { key: 'from', label: 'From Date', type: 'date', required: true }, { key: 'to', label: 'To Date', type: 'date', required: true },
];
/** The deductions; Select comes before these, Adj. Amount and Eff. Date are typed. */
export const GRID_COLUMNS = [
  { key: 'partyName', label: 'Party Name' }, { key: 'voucherNumber', label: 'Voucher Number' }, { key: 'voucherDate', label: 'Voucher Date', type: 'date' },
  { key: 'balance', label: 'Balance Amt', type: 'money' }, { key: 'adjusted', label: 'Adj. Amount', type: 'adjust' }, { key: 'effectiveDate', label: 'Eff. Date', type: 'effective' },
  { key: 'flag', label: 'Flag' }, { key: 'tdsLedgerName', label: 'TDS Account Name' },
];
/** Under the grid: the total of its Balance Amt, and the Year and Quarter of Print. */
export const FOOT_BOXES = [
  { key: 'gridBalance', label: 'Balance Amount', type: 'shown' }, { key: 'yearId', label: 'Year', type: 'year' }, { key: 'quarter', label: 'Quarter', type: 'select', options: QUARTERS },
];

export const blankQuery = (today) => ({ from: today, to: today, bankLedgerId: '', voucherNo: '' });
export const blankChallan = () => ({ challanNo: '', challanDate: '', bankBranch: '', bankChallanNo: '', instrument: '', bsrCode: '', interest: '', penalty: '' });
export const blankSearch = () => ({ tdsLedgerIds: [], scope: '', unit: '', partyLedgerId: '', from: '', to: '' });

export function queryProblem(query) {
  if (!query.from) return 'Please select From date.';
  return query.to ? '' : 'Please select To date.';
}
export function searchProblem(filters) {
  if (!filters.tdsLedgerIds.length) return 'Please select TDS Account.';
  if (!filters.from) return 'Please select From date.';
  if (!filters.to) return 'Please select To date.';
  return (filters.scope === 'Branch' || filters.scope === 'Division') && !filters.unit ? 'Please Select relevant Branch/Division.' : '';
}
/** The Search boxes as the server takes them, for the payment voucher in hand (if one is picked). */
export function deductionQueryOf(filters, paymentVoucherId) {
  const [branchCode = '', division = ''] = String(filters.unit || '').split('|');
  const query = { tdsLedgerIds: filters.tdsLedgerIds.join(','), from: filters.from, to: filters.to };
  if (filters.scope) Object.assign(query, { scope: filters.scope, branchCode, division });
  if (filters.partyLedgerId) query.partyLedgerId = filters.partyLedgerId;
  if (paymentVoucherId) query.paymentVoucherId = paymentVoucherId;
  return query;
}

/** How a line of the grid starts: one the challan already holds is ticked with what it holds. */
export const editOf = (row) => ({ ticked: row.flag === 'T', adjusted: row.flag === 'T' ? String(row.adjusted) : '', effectiveDate: row.effectiveDate || '' });
/** What a line counts for now: its Adj. Amount when ticked, else what the challan has saved of it. */
export const countedOf = (row, edit) => (edit && edit.ticked ? Number(edit.adjusted) || 0 : row.flag === 'T' ? row.adjusted : 0);

/**
 * Amt. Adjusted and Balance Amt. of the challan and the Balance Amount under the grid. `saved` is what the voucher has
 * adjusted so far ({ tdsAmount, adjusted }); the lines on the screen count as they are typed now, the saved lines that
 * are not on the screen as they were saved.
 */
export function amountsOf(saved, rows, edits) {
  const onScreenSaved = rows.reduce((sum, row) => sum + (row.flag === 'T' ? row.adjusted : 0), 0);
  const onScreenNow = rows.reduce((sum, row) => sum + countedOf(row, edits[row.key]), 0);
  const adjusted = round2((saved ? saved.adjusted : 0) - onScreenSaved + onScreenNow);
  return { adjusted, balance: round2((saved ? saved.tdsAmount : 0) - adjusted), gridBalance: round2(rows.reduce((sum, row) => sum + row.balance, 0)) };
}

/** What stops Save, in the order the server asks. */
export function saveProblem({ picked, challan, rows, edits, amounts }) {
  if (!picked) return 'Select the TDS payment voucher first (Query)';
  if (!String(challan.challanNo || '').trim()) return 'Please enter Challan No.';
  if (!challan.challanDate) return 'Please select Challan Date.';
  if (Number(challan.interest) < 0 || Number(challan.penalty) < 0) return 'Interest and Penalty cannot be less than zero';
  const ticked = rows.filter((row) => edits[row.key] && edits[row.key].ticked);
  if (!ticked.length) return 'Please Select at least one record';
  for (const row of ticked) {
    const adjusted = Number(edits[row.key].adjusted) || 0;
    if (!(adjusted > 0)) return 'Please enter Adj. Amount of every record selected';
    if (adjusted > row.balance + TOLERANCE) return 'Adj. Amount of ' + row.voucherNumber + ' cannot be more than its Balance Amt (' + row.balance.toFixed(2) + ')';
  }
  return amounts.balance < -TOLERANCE ? 'Adjusted Amount can not be greater than TDS Balance Amount.!' : '';
}
export const challanBodyOf = (picked, challan, rows, edits) => ({
  paymentVoucherId: picked.voucherId, ...challan,
  lines: rows.filter((row) => edits[row.key] && edits[row.key].ticked).map((row) => ({ voucherId: row.voucherId, tdsLedgerId: row.tdsLedgerId, adjusted: Number(edits[row.key].adjusted) || 0, effectiveDate: edits[row.key].effectiveDate || '' })),
});

const two = (value) => String(value).padStart(2, '0');
/** The three months of a quarter of a financial year (quarter 1 starts on the year's first day). */
export function quarterRange(year, quarter) {
  const [startYear, startMonth] = String(year.startDate).split('-').map(Number);
  const first = new Date(Date.UTC(startYear, startMonth - 1 + 3 * (Number(quarter) - 1), 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 3, 0));
  const day = (date) => date.getUTCFullYear() + '-' + two(date.getUTCMonth() + 1) + '-' + two(date.getUTCDate());
  return { from: day(first), to: day(last) };
}
