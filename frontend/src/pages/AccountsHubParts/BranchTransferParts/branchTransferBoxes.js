// Inter Branch Transfer, Raise and Accept: the boxes of the pages in the order of the iCAFFE pages - a bank or cash
// transfer has one account and its amount, a journal transfer a grid of lines -, the columns of their grids and what
// stops a save before it is sent. The server checks again and
// posts the vouchers (hub/inter-branch/branchTransferRules.js).

export const KINDS = {
  bank: { title: 'Bank', groups: 'Bank Accounts,Bank OD A/c', hasDocument: true },
  cash: { title: 'Cash', groups: 'Cash-in-Hand', hasDocument: false },
  journal: { title: 'Journal', groups: '', hasDocument: false, hasLines: true },
};
/** A journal transfer takes any account but a bank, the cash, or a branch's own control account. */
export const NOT_FOR_JOURNAL = ['Bank Accounts', 'Bank OD A/c', 'Cash-in-Hand'];
export const journalAccounts = (ledgers) => ledgers.filter((ledger) => !NOT_FOR_JOURNAL.includes(ledger.groupName) && !/^BRANCH A\/C - /i.test(ledger.name));
export const NO_LINES = 'Enter Data in Grid';
export const DOC_TYPES = ['DD', 'CQ'];
const DOCUMENT_KEYS = ['docType', 'docNo', 'docDate'];
// the boxes a journal transfer has a grid of lines for
const ONE_ACCOUNT_KEYS = ['fromLedgerId', 'toLedgerId', 'amount', 'docketNo', 'bankName', ...DOCUMENT_KEYS];
const forKind = (boxes, kind) => boxes.filter((box) => (KINDS[kind].hasDocument || !DOCUMENT_KEYS.includes(box.key)) && !(KINDS[kind].hasLines && ONE_ACCOUNT_KEYS.includes(box.key)));
/** The boxes of a journal page above its grid of lines, and those below it (Narration, Verified By, On Date). */
const FOOT_KEYS = ['narration', 'verifiedBy', 'verifiedOn'];
export const headBoxes = (boxes) => boxes.filter((box) => !FOOT_KEYS.includes(box.key));
export const footBoxes = (boxes) => boxes.filter((box) => FOOT_KEYS.includes(box.key)).map((box) => (box.key === 'narration' ? { ...box, max: 300 } : box));

// ---- the lines of a journal transfer: Account Name, Amount, Dr / Cr, Docket No., put in the grid with Add
export const LINE_BOXES = [
  { key: 'ledgerId', label: 'Account Name', type: 'ledger', required: true }, { key: 'amount', label: 'Amount', type: 'number', dec: [14, 2], required: true },
  { key: 'dc', label: 'Dr / Cr', type: 'select', options: ['Dr', 'Cr'], required: true }, { key: 'docketNo', label: 'Docket No.', type: 'text', max: 30 },
];
export const blankLine = () => ({ ledgerId: '', amount: '', dc: 'Dr', docketNo: '' });
const amountOf = (value) => Number(String(value ?? '').replace(/,/g, '')) || 0;
/** What stops Add of a line; on Raise the branch it goes to is asked for first, as on iCAFFE. */
export function lineProblem(line, needsTarget, toBranch) {
  if (!line.ledgerId) return 'Please select an Account Name.';
  if (needsTarget && !toBranch) return 'Please select an Division.';
  return amountOf(line.amount) > 0 ? '' : 'Please enter Amount.';
}
export const lineTotals = (lines) => ({
  debit: lines.filter((line) => line.dc === 'Dr').reduce((sum, line) => sum + amountOf(line.amount), 0),
  credit: lines.filter((line) => line.dc === 'Cr').reduce((sum, line) => sum + amountOf(line.amount), 0),
});
/** Lines of a transfer as it came from the server, back as lines of the grid. */
export const linesOfView = (lines) => (lines || []).map((line) => ({ ledgerId: line.ledgerId, accountName: line.accountName, amount: String(line.amount), dc: line.dc, docketNo: line.docketNo || '' }));

