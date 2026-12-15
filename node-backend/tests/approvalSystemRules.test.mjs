// The rules of the Approval System (Vouchers). Run: node tests/approvalSystemRules.test.mjs
import assert from 'node:assert/strict';
import {
  SUB_TYPES,
  approvalQueryProblem,
  approvalRowOf,
  baseTypesOf,
  canApprove,
  canReject,
  cleanApprovalQuery,
  isNumberSearch,
  isOfSubType,
  isPurchaseSubType,
  usesDocket,
} from '../src/modules/account/hub/approvals/approvalSystemRules.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};
const money = { drBank: 0, crBank: 0, drCash: 0, crCash: 0 };
const subTypeOf = (voucher) =>
  Object.values(SUB_TYPES)
    .flat()
    .filter((subType) => isOfSubType({ ...money, ...voucher }, subType));

check(
  'the sub types of Bank, Cash and Journal',
  [SUB_TYPES.Bank.length, SUB_TYPES.Cash.length, SUB_TYPES.Journal.length],
  [4, 3, 7],
);
check('a receipt into a bank', subTypeOf({ baseType: 'Receipt', drBank: 1 }), ['Bank Receipt']);
check('a receipt into the cash', subTypeOf({ baseType: 'Receipt', drCash: 1 }), ['Cash Receipt']);
check('a payment from a bank', subTypeOf({ baseType: 'Payment', crBank: 1 }), ['Bank Payment']);
check('a payment from the cash', subTypeOf({ baseType: 'Payment', crCash: 1 }), ['Cash Payment']);
check('cash drawn from a bank', subTypeOf({ baseType: 'Contra', crBank: 1, drCash: 1 }), ['Bank To Cash']);
check('a transfer between two banks', subTypeOf({ baseType: 'Contra', crBank: 1, drBank: 1 }), ['Bank To Bank']);
check('cash deposited into a bank', subTypeOf({ baseType: 'Contra', crCash: 1, drBank: 1 }), ['Cash To Bank']);
check('a journal', subTypeOf({ baseType: 'Journal' }), ['Journal Voucher']);
check('a receipt that touches neither bank nor cash is in no sub type', subTypeOf({ baseType: 'Receipt' }), []);
check(
  'a vendor bill by the screen it was entered on',
  ['trade', 'nontrade', 'tradercm', 'nontradercm'].map(
    (desk) => subTypeOf({ baseType: 'Purchase', desk, kind: 'bill' })[0],
  ),
  ['Trade Invoice', 'Non Trade Invoice', 'Trade Invoice (RC)', 'Non Trade Invoice (RC)'],
);
check(
  'a credit note of a vendor',
  [
    subTypeOf({ baseType: 'Debit Note', desk: 'tradercm', kind: 'cn' }),
    subTypeOf({ baseType: 'Debit Note', desk: 'nontrade', kind: 'cn' }),
  ],
  [['Trade Invoice Credit Note'], ['Non Trade Invoice CreditNote']],
);
check(
  'a vendor bill without purchase details: of a job = trade, else non trade',
  [
    subTypeOf({ baseType: 'Purchase', jobNo: 'DEL/AE/1' }),
    subTypeOf({ baseType: 'Purchase', jobNo: ' ' }),
    subTypeOf({ baseType: 'Debit Note' }),
  ],
  [['Trade Invoice'], ['Non Trade Invoice'], ['Non Trade Invoice CreditNote']],
);
check('a sales invoice is in no sub type', subTypeOf({ baseType: 'Sales', drBank: 1 }), []);
check(
  'the base types a sub type is looked for in',
  [baseTypesOf('Bank To Cash'), baseTypesOf('Trade Invoice'), baseTypesOf('x')],
  [['Contra'], ['Purchase', 'Debit Note'], []],
);
check(
  'Docket No is asked for the vendor bills only',
  ['Trade Invoice', 'Non Trade Invoice (RC)', 'Trade Invoice Credit Note', 'Journal Voucher', 'Bank Payment'].map(
    usesDocket,
  ),
  [true, true, false, false, false],
);
check(
  'the purchase sub types',
  [isPurchaseSubType('Trade Invoice Credit Note'), isPurchaseSubType('Journal Voucher')],
  [true, false],
);

