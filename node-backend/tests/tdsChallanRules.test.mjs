// The rules of TDS Payable Updation. Run: node tests/tdsChallanRules.test.mjs
import assert from 'node:assert/strict';
import {
  challanAmountProblem,
  challanBoxProblem,
  challanTotals,
  cleanChallan,
  cleanDeductionQuery,
  cleanSubmittedQuery,
  cleanVoucherQuery,
  deductionKey,
  deductionQueryProblem,
  deductionRowOf,
  keepsDeduction,
  paymentVoucherOf,
  submittedQueryProblem,
  voucherQueryProblem,
} from '../src/modules/account/hub/tds-payable/tdsChallanRules.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};

// ---- Query
check(
  'the Query boxes are cleaned',
  cleanVoucherQuery({ from: '2026-12-01T00:00', to: 'x', bankLedgerId: '101', voucherNo: ' PV/7 ' }),
  {
    from: '2026-12-01',
    to: '',
    bankLedgerId: 101,
    voucherNo: 'PV/7',
  },
);
check(
  'Query asks for From date',
  voucherQueryProblem(cleanVoucherQuery({ to: '2026-12-01' })),
  'Please select From date.',
);
check(
  'Query asks for To date',
  voucherQueryProblem(cleanVoucherQuery({ from: '2026-12-01' })),
  'Please select To date.',
);
check(
  'From after To is refused',
  voucherQueryProblem(cleanVoucherQuery({ from: '2026-12-02', to: '2026-12-01' })),
  'From Date cannot be after To Date',
);
check('a good Query passes', voucherQueryProblem(cleanVoucherQuery({ from: '2026-12-01', to: '2026-12-01' })), '');

// ---- the payment voucher
const tds = new Set([106, 116]);
const banks = new Set([3, 30]);
const line = (ledgerId, dc, amount, name, groupId) => ({
  voucherId: 9,
  voucherNumber: 'PV/9',
  date: '2026-12-07T00:00:00',
  ledgerId,
  dc,
  amount,
  name,
  groupId,
});
check(
  'a TDS payment voucher: what it debited to the TDS accounts, and the bank that paid',
  paymentVoucherOf(
    [
      line(106, 'Dr', 900, 'TDS 194C', 32),
      line(116, 'Dr', 100.4, 'TDS 194J', 32),
      line(107, 'Dr', 50, 'INTEREST', 5),
      line(101, 'Cr', 1050.4, 'HDFC BANK', 3),
    ],
    tds,
    banks,
  ),
  {
    voucherId: 9,
    voucherNo: 'PV/9',
    voucherDate: '2026-12-07',
    bankLedgerId: 101,
    bankName: 'HDFC BANK',
    tdsAmount: 1000.4,
    tdsSection: 'TDS 194C, TDS 194J',
  },
);
check(
  'a voucher that only deducts TDS is not a payment of it',
  paymentVoucherOf(
    [line(104, 'Dr', 1000, 'VENDOR', 31), line(101, 'Cr', 900, 'HDFC BANK', 3), line(106, 'Cr', 100, 'TDS 194C', 32)],
    tds,
    banks,
  ),
  null,
);
check(
  'a journal that debits TDS without a bank or cash account is not one',
  paymentVoucherOf([line(106, 'Dr', 100, 'TDS 194C', 32), line(104, 'Cr', 100, 'VENDOR', 31)], tds, banks),
  null,
);
check('no lines, no voucher', paymentVoucherOf([], tds, banks), null);
check('TDS Amount, Amt. Adjusted and Balance Amt.', challanTotals(1000.4, 400.15), {
  tdsAmount: 1000.4,
  adjusted: 400.15,
  balance: 600.25,
});