// ---- Raise
const RAISE = [
  { key: 'voucherNumber', label: 'Voucher No', type: 'shown' }, { key: 'date', label: 'Date', type: 'date', required: true },
  { key: 'branch', label: 'Current Branch/Division', type: 'branch', required: true }, { key: 'toBranch', label: 'Transfer To', type: 'target', required: true },
  { key: 'fromLedgerId', label: 'Account Name', type: 'book', required: true }, { key: 'amount', label: 'Amount', type: 'number', dec: [14, 2], required: true },
  { key: 'docType', label: 'DD / CQ', type: 'select', options: DOC_TYPES, required: true }, { key: 'docNo', label: 'Document No', type: 'text', max: 15, digits: true },
  { key: 'docDate', label: 'Document Dt', type: 'date' }, { key: 'docketNo', label: 'Docket No.', type: 'text', max: 30 },
  { key: 'narration', label: 'Narration', type: 'text', max: 300, required: true, span: 2 }, { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 15 },
  { key: 'verifiedOn', label: 'On Date', type: 'date' },
];
export const raiseBoxes = (kind) => forKind(RAISE, kind);
export const blankRaise = (today) => ({ date: today, branch: '', toBranch: '', fromLedgerId: '', amount: '', docType: DOC_TYPES[0], docNo: '', docDate: today, docketNo: '', narration: '', verifiedBy: '', verifiedOn: today, lines: [] });
/** A raised transfer put back into the boxes of Raise (Edit, or Copy without its number). */
export const raiseFormOf = (raise) => ({
  date: raise.date, branch: raise.division ? raise.branchCode + '|' + raise.division : '', toBranch: raise.toBranch, fromLedgerId: raise.fromLedgerId, amount: String(raise.amount),
  docType: raise.docType || DOC_TYPES[0], docNo: raise.docNo, docDate: raise.docDate, docketNo: raise.docketNo, narration: raise.narration, verifiedBy: raise.verifiedBy, verifiedOn: raise.verifiedOn,
  lines: linesOfView(raise.lines),
});

const branchOf = (value) => String(value || '').split('|')[0];
const isBlank = (value) => String(value ?? '').trim() === '';

/** What stops a Raise before it is sent - iCAFFE's checks in its order, in its words. */
export function raiseProblem(form, kind) {
  if (KINDS[kind].hasLines) {
    // Raise - Journal: the grid first
    if (!form.lines.length) return NO_LINES;
    if (!form.date) return 'Please enter valid Voucher Date';
    if (!form.branch) return 'Please select the Current Branch / Division';
    if (!form.toBranch) return 'Please select an Division.';
    if (form.toBranch === branchOf(form.branch)) return 'Cannot allow transfer to current Division itself.';
    return isBlank(form.narration) ? 'Please enter Narration.' : '';
  }
  if (!form.date) return 'Please enter valid Voucher Date';
  if (!form.branch) return 'Please select the Current Branch / Division';
  if (!form.toBranch) return 'Please select an Transfer To Branch / Division';
  if (form.toBranch === branchOf(form.branch)) return 'Cannot allow transfer to current Division itself.';
  if (!form.fromLedgerId) return 'Please select an Account Name.';
  if (!(Number(String(form.amount).replace(/,/g, '')) > 0)) return 'Please enter Amount.';
  return isBlank(form.narration) ? 'Please enter Narration.' : '';
}