// ---- Search
check(
  'the Search boxes are cleaned',
  cleanApprovalQuery({
    scope: 'Division',
    branchCode: 'del',
    division: 'ae',
    voucherType: 'Journal',
    subType: 'Trade Invoice',
    from: '2026-04-01',
    to: '2026-12-14T10:00',
    voucherNo: ' pv/1 ',
    docketNo: 'del/ae/1',
  }),
  {
    scope: 'Division',
    branchCode: 'DEL',
    division: 'AE',
    voucherType: 'Journal',
    subType: 'Trade Invoice',
    from: '2026-04-01',
    to: '2026-12-14',
    voucherNo: 'PV/1',
    docketNo: 'DEL/AE/1',
  },
);
check(
  'a sub type of another Voucher Type is dropped',
  cleanApprovalQuery({ voucherType: 'Cash', subType: 'Bank Receipt' }).subType,
  '',
);
check(
  'Docket No is kept only where it is asked',
  cleanApprovalQuery({ voucherType: 'Bank', subType: 'Bank Payment', docketNo: 'X' }).docketNo,
  '',
);
check('Search asks for the Voucher Type', approvalQueryProblem(cleanApprovalQuery({})), 'Please select Voucher Type.');
check(
  'Search asks for the Voucher Sub Type',
  approvalQueryProblem(cleanApprovalQuery({ voucherType: 'Bank' })),
  'Please select Voucher Sub Type.',
);
const good = { voucherType: 'Bank', subType: 'Bank Payment' };
check(
  'scope Branch needs its branch',
  approvalQueryProblem(cleanApprovalQuery({ ...good, scope: 'Branch' })),
  'Please Select relevant Branch/Division.',
);
check(
  'From after To is refused',
  approvalQueryProblem(cleanApprovalQuery({ ...good, from: '2026-12-02', to: '2026-12-01' })),
  'From Date cannot be after To Date',
);
check('a good Search passes, also without dates', approvalQueryProblem(cleanApprovalQuery(good)), '');
check(
  'a Voucher No or Docket No makes it a number search',
  [isNumberSearch(cleanApprovalQuery({ ...good, voucherNo: '7' })), isNumberSearch(cleanApprovalQuery(good))],
  [true, false],
);

// ---- what may be decided
check(
  'only a voucher still waiting can be approved',
  ['Pending', 'Returned', null, 'Approved', 'Rejected'].map((status) => canApprove({ status })),
  [true, true, true, false, false],
);
check(
  'only a pending voucher can be rejected',
  ['Pending', undefined, 'Approved', 'Rejected'].map((status) => canReject({ status })),
  [true, true, false, false],
);

// ---- a line of the list
const voucher = {
  id: 7,
  voucherNumber: 'BP/7',
  date: '2026-12-01T00:00:00',
  status: null,
  jobNo: 'DEL/AE/1',
  refNo: 'REF9',
  createdByName: 'ANITA',
  createdAt: '2026-12-01T05:00:00Z',
  updatedAt: '2026-12-02T05:00:00Z',
  baseType: 'Payment',
  rejectionReason: null,
};
check(
  'a line: the account the voucher is about, its amount on its side, its bank details',
  approvalRowOf(
    voucher,
    { name: 'XYZ AIRLINES', dc: 'Dr', amount: 1180.004, bankAccount: '0012', bankIfsc: 'HDFC0000001' },
    undefined,
  ),
  {
    id: 7,
    status: 'Pending',
    canApprove: true,
    canReject: true,
    verifiedBy: '',
    voucherNo: 'BP/7',
    voucherDate: '2026-12-01',
    accountName: 'XYZ AIRLINES',
    debit: 1180,
    credit: 0,
    docketNo: 'DEL/AE/1',
    invoiceNo: 'REF9',
    accountNo: '0012',
    ifsc: 'HDFC0000001',
    enteredBy: 'ANITA',
    enteredOn: '2026-12-01',
    modifiedBy: '',
    modifiedOn: '',
    baseType: 'Payment',
    remarks: '',
  },
);
const decided = approvalRowOf(
  { ...voucher, status: 'Rejected', billNo: 'BILL/5', rejectionReason: 'Wrong party' },
  { name: 'A', dc: 'Cr', amount: 5 },
  { verifiedBy: 'RK', enteredBy: 'MOHAN', modifiedBy: 'SUNIL' },
);
check(
  'a rejected bill: its bill number, who verified and changed it, and why it was rejected',
  [
    decided.status,
    decided.canApprove,
    decided.canReject,
    decided.credit,
    decided.invoiceNo,
    decided.verifiedBy,
    decided.enteredBy,
    decided.modifiedBy,
    decided.modifiedOn,
    decided.remarks,
  ],
  ['Rejected', false, false, 5, 'BILL/5', 'RK', 'MOHAN', 'SUNIL', '2026-12-02', 'Wrong party'],
);
check('a voucher with no line outside bank and cash', approvalRowOf(voucher, undefined, undefined).accountName, '');

console.log('Approval System rules: ' + passed + ' checks pass');
