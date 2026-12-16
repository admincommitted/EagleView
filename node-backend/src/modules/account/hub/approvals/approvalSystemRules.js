// Approval System as on iCAFFE (the Vouchers part): which vouchers a Search lists, and what may be approved or
// rejected. A Voucher Sub Type is told from the voucher itself: its base type, and where its money went (a bank or the
// cash) or, for a vendor bill, the purchase screen it was entered on.

export const SCOPES = ['Company', 'Branch', 'Division'];
export const VOUCHER_TYPES = ['Bank', 'Cash', 'Journal'];
export const SUB_TYPES = {
  Bank: ['Bank Receipt', 'Bank Payment', 'Bank To Cash', 'Bank To Bank'],
  Cash: ['Cash Payment', 'Cash Receipt', 'Cash To Bank'],
  Journal: [
    'Trade Invoice',
    'Non Trade Invoice',
    'Journal Voucher',
    'Trade Invoice (RC)',
    'Non Trade Invoice (RC)',
    'Trade Invoice Credit Note',
    'Non Trade Invoice CreditNote',
  ],
};
export const MAX_REMARKS = 250;
export const MAX_ROWS = 1000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const BILL = 'bill';
const CREDIT_NOTE = 'cn';
// a vendor bill with no purchase details of its own: a bill of a job is a trade bill
const deskOf = (voucher) => voucher.desk || (String(voucher.jobNo || '').trim() ? 'trade' : 'nontrade');
const kindOf = (voucher) => voucher.kind || (voucher.baseType === 'Debit Note' ? CREDIT_NOTE : BILL);
const purchase = (desks, kind) => ({
  bases: ['Purchase', 'Debit Note'],
  isPurchase: true,
  test: (voucher) => desks.includes(deskOf(voucher)) && kindOf(voucher) === kind,
});

// `drBank`, `crBank`, `drCash`, `crCash`: how many lines of the voucher debit / credit a bank or a cash account
const SUB_TYPE_TESTS = {
  'Bank Receipt': { bases: ['Receipt'], test: (voucher) => voucher.drBank > 0 },
  'Cash Receipt': { bases: ['Receipt'], test: (voucher) => !voucher.drBank && voucher.drCash > 0 },
  'Bank Payment': { bases: ['Payment'], test: (voucher) => voucher.crBank > 0 },
  'Cash Payment': { bases: ['Payment'], test: (voucher) => !voucher.crBank && voucher.crCash > 0 },
  'Bank To Cash': { bases: ['Contra'], test: (voucher) => voucher.crBank > 0 && voucher.drCash > 0 },
  'Bank To Bank': { bases: ['Contra'], test: (voucher) => voucher.crBank > 0 && voucher.drBank > 0 && !voucher.drCash },
  'Cash To Bank': { bases: ['Contra'], test: (voucher) => voucher.crCash > 0 && voucher.drBank > 0 && !voucher.crBank },
  'Journal Voucher': { bases: ['Journal'], test: () => true },
  'Trade Invoice': purchase(['trade'], BILL),
  'Non Trade Invoice': purchase(['nontrade'], BILL),
  'Trade Invoice (RC)': purchase(['tradercm'], BILL),
  'Non Trade Invoice (RC)': purchase(['nontradercm'], BILL),
  'Trade Invoice Credit Note': purchase(['trade', 'tradercm'], CREDIT_NOTE),
  'Non Trade Invoice CreditNote': purchase(['nontrade', 'nontradercm'], CREDIT_NOTE),
};

export const baseTypesOf = (subType) => (SUB_TYPE_TESTS[subType] ? SUB_TYPE_TESTS[subType].bases : []);
export const isPurchaseSubType = (subType) => Boolean(SUB_TYPE_TESTS[subType] && SUB_TYPE_TESTS[subType].isPurchase);
/** Docket No is asked only for the vendor bills (not their credit notes), as on iCAFFE. */
export const usesDocket = (subType) => isPurchaseSubType(subType) && !/credit\s*note/i.test(subType);
export const isOfSubType = (voucher, subType) =>
  Boolean(SUB_TYPE_TESTS[subType]) &&
  SUB_TYPE_TESTS[subType].bases.includes(voucher.baseType) &&
  SUB_TYPE_TESTS[subType].test(voucher);

