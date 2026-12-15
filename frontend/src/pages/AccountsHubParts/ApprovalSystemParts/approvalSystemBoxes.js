// Approval System (Vouchers): the boxes of the search in the order of the iCAFFE page, the columns of the list, and
// what stops Search and the approving / rejecting before they are sent. Which vouchers a sub type lists is decided on
// the server (hub/approvals/approvalSystemRules.js).

export const SCOPES = ['Company', 'Branch', 'Division'];
export const VOUCHER_TYPES = ['Bank', 'Cash', 'Journal'];
export const SUB_TYPES = {
  Bank: ['Bank Receipt', 'Bank Payment', 'Bank To Cash', 'Bank To Bank'],
  Cash: ['Cash Payment', 'Cash Receipt', 'Cash To Bank'],
  Journal: ['Trade Invoice', 'Non Trade Invoice', 'Journal Voucher', 'Trade Invoice (RC)', 'Non Trade Invoice (RC)', 'Trade Invoice Credit Note', 'Non Trade Invoice CreditNote'],
};
// the screen a voucher of each sub type is opened on for Edit
const DESKS = {
  'Bank Receipt': 'receipt', 'Cash Receipt': 'receipt', 'Bank Payment': 'payment', 'Cash Payment': 'payment', 'Bank To Cash': 'journal', 'Bank To Bank': 'journal', 'Cash To Bank': 'journal',
  'Journal Voucher': 'journal', 'Trade Invoice': 'trade', 'Non Trade Invoice': 'nontrade', 'Trade Invoice (RC)': 'tradercm', 'Non Trade Invoice (RC)': 'nontradercm',
  'Trade Invoice Credit Note': 'trade', 'Non Trade Invoice CreditNote': 'nontrade',
};
export const editLinkOf = (subType, voucherId) => '/accounts-hub?item=' + (DESKS[subType] || 'journal') + '&voucher=' + voucherId;
/** Docket No is asked only for the vendor bills (not their credit notes), as on iCAFFE. */
export const usesDocket = (subType) => /Invoice/.test(subType || '') && !/credit\s*note/i.test(subType || '');

export const SEARCH_BOXES = [
  { key: 'scope', label: 'Scope', type: 'select', options: SCOPES }, { key: 'unit', label: 'Select Company Branch Division', type: 'unit' },
  { key: 'voucherType', label: 'Voucher Type', type: 'select', options: VOUCHER_TYPES, required: true }, { key: 'subType', label: 'Voucher Sub Type', type: 'select', options: [], required: true },
  { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
  { key: 'voucherNo', label: 'Voucher No', type: 'text', max: 50 }, { key: 'docketNo', label: 'Docket No', type: 'text', max: 50 },
  { key: 'year', label: 'Financial Year', type: 'shown' },
];
export const REMARKS_BOX = { key: 'remarks', label: 'Rejection Remarks (All)', type: 'text', max: 250, span: 4 };
/** The list after its action columns (Approve, Approve All, Reject, Reject All, Print) and before Edit comes Verified By. */
export const GRID_COLUMNS = [
  { key: 'status', label: 'Approve Status' }, { key: 'voucherNo', label: 'Voucher No.' }, { key: 'voucherDate', label: 'Voucher Date', type: 'date' }, { key: 'accountName', label: 'Account Name' },
  { key: 'debit', label: 'Debit', type: 'money' }, { key: 'credit', label: 'Credit', type: 'money' }, { key: 'docketNo', label: 'Docket No.' }, { key: 'invoiceNo', label: 'Invoice No.' },
  { key: 'accountNo', label: 'A/C No.' }, { key: 'ifsc', label: 'IFSC Code.' }, { key: 'enteredBy', label: 'Entered By' }, { key: 'enteredOn', label: 'Entered On', type: 'date' },
  { key: 'modifiedBy', label: 'Modified By' }, { key: 'modifiedOn', label: 'Modified On', type: 'date' },
];

export const blankSearch = (from, to) => ({ scope: '', unit: '', voucherType: '', subType: '', from: from || '', to: to || '', voucherNo: '', docketNo: '' });
/** Voucher No opens once a sub type is picked, Docket No only for the vendor bills. */
export const isLocked = (key, filters) => (key === 'voucherNo' && !filters.subType) || (key === 'docketNo' && !usesDocket(filters.subType));

export function searchProblem(filters) {
  if (!filters.voucherType) return 'Please select Voucher Type.';
  if (!filters.subType) return 'Please select Voucher Sub Type.';
  return (filters.scope === 'Branch' || filters.scope === 'Division') && !filters.unit ? 'Please Select relevant Branch/Division.' : '';
}
export function queryOf(filters) {
  const [branchCode = '', division = ''] = String(filters.unit || '').split('|');
  const query = { voucherType: filters.voucherType, subType: filters.subType };
  for (const key of ['from', 'to', 'voucherNo', 'docketNo']) if (filters[key]) query[key] = filters[key];
  if (filters.scope) Object.assign(query, { scope: filters.scope, branchCode, division });
  return query;
}

const plural = (count) => count + (count === 1 ? ' voucher' : ' vouchers');
/** What is said after approving or rejecting: `failed` = [{ voucherNo, error }]. Starts with "Updated" when anything went through. */
export function decisionNote(word, done, failed) {
  const first = failed[0] ? failed[0].voucherNo + ': ' + failed[0].error : '';
  if (!done) return first;
  return 'Updated - ' + plural(done) + ' ' + word + (failed.length ? '; ' + failed.length + ' not - ' + first : '');
}