// ---- Search
check(
  'the Search boxes are cleaned: the TDS accounts once each, the branch only with its scope',
  cleanDeductionQuery({
    tdsLedgerIds: '106,116,106,x',
    scope: 'Branch',
    branchCode: 'del',
    division: 'ae',
    partyLedgerId: '104',
    from: '2026-10-01',
    to: '2026-12-31',
    paymentVoucherId: '9',
  }),
  {
    tdsLedgerIds: [106, 116],
    scope: 'Branch',
    branchCode: 'DEL',
    division: '',
    partyLedgerId: 104,
    from: '2026-10-01',
    to: '2026-12-31',
    paymentVoucherId: 9,
  },
);
check(
  'scope Company takes no branch',
  cleanDeductionQuery({ tdsLedgerIds: [106], scope: 'Company', branchCode: 'DEL' }).branchCode,
  '',
);
const goodSearch = { tdsLedgerIds: [106], from: '2026-10-01', to: '2026-12-31' };
check(
  'Search asks for the TDS Account',
  deductionQueryProblem(cleanDeductionQuery({ ...goodSearch, tdsLedgerIds: [] })),
  'Please select TDS Account.',
);
check(
  'Search asks for From date',
  deductionQueryProblem(cleanDeductionQuery({ ...goodSearch, from: '' })),
  'Please select From date.',
);
check(
  'Search asks for To date',
  deductionQueryProblem(cleanDeductionQuery({ ...goodSearch, to: '' })),
  'Please select To date.',
);
check(
  'scope Branch needs its branch',
  deductionQueryProblem(cleanDeductionQuery({ ...goodSearch, scope: 'Branch' })),
  'Please Select relevant Branch/Division.',
);
check(
  'scope Division needs branch and division',
  deductionQueryProblem(cleanDeductionQuery({ ...goodSearch, scope: 'Division', branchCode: 'DEL' })),
  'Please Select relevant Branch/Division.',
);
check(
  'a good Search passes, with or without a scope',
  [
    deductionQueryProblem(cleanDeductionQuery(goodSearch)),
    deductionQueryProblem(cleanDeductionQuery({ ...goodSearch, scope: 'Division', branchCode: 'DEL', division: 'AE' })),
  ],
  ['', ''],
);

// ---- the grid
const deduction = {
  voucherId: 50,
  tdsLedgerId: 106,
  partyName: 'XYZ AIRLINES',
  voucherNumber: 'PUR/50',
  voucherDate: '2026-11-10T00:00:00',
  amount: 1000,
  tdsLedgerName: 'TDS 194C',
};
check('a deduction is known by its voucher and TDS account', deductionKey(50, 106), '50-106');
check('a deduction no challan has touched', deductionRowOf(deduction, 0, undefined), {
  key: '50-106',
  voucherId: 50,
  tdsLedgerId: 106,
  partyName: 'XYZ AIRLINES',
  voucherNumber: 'PUR/50',
  voucherDate: '2026-11-10',
  balance: 1000,
  adjusted: 0,
  effectiveDate: '',
  flag: 'F',
  tdsLedgerName: 'TDS 194C',
});
const heldRow = deductionRowOf(deduction, 300, { adjustedAmount: 700, effectiveDate: '2026-12-07' });
check(
  "Balance Amt is the deduction less what other challans adjusted; this challan's own line carries flag T",
  [heldRow.balance, heldRow.adjusted, heldRow.effectiveDate, heldRow.flag],
  [700, 700, '2026-12-07', 'T'],
);
check(
  'a deduction other challans fully adjusted is not offered',
  keepsDeduction(deductionRowOf(deduction, 1000, undefined)),
  false,
);
check(
  'one this challan holds always shows',
  keepsDeduction(deductionRowOf(deduction, 1000, { adjustedAmount: 0 })),
  true,
);
check(
  'a payment of TDS (a debit) is not a deduction',
  keepsDeduction(deductionRowOf({ ...deduction, amount: -500 }, 0, undefined)),
  false,
);

