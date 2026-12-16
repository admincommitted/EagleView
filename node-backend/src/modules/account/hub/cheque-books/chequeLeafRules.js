// Cheque Book Management as iCAFFE has it: cheque leaves added a book at a time, searched by their status, and
// cancelled or un-cancelled with a remark. Nothing here touches the database: the boxes of a new book, the leaves of
// a book, what a leaf's status is, which leaves a search keeps and when a leaf may be cancelled.

export const STATUSES = ['Issued', 'Not Issued', 'Cancelled', 'PDC', 'All'];
export const DATE_KINDS = ['Issue Date', 'Received Date'];
export const MAX_CHEQUE_DIGITS = 16;
export const MAX_NEW_LEAVES = 999;
export const MAX_REMARKS = 70;
/** The leaves of one book a search walks through; a book added here never has more than 999. */
export const MAX_LEAVES_OF_A_BOOK = 1000;
export const NO_CHEQUE = 'Please Select Cheque';

const SAME = 0.005;
const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const idOf = (value) => Number.parseInt(value, 10) || 0;
const num = (value) => {
  const parsed = Number.parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const pad = (value) => String(value).padStart(2, '0');

/** 24-11-2026, 24/11/2026 and 2026-11-24 all come as a date; the answer is 2026-11-24, or '' when it is no date. */
export function isoDateOf(value) {
  const typed = text(value);
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(typed);
  let parts = match ? [match[1], match[2], match[3]] : null;
  if (!parts) {
    match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(typed);
    parts = match ? [match[3], pad(match[2]), pad(match[1])] : null;
  }
  if (!parts) return '';
  const day = parts.join('-');
  const date = new Date(day + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : '';
}

/**
 * A cheque no as the number it is, for comparing: "000123", "123" and "000 123" are the same leaf. A reference that
 * is not a plain number (NEFT-9, UTR123) is no cheque no - the answer is ''.
 */
export function leafKey(chequeNo) {
  const digits = text(chequeNo).replace(/[\s-]/g, '');
  return /^\d{1,20}$/.test(digits) ? digits.replace(/^0+(?=\d)/, '') : '';
}

// ---- Add New Cheque(s)

/** The five boxes of a new cheque book as they are used. */
export const cleanNewBook = (body) => {
  const source = body || {};
  return {
    bankLedgerId: idOf(source.bankLedgerId),
    receivedDate: isoDateOf(source.receivedDate),
    branchCode: upper(source.branchCode),
    chequeNo: text(source.chequeNo),
    count: text(source.count),
  };
};

/** What stops a new cheque book, in iCAFFE's words: every box still missing together, then what is wrong in one. */
export function newBookProblem(book) {
  const missing = [
    !book.bankLedgerId && 'Please Select Bank Name',
    !book.receivedDate && 'Please Enter Received Date',
    !book.branchCode && 'Please Select Branch Name',
    !book.chequeNo && 'Please Enter Cheque No',
    !book.count && 'Please Enter Number of Cheques',
  ].filter(Boolean);
  if (missing.length) return missing.join(', ');
  if (!new RegExp('^\\d{1,' + MAX_CHEQUE_DIGITS + '}$').test(book.chequeNo)) {
    return 'Cheque No takes digits only, up to ' + MAX_CHEQUE_DIGITS;
  }
  const count = Number(book.count);
  if (!/^\d{1,3}$/.test(book.count) || count < 1) return 'Number of Cheques is 1 to ' + MAX_NEW_LEAVES;
  if (String(BigInt(book.chequeNo) + BigInt(count - 1)).length > Math.max(book.chequeNo.length, MAX_CHEQUE_DIGITS)) {
    return 'The last cheque no of the book would be longer than ' + MAX_CHEQUE_DIGITS + ' digits';
  }
  return null;
}

/** First and last leaf of a new book; the last keeps the zeros in front of the first (000751 + 50 -> 000800). */
export function bookRangeOf(chequeNo, count) {
  const last = String(BigInt(chequeNo) + BigInt(Number(count) - 1));
  return { fromNo: chequeNo, toNo: last.padStart(chequeNo.length, '0') };
}

// the first and last leaf of a book as numbers; null when the book's own boxes are not cheque numbers
function rangeOf(book) {
  const from = leafKey(book.fromNo);
  const to = leafKey(book.toNo);
  if (!from || !to || BigInt(to) < BigInt(from)) return null;
  return { from: BigInt(from), to: BigInt(to) };
}

/** Whether two cheque books share a leaf. */
export function booksOverlap(left, right) {
  const first = rangeOf(left);
  const second = rangeOf(right);
  return Boolean(first && second && first.from <= second.to && second.from <= first.to);
}

/**
 * The leaves of a book in order, written as wide as its first leaf: [{ chequeNo, key }]. `isCut` says the book has
 * more leaves than a search walks through.
 */
export function leavesOf(book, limit = MAX_LEAVES_OF_A_BOOK) {
  const range = rangeOf(book);
  if (!range) return { leaves: [], isCut: false };
  const width = text(book.fromNo).replace(/[\s-]/g, '').length;
  const leaves = [];
  for (let number = range.from; number <= range.to && leaves.length < limit; number += 1n) {
    leaves.push({ chequeNo: String(number).padStart(width, '0'), key: String(number) });
  }
  return { leaves, isCut: range.to - range.from + 1n > BigInt(limit) };
}

// ---- the status of a leaf

/** The ways of paying on Payment Voucher that write a cheque; with any other (NEFT, Online) the number is no cheque. */
export const CHEQUE_PAY_BY = ['CHQ-DD', 'PDC'];
export const PDC = 'PDC';

/**
 * Issued when a payment has used the leaf - PDC when that payment was made as a post-dated cheque; else Cancelled
 * when the leaf was cancelled here; else Not Issued.
 */
export function leafStatusOf({ payment, isCancelled }) {
  if (payment) return payment.payBy === PDC ? 'PDC' : 'Issued';
  return isCancelled ? 'Cancelled' : 'Not Issued';
}

/**
 * The cheque no a payment was made with: the CHQ/DD No of Payment Voucher when it was paid by cheque, the ref no of
 * a voucher from any other screen. '' when it is no cheque.
 */
export function chequeKeyOf(line, entry) {
  if (!entry) return leafKey(line.refNo);
  return CHEQUE_PAY_BY.includes(text(entry.payBy)) ? leafKey(entry.chqNo) : '';
}

// ---- Query

/** The boxes of the search as they are used. */
export const cleanChequeQuery = (query) => {
  const source = query || {};
  return {
    status: STATUSES.includes(source.status) ? source.status : STATUSES[0],
    dateKind: DATE_KINDS.includes(source.dateKind) ? source.dateKind : DATE_KINDS[0],
    from: isoDateOf(source.from),
    to: isoDateOf(source.to),
    bankLedgerId: idOf(source.bankLedgerId),
    partyLedgerId: idOf(source.partyLedgerId),
    payTo: upper(source.payTo),
    chequeNo: text(source.chequeNo).replace(/[\s-]/g, ''),
    amount: text(source.amount) === '' ? null : Math.round(num(source.amount) * 100) / 100,
  };
};

export const chequeQueryProblem = (query) =>
  query.from && query.to && query.from > query.to ? 'From date cannot be after To date' : null;

/**
 * Whether a leaf is in the grid. A date box left empty asks nothing; with a date, a leaf that has no date of the
 * kind picked (a leaf not issued has no Issue Date) is left out. Party, Pay To and Amount are of the payment, so
 * they keep issued leaves only.
 */
export function keepsCheque(row, query) {
  if (query.status !== 'All' && row.status !== query.status) return false;
  const day = query.dateKind === 'Received Date' ? row.receivedDate : row.issueDate;
  if (query.from && !(day && day >= query.from)) return false;
  if (query.to && !(day && day <= query.to)) return false;
  if (query.bankLedgerId && row.bankLedgerId !== query.bankLedgerId) return false;
  if (query.partyLedgerId && row.partyLedgerId !== query.partyLedgerId) return false;
  if (query.payTo && !upper(row.payTo).includes(query.payTo)) return false;
  if (query.chequeNo && !row.chequeNo.includes(query.chequeNo)) return false;
  if (query.amount !== null && !(row.amount !== null && Math.abs(num(row.amount) - query.amount) < SAME)) return false;
  return true;
}

// ---- Cancel Cheque / Un-Cancel Cheque

/** What stops a cancel: only a leaf not issued can be cancelled, and it needs a remark (a lone "." is none). */
export function cancelProblem(row, remarks) {
  if (!row) return NO_CHEQUE;
  if (row.status !== 'Not Issued') return 'Please Select Valid (Un-Cancel) Cheque';
  const typed = text(remarks);
  if (!typed || typed === '.') return 'Please Enter Remarks';
  return typed.length > MAX_REMARKS ? 'Remarks take ' + MAX_REMARKS + ' letters' : null;
}

/** What stops an un-cancel: only a cancelled leaf can be un-cancelled. */
export function uncancelProblem(row) {
  if (!row) return NO_CHEQUE;
  return row.status === 'Cancelled' ? null : 'Please Select Valid (Cancel) Cheque';
}