const text = (value, max) =>
  String(value ?? '')
    .trim()
    .slice(0, max);
const dateOf = (value) => {
  const day = String(value ?? '').slice(0, 10);
  return ISO_DATE.test(day) ? day : '';
};

export function cleanApprovalQuery(query = {}) {
  const scope = SCOPES.includes(query.scope) ? query.scope : '';
  const hasBranch = scope === 'Branch' || scope === 'Division';
  const voucherType = VOUCHER_TYPES.includes(query.voucherType) ? query.voucherType : '';
  const subType = voucherType && SUB_TYPES[voucherType].includes(query.subType) ? query.subType : '';
  return {
    scope,
    branchCode: hasBranch ? text(query.branchCode, 20).toUpperCase() : '',
    division: scope === 'Division' ? text(query.division, 10).toUpperCase() : '',
    voucherType,
    subType,
    from: dateOf(query.from),
    to: dateOf(query.to),
    voucherNo: text(query.voucherNo, 50).toUpperCase(),
    docketNo: usesDocket(subType) ? text(query.docketNo, 50).toUpperCase() : '',
  };
}

export function approvalQueryProblem(query) {
  if (!query.voucherType) return 'Please select Voucher Type.';
  if (!query.subType) return 'Please select Voucher Sub Type.';
  if (query.from && query.to && query.from > query.to) return 'From Date cannot be after To Date';
  const needsDivision = query.scope === 'Division' && !query.division;
  if ((query.scope === 'Branch' || query.scope === 'Division') && (!query.branchCode || needsDivision))
    return 'Please Select relevant Branch/Division.';
  return '';
}

/** With a Voucher No or a Docket No the dates and the scope are not looked at, as on iCAFFE. */
export const isNumberSearch = (query) => Boolean(query.voucherNo || query.docketNo);

export const statusOf = (voucher) => voucher.status || 'Pending';
const isWaiting = (voucher) => ['Pending', 'Returned'].includes(statusOf(voucher));
/** Only a voucher still waiting can be approved; one already approved or rejected cannot. */
export const canApprove = isWaiting;
/** "Pending Voucher can only Reject." */
export const canReject = isWaiting;

const day = (value) => String(value || '').slice(0, 10);

/**
 * One line of the list. Account Name is the account the voucher is about (`mainLine`: its debtor or creditor, else its
 * largest line that is not a bank or the cash) with that line's amount under Debit or Credit, and the bank details of
 * that account from its master.
 */
export function approvalRowOf(voucher, mainLine, entry) {
  const amount = mainLine ? Math.round((Number(mainLine.amount) || 0) * 100) / 100 : 0;
  return {
    id: voucher.id,
    status: statusOf(voucher),
    canApprove: canApprove(voucher),
    canReject: canReject(voucher),
    verifiedBy: (entry && entry.verifiedBy) || '',
    voucherNo: voucher.voucherNumber || '',
    voucherDate: day(voucher.date),
    accountName: mainLine ? mainLine.name : '',
    debit: mainLine && mainLine.dc === 'Dr' ? amount : 0,
    credit: mainLine && mainLine.dc === 'Cr' ? amount : 0,
    docketNo: voucher.jobNo || '',
    invoiceNo: voucher.billNo || voucher.refNo || '',
    accountNo: (mainLine && mainLine.bankAccount) || '',
    ifsc: (mainLine && mainLine.bankIfsc) || '',
    enteredBy: (entry && entry.enteredBy) || voucher.createdByName || '',
    enteredOn: day(voucher.createdAt),
    modifiedBy: (entry && entry.modifiedBy) || '',
    modifiedOn: entry && entry.modifiedBy ? day(voucher.updatedAt) : '',
    baseType: voucher.baseType,
    remarks: voucher.rejectionReason || '',
  };
}