// ---- Save
const body = {
  paymentVoucherId: '9',
  challanNo: ' 00123a ',
  challanDate: '2026-12-07',
  bankBranch: 'cp branch',
  bankChallanNo: 'bc9',
  instrument: 'Net Banking',
  bsrCode: '0510308a',
  interest: '12.345',
  penalty: '',
  lines: [
    { voucherId: 50, tdsLedgerId: 106, adjusted: '700', effectiveDate: '2026-12-07' },
    { voucherId: 51, tdsLedgerId: 106, adjusted: 300.004 },
  ],
};
const challan = cleanChallan(body);
check(
  'the challan boxes: Challan No, Bank Challan, BSR Code and Branch in capitals; amounts to two decimals',
  { ...challan, lines: challan.lines.length },
  {
    paymentVoucherId: 9,
    challanNo: '00123A',
    challanDate: '2026-12-07',
    bankBranch: 'CP BRANCH',
    bankChallanNo: 'BC9',
    instrument: 'Net Banking',
    bsrCode: '0510308A',
    interest: 12.35,
    penalty: 0,
    lines: 2,
  },
);
check('the ticked lines', challan.lines, [
  { voucherId: 50, tdsLedgerId: 106, adjusted: 700, effectiveDate: '2026-12-07' },
  { voucherId: 51, tdsLedgerId: 106, adjusted: 300, effectiveDate: '' },
]);
check('the boxes are cut to 50 characters', cleanChallan({ challanNo: 'x'.repeat(80) }).challanNo.length, 50);
check('a good challan passes the box checks', challanBoxProblem(challan), '');
check(
  'Save needs the payment voucher',
  challanBoxProblem(cleanChallan({ ...body, paymentVoucherId: '' })),
  'Select the TDS payment voucher first (Query)',
);
check(
  'Save needs the Challan No',
  challanBoxProblem(cleanChallan({ ...body, challanNo: ' ' })),
  'Please enter Challan No.',
);
check(
  'Save needs the Challan Date',
  challanBoxProblem(cleanChallan({ ...body, challanDate: '07/12/2026' })),
  'Please select Challan Date.',
);
check(
  'Interest cannot be less than zero',
  challanBoxProblem(cleanChallan({ ...body, interest: -1 })),
  'Interest and Penalty cannot be less than zero',
);
check(
  'Save needs a record ticked',
  challanBoxProblem(cleanChallan({ ...body, lines: [] })),
  'Please Select at least one record',
);
check(
  'a ticked record needs its Adj. Amount',
  challanBoxProblem(cleanChallan({ ...body, lines: [{ voucherId: 50, tdsLedgerId: 106, adjusted: 0 }] })),
  'Please enter Adj. Amount of every record selected',
);
check(
  'a record cannot be sent twice',
  challanBoxProblem(cleanChallan({ ...body, lines: [body.lines[0], body.lines[0]] })),
  'A record is selected twice - Search again',
);
check(
  'a record without its voucher is refused',
  challanBoxProblem(cleanChallan({ ...body, lines: [{ tdsLedgerId: 106, adjusted: 5 }] })),
  'A record selected could not be read - Search again',
);

const rows = new Map([
  ['50-106', { voucherNumber: 'PUR/50', balance: 700 }],
  ['51-106', { voucherNumber: 'PUR/51', balance: 300 }],
]);
check(
  'amounts within the balances and the TDS Amount pass',
  challanAmountProblem(challan, { rows, tdsAmount: 1000 }),
  '',
);
check(
  'an Adj. Amount above the Balance Amt of its record is refused',
  challanAmountProblem(challan, {
    rows: new Map([...rows, ['50-106', { voucherNumber: 'PUR/50', balance: 699.5 }]]),
    tdsAmount: 1000,
  }),
  'Adj. Amount of PUR/50 cannot be more than its Balance Amt (699.50)',
);
check(
  "more than the payment voucher paid is refused in iCAFFE's words",
  challanAmountProblem(challan, { rows, tdsAmount: 999.5 }),
  'Adjusted Amount can not be greater than TDS Balance Amount.!',
);
check(
  'lines the challan already holds count towards the TDS Amount',
  challanAmountProblem(challan, { rows, tdsAmount: 1000, heldByOthers: 0.5 }),
  'Adjusted Amount can not be greater than TDS Balance Amount.!',
);
check(
  'a record that is no deduction any more is refused',
  challanAmountProblem(challan, { rows: new Map([['50-106', rows.get('50-106')]]), tdsAmount: 1000 }),
  'A record selected is not a TDS deduction any more - Search again',
);

// ---- Print
check('Print needs its period (the Year)', submittedQueryProblem(cleanSubmittedQuery({})), 'Please select Year.');
check(
  'a quarter given as two dates passes',
  submittedQueryProblem(cleanSubmittedQuery({ from: '2026-10-01', to: '2026-12-31' })),
  '',
);

console.log('TDS challan rules: ' + passed + ' checks pass');
