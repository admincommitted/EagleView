// Cheque Book Management: the boxes of Add New Cheque(s) and of the Search in the order of the iCAFFE page, the
// columns of the grid, and the words that stop a cancel. What a leaf's status is and which leaves a search keeps is
// decided on the server (hub/cheque-books/chequeLeafRules.js).

export const BANK_GROUPS = 'Bank Accounts,Bank OD A/c';
export const STATUSES = ['Issued', 'Not Issued', 'Cancelled', 'PDC', 'All'];
export const DATE_KINDS = ['Issue Date', 'Received Date'];
export const NO_CHEQUE = 'Please Select Cheque';

/** Add New Cheque(s): a cheque book of a bank - its first leaf and how many leaves follow it. All five are needed. */
export const ADD_BOXES = [
  { key: 'bankLedgerId', label: 'Bank Name', type: 'book', required: true }, { key: 'receivedDate', label: 'Received Date', type: 'date', required: true },
  { key: 'chequeNo', label: 'Cheque No', type: 'text', max: 16, digits: true, required: true }, { key: 'count', label: 'Number of Cheques', type: 'text', max: 3, digits: true, required: true },
  { key: 'branchCode', label: 'Branch', type: 'branch', required: true },
];
export const blankBook = (today, branchCode) => ({ bankLedgerId: '', receivedDate: today, chequeNo: '', count: '', branchCode: branchCode || '' });

/** What stops Add New Cheque(s) before it is sent: every box still empty, named together as iCAFFE does. */
export const newBookProblem = (book) => [
  !book.bankLedgerId && 'Please Select Bank Name', !book.receivedDate && 'Please Enter Received Date', !book.branchCode && 'Please Select Branch Name',
  !String(book.chequeNo || '').trim() && 'Please Enter Cheque No', !String(book.count || '').trim() && 'Please Enter Number of Cheques',
].filter(Boolean).join(', ');

/** Search: the kind of leaves, which date the two date boxes are of, and the boxes that narrow the list. */
export const SEARCH_BOXES = [
  { key: 'status', label: 'Cheques', type: 'select', options: STATUSES, required: true }, { key: 'dateKind', label: 'Date', type: 'select', options: DATE_KINDS, required: true },
  { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
  { key: 'bankLedgerId', label: 'Bank Name', type: 'book' }, { key: 'partyLedgerId', label: 'Party Name', type: 'ledger' }, { key: 'payTo', label: 'Pay To', type: 'text', max: 30 },
  { key: 'chequeNo', label: 'Cheque No', type: 'text', max: 16, digits: true }, { key: 'amount', label: 'Amount', type: 'number', dec: [12, 2] },
];
export const blankSearch = (today) => ({ status: STATUSES[0], dateKind: DATE_KINDS[0], from: today, to: today, bankLedgerId: '', partyLedgerId: '', payTo: '', chequeNo: '', amount: '' });
/** Clear of the Search empties the boxes that narrow the list - the dates too - and leaves the two lists as they are. */
export const clearedSearch = (filters) => ({ ...filters, from: '', to: '', bankLedgerId: '', partyLedgerId: '', payTo: '', chequeNo: '', amount: '' });
/** The search Add New Cheque(s) runs, to show the leaves just added: every leaf of that bank received on that day. */
export const searchOfNewBook = (book) => ({ ...blankSearch(book.receivedDate), status: 'All', dateKind: 'Received Date', bankLedgerId: book.bankLedgerId });

export const REMARKS_BOX = { key: 'remarks', label: 'Remarks', type: 'text', max: 70 };

/** The grid; Select comes before these. */
export const GRID_COLUMNS = [
  { key: 'branch', label: 'Branch' }, { key: 'bankName', label: 'Bank Name' }, { key: 'party', label: 'Party' }, { key: 'payTo', label: 'PayTo' },
  { key: 'receivedDate', label: 'Rec.Date', type: 'date' }, { key: 'issueDate', label: 'Iss.Date', type: 'date' }, { key: 'chequeNo', label: 'Chq. No' },
  { key: 'amount', label: 'Amount', type: 'money' }, { key: 'status', label: 'Status' },
];

/** The rows in the order of a column (a click on its heading); rows that tie keep the order they came in. */
export function sortedRows(rows, sort) {
  if (!sort) return rows;
  const column = GRID_COLUMNS.find((entry) => entry.key === sort.key);
  if (!column) return rows;
  const order = (left, right) => (column.type === 'money'
    ? (Number(left[column.key]) || 0) - (Number(right[column.key]) || 0)
    : String(left[column.key] || '').localeCompare(String(right[column.key] || ''), 'en', { numeric: true, sensitivity: 'base' }));
  const direction = sort.descending ? -1 : 1;
  return rows.map((row, index) => ({ row, index })).sort((left, right) => order(left.row, right.row) * direction || left.index - right.index).map((entry) => entry.row);
}

/** What stops Cancel Cheque: a leaf picked, not issued and not cancelled already, and a remark (a lone "." is none). */
export function cancelProblem(row, remarks) {
  if (!row) return NO_CHEQUE;
  if (row.status !== 'Not Issued') return 'Please Select Valid (Un-Cancel) Cheque';
  const typed = String(remarks || '').trim();
  return !typed || typed === '.' ? 'Please Enter Remarks' : '';
}

/** What stops Un-Cancel Cheque: only a cancelled leaf can be un-cancelled. */
export function uncancelProblem(row) {
  if (!row) return NO_CHEQUE;
  return row.status === 'Cancelled' ? '' : 'Please Select Valid (Cancel) Cheque';
}
