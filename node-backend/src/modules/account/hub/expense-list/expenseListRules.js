// What the Expense List screen (as on iCAFFE: job expenses paid in cash, by bank or through a journal) may save, and
// what such a voucher posts to the books. No database here, so the checks and the posting can be run on their own.
//
// Every line is a charge of a docket: its expense head is debited. The book (cash / bank; for Journal the account that
// is owed the money) is credited with the total less the TDS.

const PAISA = 0.005;
const CASH = 'Cash';
const BANK = 'Bank';
const JOURNAL = 'Journal';

export const EXPENSE_MODES = [CASH, BANK, JOURNAL];
export const CHEQUE_KINDS = ['Cheque', 'Demand Draft', 'NEFT'];
export const EXPENSE_CATEGORIES = ['Company', 'Branch', 'Division'];
export const JOURNAL_MODE = JOURNAL;

const isBlank = (value) => value === null || value === undefined || String(value).trim() === '';
const text = (value, max) => {
  const trimmed = isBlank(value) ? '' : String(value).trim();
  return max ? trimmed.slice(0, max) : trimmed;
};
const num = (value) => {
  const parsed = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round(num(value) * 100) / 100;
const round3 = (value) => Math.round(num(value) * 1000) / 1000;
const idOf = (value) => Number(value) || null;
const oneOf = (list, value, otherwise = '') => (list.includes(value) ? value : otherwise);
// a day as YYYY-MM-DD, or nothing when it is not a real day of the calendar (30 February)
const dayOf = (value) => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  const day = text(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const time = Date.parse(day + 'T00:00:00Z');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day ? day : '';
};

/** The boxes that belong to the voucher as a whole. Cheque details belong to a bank payment only. */
export function cleanExpenseHeader(header) {
  const mode = oneOf(EXPENSE_MODES, header.mode);
  const isBank = mode === BANK;
  return {
    branchCode: text(header.branchCode, 20).toUpperCase(),
    division: text(header.division, 2).toUpperCase(),
    date: dayOf(header.date),
    mode,
    bookLedgerId: idOf(header.bookLedgerId),
    chqKind: isBank ? oneOf(CHEQUE_KINDS, header.chqKind) : '',
    chqNo: isBank ? text(header.chqNo) : '',
    chqDate: isBank ? dayOf(header.chqDate) : '',
    costCentreId: idOf(header.costCentreId),
    tdsLedgerId: idOf(header.tdsLedgerId),
    tdsAmount: round2(header.tdsAmount),
    payTo: text(header.payTo),
    narration: text(header.narration),
    verifiedBy: text(header.verifiedBy),
    verifiedDate: dayOf(header.verifiedDate),
  };
}

// the receipts a charge was paid against (the window of the line): the rows that carry an amount
const cleanReceipts = (rows) =>
  (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      receiptNo: text(row.receiptNo, 20),
      receiptDate: dayOf(row.receiptDate),
      amount: round2(row.amount),
    }))
    .filter((row) => row.amount > 0);

/** One line as it is kept with the voucher: trimmed, as numbers, with Amount = Qty x Rate. */
export function cleanExpenseLine(line) {
  const quantity = num(line.quantity);
  const rate = round3(line.rate);
  return {
    chargeName: text(line.chargeName, 100),
    ledgerId: idOf(line.ledgerId),
    unit: text(line.unit, 6),
    quantity,
    rate,
    amount: round2(quantity * rate),
    remarks: text(line.remarks),
    category: oneOf(EXPENSE_CATEGORIES, line.category, 'Company'),
    brDiv: text(line.brDiv, 30),
    docketNo: text(line.docketNo, 50),
    receiptNo: text(line.receiptNo, 20),
    receiptDate: dayOf(line.receiptDate),
    receipts: cleanReceipts(line.receipts),
    costCentreId: idOf(line.costCentreId),
  };
}

/** The first thing wrong with one line (a cleaned one), in the order of its boxes; nothing when it can be added. */
export function expenseLineProblem(line) {
  if (!line.chargeName) return 'Select Charge';
  if (!line.ledgerId) return 'Charge ' + line.chargeName + ' has no Expense Head - set it in GST Charges';
  if (!(line.quantity > 0)) return 'Enter Qty';
  if (!(line.rate > 0)) return 'Enter Rate';
  if (line.remarks.length > 100) return 'Remarks can be at most 100 characters';
  if (!line.docketNo) return 'Select Docket No';
  return null;
}