// ---- Accept: what came from the raising branch is shown locked; the receiving branch fills the rest
const ACCEPT = [
  { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'branch', label: 'Current Branch / Division', type: 'branch', required: true },
  { key: 'source', label: 'Source Branch / Division', journalLabel: 'Raised From', type: 'shown' }, { key: 'toLedgerId', label: 'Account Name', type: 'book', required: true },
  { key: 'amount', label: 'Amount', type: 'shown' }, { key: 'docketNo', label: 'Docket No.', type: 'text', max: 30 },
  { key: 'narration', label: 'Narration', type: 'text', max: 100, required: true, span: 2 }, { key: 'docNo', label: 'Document No', type: 'shown' },
  { key: 'docType', label: 'DD / CQ', type: 'shown' }, { key: 'docDate', label: 'Document Dt', type: 'shown' },
  { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 15 }, { key: 'verifiedOn', label: 'On Date', type: 'date' }, { key: 'bankName', label: 'Bank Name', type: 'shown' },
];
export const acceptBoxes = (kind) => forKind(ACCEPT, kind).filter((box) => KINDS[kind].hasDocument || box.key !== 'bankName').map((box) => (KINDS[kind].hasLines && box.journalLabel ? { ...box, label: box.journalLabel } : box));
export const blankAccept = (today) => ({ date: today, branch: '', toLedgerId: '', docketNo: '', narration: '', verifiedBy: '', verifiedOn: today, lines: [] });
/** The boxes of Accept for a transfer picked from the pending grid: its narration and docket come along. */
export const acceptFormOfPending = (view, today) => ({
  ...blankAccept(today), docketNo: view.raise.docketNo, narration: String(view.raise.narration || '').slice(0, KINDS[view.kind].hasLines ? 300 : 100),
  // a journal transfer comes with the lines the raising branch offers for this side
  lines: linesOfView(view.otherLines),
});
/** An accepted transfer put back into the boxes of Accept (Edit). */
export const acceptFormOf = (view) => ({
  date: view.accept.date, branch: view.accept.division ? view.accept.branchCode + '|' + view.accept.division : '', toLedgerId: view.accept.toLedgerId, docketNo: view.accept.docketNo,
  narration: view.accept.narration, verifiedBy: view.accept.verifiedBy, verifiedOn: view.accept.verifiedOn, lines: linesOfView(view.otherLines),
});

/** What stops an Accept before it is sent. `view` is the transfer picked (pending) or opened (accepted). */
export function acceptProblem(form, view) {
  if (!form.date) return 'Please enter valid Voucher Date';
  if (!view) return 'Please select an Transfer To Branch / Division';
  if (!form.branch) return 'Please select the Current Branch / Division';
  if (KINDS[view.kind].hasLines && !form.lines.length) return NO_LINES;
  if (!KINDS[view.kind].hasLines && !form.toLedgerId) return 'Please select an Account Name.';
  return isBlank(form.narration) ? 'Please enter Narration.' : '';
}

// ---- the grids: the same columns on both pages, of the page's own voucher
export const VOUCHER_COLUMNS = [
  { key: 'date', label: 'Voucher Date', type: 'date' }, { key: 'voucherNumber', label: 'Voucher Number' }, { key: 'accountName', label: 'Account Name' },
  { key: 'debit', label: 'Debit', type: 'money' }, { key: 'credit', label: 'Credit', type: 'money' }, { key: 'docketNo', label: 'Docket No' }, { key: 'refNo', label: 'Ref. No.' },
  { key: 'docNo', label: 'CQ/DD No.' }, { key: 'enteredBy', label: 'Entered By' }, { key: 'enteredOn', label: 'Entered On', type: 'date' },
  { key: 'modifiedBy', label: 'Modified By' }, { key: 'modifiedOn', label: 'Modified On', type: 'date' },
];
/** A transfer as a row of a grid: `side` says whose voucher the row shows (raise / accept). */
export const gridRowOf = (view, side) => ({ ...view[side], id: view.id, refNo: view.ibNo, docNo: view.raise.docNo, status: view.status, view });

const DAY_MS = 86400000;
const localDay = (date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
/** The Search starts a week back, as on iCAFFE. */
export const weekAgo = () => localDay(new Date(Date.now() - 7 * DAY_MS));
