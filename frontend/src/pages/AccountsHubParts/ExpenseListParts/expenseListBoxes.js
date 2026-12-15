// The boxes, lists and screen-side sums of the Expense List screen (job expenses paid in cash, by bank or through a
// journal), in the order the iCAFFE screen has them. A box is { key, label, type, options, required, max, dec } - the
// shape the accounting masters use. The server runs the full checks on Save (expense-list/expenseListRules.js).
import { STATUSES, num, round2 } from '../VoucherEntryParts/voucherEntryBoxes';

export const CASH = 'Cash';
export const BANK = 'Bank';
export const JOURNAL = 'Journal';
export const EXPENSE_MODES = [CASH, BANK, JOURNAL];
const CHEQUE_KINDS = ['Cheque', 'Demand Draft', 'NEFT'];
const CATEGORIES = ['Company', 'Branch', 'Division'];
export const CASH_GROUPS = 'Cash-in-Hand';
export const BANK_GROUPS = 'Bank Accounts,Bank OD A/c';

export const HEADER_BOXES = [
  { key: 'voucherNumber', label: 'Voucher No', type: 'shown' }, { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'branch', label: 'Branch', type: 'branch', required: true },
  { key: 'mode', label: 'Cash / Bank / Journal', type: 'select', options: EXPENSE_MODES, required: true }, { key: 'bookLedgerId', label: 'Book', type: 'book', required: true },
  { key: 'bookBalance', label: 'Current Balance', type: 'shown' }, { key: 'chqKind', label: 'Chq/DD', type: 'select', options: CHEQUE_KINDS }, { key: 'chqNo', label: 'Chq/DD No', type: 'text', max: 30 },
  { key: 'chqDate', label: 'Chq/DD Date', type: 'date' }, { key: 'costCentreId', label: 'Cost Center', type: 'costcentre' },
];
export const LINE_BOXES = [
  { key: 'chargeName', label: 'Charge', type: 'charge', required: true }, { key: 'unit', label: 'Unit', type: 'text', max: 6 }, { key: 'quantity', label: 'Qty', type: 'number', dec: [13, 4], required: true },
  { key: 'rate', label: 'Rate', type: 'number', dec: [11, 3], required: true }, { key: 'amount', label: 'Amount', type: 'shown' }, { key: 'remarks', label: 'Remarks', type: 'text', max: 100 },
  { key: 'category', label: 'Category', type: 'select', options: CATEGORIES, required: true }, { key: 'brDiv', label: 'Br/Div', type: 'text', max: 30 }, { key: 'docketNo', label: 'Docket No', type: 'text', max: 50, required: true },
  { key: 'receiptNo', label: 'Rcpt No', type: 'text', max: 20 }, { key: 'receiptDate', label: 'Rcpt Dt', type: 'date' }, { key: 'account', label: 'Account', type: 'shown' },
  { key: 'costCentreId', label: 'Cost Center', type: 'costcentre' },
];
export const CLOSING_BOXES = [
  { key: 'tdsLedgerId', label: 'TDS Account', type: 'ledger' }, { key: 'tdsAmount', label: 'TDS Amount', type: 'number', dec: [12, 2] }, { key: 'total', label: 'Total', type: 'shown' },
  { key: 'payTo', label: 'Pay To', type: 'text', max: 50 }, { key: 'narration', label: 'Narration', type: 'text', max: 500, required: true, span: 2 },
  { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 30 }, { key: 'verifiedDate', label: 'On Date', type: 'date' },
];
export const SEARCH_BOXES = [
  { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' }, { key: 'mode', label: 'Voucher Type', type: 'select', options: [BANK, CASH, JOURNAL] },
  { key: 'chqNo', label: 'Chq/DD No', type: 'text', max: 30 }, { key: 'category', label: 'Category', type: 'select', options: CATEGORIES }, { key: 'docketNo', label: 'Docket No', type: 'text', max: 50 },
  { key: 'costCentreId', label: 'Cost Center', type: 'costcentre' }, { key: 'ledgerId', label: 'Account', type: 'ledger' }, { key: 'vno', label: 'Voucher', type: 'text', max: 40 },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES }, { key: 'userName', label: 'User Name', type: 'text', max: 50 },
];

/** The receipts a charge was paid against: the window of the line. */
export const RECEIPT_ROWS = {
  key: 'receipts', label: 'Receipts', type: 'rows',
  cols: [{ key: 'receiptNo', label: 'Receipt No', type: 'text', max: 20, required: true }, { key: 'receiptDate', label: 'Date', type: 'date' }, { key: 'amount', label: 'Amount', type: 'number', dec: [12, 2] }],
};

export const blankHeader = () => ({
  branch: '', date: '', mode: CASH, bookLedgerId: '', chqKind: '', chqNo: '', chqDate: '', costCentreId: '', tdsLedgerId: '', tdsAmount: '', payTo: '', narration: '', verifiedBy: '', verifiedDate: '',
});
export const blankLine = () => ({
  chargeName: '', ledgerId: '', unit: '', quantity: '1', rate: '', remarks: '', category: 'Company', brDiv: '', docketNo: '', receiptNo: '', receiptDate: '', receipts: [], costCentreId: '',
});

/** Amount of a line: Qty x Rate. */
export const lineAmount = (line) => round2(num(line.quantity) * num(line.rate));
/** Total of the lines, the TDS and what is paid out of the book. */
export const expenseTotalsOf = (header, lines) => {
  const total = round2(lines.reduce((sum, line) => sum + lineAmount(line), 0));
  return { total, tds: round2(header.tdsAmount), paid: round2(total - round2(header.tdsAmount)) };
};
/** What stops Add, in the order of the boxes; nothing when the line can go in the grid. */
export function expenseLineProblem(line) {
  if (!String(line.chargeName || '').trim()) return 'Select Charge';
  if (!line.ledgerId) return 'Charge ' + line.chargeName + ' has no Expense Head - pick it from the list, or set the head in GST Charges';
  if (!(num(line.quantity) > 0)) return 'Enter Qty';
  if (!(num(line.rate) > 0)) return 'Enter Rate';
  if (!String(line.docketNo || '').trim()) return 'Select Docket No';
  return null;
}