// the receipts of a line: each with its number and a date not after today, together the Amount of the line
function receiptsProblem(line, today) {
  if (!line.receipts.length) return null;
  if (line.receipts.some((row) => !row.receiptNo)) return 'enter the Receipt No of every receipt';
  if (line.receipts.some((row) => row.receiptDate && row.receiptDate > today))
    return 'Receipt Date cannot be after today';
  const total = round2(line.receipts.reduce((sum, row) => sum + row.amount, 0));
  return Math.abs(total - line.amount) > PAISA
    ? 'the receipts should add up to the Amount (' + line.amount.toFixed(2) + ')'
    : null;
}

/** Total of the lines, the TDS and what is paid out of the book. */
export function expenseTotalsOf(header, lines) {
  const total = round2(lines.reduce((sum, line) => sum + line.amount, 0));
  return { total, tds: header.tdsAmount, paid: round2(total - header.tdsAmount) };
}

/**
 * The first thing that stops Save / Modify, in the order of the boxes; nothing when the voucher can be saved.
 * `bookKind` says what the picked book is: 'cash', 'bank' or 'other'.
 */
export function expenseVoucherProblem(header, lines, { today, bookKind }) {
  if (!header.date) return 'Enter Date';
  if (header.date > today) return 'Date cannot be after today';
  if (!header.branchCode || !header.division) return 'Select Branch';
  if (!header.mode) return 'Select Cash / Bank / Journal';
  const isJournal = header.mode === JOURNAL;
  if (!header.bookLedgerId) return isJournal ? 'Select Account (Cr.)' : 'Select Book';
  if (header.mode === CASH && bookKind !== 'cash') return 'Select a Cash book - this Book is not under Cash-in-Hand';
  if (header.mode === BANK && bookKind !== 'bank') return 'Select a Bank book - this Book is not under Bank Accounts';
  if (isJournal && bookKind !== 'other')
    return 'A Journal is not paid out of a cash or bank book - select Cash or Bank';
  if (header.chqNo.length > 30) return 'Chq/DD No can be at most 30 characters';
  if (!lines.length) return 'Nothing to save';
  for (const [index, line] of lines.entries()) {
    const problem = expenseLineProblem(line);
    if (problem) return 'Line ' + (index + 1) + ': ' + problem;
    if (line.ledgerId === header.bookLedgerId)
      return 'Line ' + (index + 1) + ': the charge is booked to the Book itself';
    const receiptProblem = receiptsProblem(line, today);
    if (receiptProblem) return 'Line ' + (index + 1) + ': ' + receiptProblem;
  }
  const totals = expenseTotalsOf(header, lines);
  if (header.tdsAmount < 0) return 'TDS Amount cannot be less than zero';
  if (header.tdsAmount > 0 && !header.tdsLedgerId) return 'Select TDS Account';
  if (header.tdsAmount > 0 && totals.total - header.tdsAmount < PAISA)
    return 'TDS Amount should be less than the Total';
  if (header.payTo.length > 50) return 'Pay To can be at most 50 characters';
  if (!header.narration) return 'Enter Narration';
  if (header.narration.length > 500) return 'Narration can be at most 500 characters';
  if (header.verifiedBy.length > 30) return 'Verified By can be at most 30 characters';
  if (header.verifiedDate && header.verifiedDate > today) return 'On Date cannot be after today';
  return null;
}

/**
 * The Dr / Cr lines of the voucher:
 *   expense head of every charge Dr | TDS Cr | the book Cr (Total - TDS)
 */
export function expensePostingOf(header, lines) {
  const totals = expenseTotalsOf(header, lines);
  const details = lines.map((line) => ({
    ledgerId: line.ledgerId,
    dc: 'Dr',
    amount: line.amount,
    remarks: [line.chargeName, 'Docket ' + line.docketNo, line.receiptNo && 'Rcpt ' + line.receiptNo, line.remarks]
      .filter(Boolean)
      .join(' '),
    costCentreId: line.costCentreId || header.costCentreId,
  }));
  if (totals.tds > 0) details.push({ ledgerId: header.tdsLedgerId, dc: 'Cr', amount: totals.tds, remarks: 'TDS' });
  const paidWords = [
    header.payTo && 'Paid to ' + header.payTo,
    header.chqNo && (header.chqKind || 'Chq') + ' ' + header.chqNo,
  ];
  details.push({
    ledgerId: header.bookLedgerId,
    dc: 'Cr',
    amount: totals.paid,
    remarks: paidWords.filter(Boolean).join(' - ') || 'Expense List',
    costCentreId: header.costCentreId,
  });
  return { details, jobNo: lines[0].docketNo, refNo: header.chqNo || null, totals };
}
