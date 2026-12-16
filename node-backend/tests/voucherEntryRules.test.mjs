// Rules of the Receipt, Payment and Journal Voucher screens (Accounts > Voucher) that need no database: what Add and
// Save ask for, the totals under the grid, and the Dr / Cr lines and bill set-offs a voucher posts.
// Run: node tests/voucherEntryRules.test.mjs
import assert from 'node:assert/strict';
import {
  CASH_SCREENS,
  cashEntriesFromLines,
  cashEntryProblem,
  cashPostingOf,
  cashTotalsOf,
  cashVoucherProblem,
  cleanCashEntry,
  cleanCashHeader,
  shortOf,
  tdsRateFor,
} from '../src/modules/account/hub/voucher-entry/cashVoucherRules.js';
import {
  cleanJournalHeader,
  cleanJournalLine,
  journalLineProblem,
  journalLinesFromOld,
  journalPostingOf,
  journalTotalsOf,
  journalVoucherProblem,
} from '../src/modules/account/hub/voucher-entry/journalVoucherRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const TODAY = '2026-12-13';
const NAMES = {
  5: 'ABC EXPORTS',
  6: 'XYZ AIRLINES',
  9: 'HDFC BANK',
  20: 'TDS RECEIVABLE',
  21: 'TDS PAYABLE',
  30: 'BANK CHARGES',
  40: 'SHORT & EXCESS',
  51: 'INPUT SGST',
  52: 'INPUT CGST',
  53: 'INPUT IGST',
};
const nameOf = (id) => NAMES[id];
const sidesOf = (details) => details.map((line) => [NAMES[line.ledgerId], line.dc, line.amount]);
const balanced = (details) =>
  Math.abs(details.reduce((sum, line) => sum + (line.dc === 'Dr' ? 1 : -1) * line.amount, 0)) < 0.005;

// ---- Receipt: lists and one line
same(CASH_SCREENS.receipt.payBy, ['NEFT', 'CHQ-DD']);
same(CASH_SCREENS.receipt.referenceTypes, ['None', 'On Account', 'Against Ref.', 'Advance']);
same(CASH_SCREENS.payment.payBy, ['NEFT', 'CHQ-DD', 'PDC', 'Online']);
same(CASH_SCREENS.payment.referenceTypes, [
  'None',
  'On Account',
  'Against Ref.',
  'Advance',
  'TDS Payable',
  'Excess Return',
]);
const receiptLine = (extra) =>
  cleanCashEntry('receipt', { ledgerId: 5, amount: '9,800', referenceType: 'None', ...extra });
same(cashEntryProblem('receipt', receiptLine({ ledgerId: '' })), 'Select Account');
same(cashEntryProblem('receipt', receiptLine({ amount: 0 })), 'Enter Amount');
same(cashEntryProblem('receipt', receiptLine({ currency: 'usd', exRate: 0, fcAmount: 100 })), 'Ex. Rate cannot be 0');
same(
  receiptLine({ currency: 'usd', exRate: '83.5', fcAmount: '100' }).amount,
  8350,
  'FC Amt x Ex. Rate fills the Amount',
);
same(cashEntryProblem('receipt', receiptLine({ tdsAmount: 200 })), 'Select TDS Account');
same(
  cashEntryProblem('receipt', receiptLine({ tdsAmount: 9800, tdsLedgerId: 20 })),
  'TDS Amt should be less than Amount',
);
same(cashEntryProblem('receipt', receiptLine({ bankCharge: 50 })), 'Select Bank Charge A/C');
same(
  cashEntryProblem('receipt', receiptLine({ tdsAmount: 200, tdsLedgerId: 20, referenceType: 'On Account' })),
  'TDS not attached with on account voucher',
);
same(
  cashEntryProblem(
    'receipt',
    receiptLine({
      isMultiTds: 1,
      tdsRows: [
        { ledgerId: 20, amount: 100 },
        { ledgerId: '', amount: 50 },
      ],
    }),
  ),
  'Select TDS Account',
);
same(
  receiptLine({
    isMultiTds: 1,
    tdsRows: [
      { ledgerId: 20, amount: 100 },
      { ledgerId: 21, amount: 50 },
      { ledgerId: 21, amount: 0 },
    ],
  }).tdsAmount,
  150,
  'the rows of multiple TDS add up',
);
same(
  cashEntryProblem('receipt', receiptLine({ referenceType: 'Bogus' })),
  null,
  'an unknown reference type is kept as None',
);

// ---- Receipt: bill-wise
const bill = (extra) => ({
  voucherId: 71,
  billNo: 'INV/1',
  date: '2026-11-01',
  billAmount: 10000,
  dueAmount: 10000,
  paidAmount: 9800,
  tds: 200,
  ...extra,
});
const against = (bills, extra) =>
  receiptLine({ referenceType: 'Against Ref.', tdsAmount: 200, tdsLedgerId: 20, bills, ...extra });
same(cashEntryProblem('receipt', against([])), 'Fetch Due Bills and enter the Paid Amt of the bills');
same(cashEntryProblem('receipt', against([bill()])), null);
same(
  against([bill(), { voucherId: 72, billNo: 'INV/2', dueAmount: 500 }]).bills.length,
  1,
  'a bill with no Paid Amt and no TDS is left out',
);
same(cashEntryProblem('receipt', against([bill(), bill()])), 'Bill INV/1 is already in the list');
same(
  cashEntryProblem('receipt', against([bill({ dueAmount: 9000 })])),
  'Paid Amt cannot be more than Due Amt (bill INV/1)',
);
same(
  cashEntryProblem('receipt', against([bill({ dueAmount: 9000, isExcess: 1 })])),
  null,
  'Post Balance As Excess Payment lets Paid go above Due',
);
same(
  cashEntryProblem('receipt', against([bill({ isShort: 1, isExcess: 1 })])),
  'Short Amt and Excess Payment cannot both be ticked (bill INV/1)',
);
same(
  cashEntryProblem('receipt', against([bill({ paidAmount: 9900, tds: 100, dueAmount: 20000 })], { amount: 9800 })),
  'Total of the bills cannot be more than the Amount',
);
same(
  cashEntryProblem('receipt', against([bill({ tds: 201, paidAmount: 9799 })])),
  'TDS of the bills cannot be more than the TDS Amt',
);
same(shortOf({ isShort: 1, dueAmount: 10000, paidAmount: 9700, tds: 200 }), 100);
same(shortOf({ isShort: 0, dueAmount: 10000, paidAmount: 9700, tds: 200 }), 0);

// ---- Receipt: Save
const receiptHeader = (extra) =>
  cleanCashHeader('receipt', {
    branchCode: 'del',
    division: 'ae',
    date: '2026-12-10',
    bookLedgerId: 9,
    payBy: 'NEFT',
    chqNo: 'UTR123',
    chqDate: '2026-12-10',
    narration: 'Received',
    ...extra,
  });
const receiptProblem = (header, entries, options) =>
  cashVoucherProblem('receipt', receiptHeader(header), entries, { today: TODAY, bookIsCash: false, ...options });
same(receiptProblem({ division: '' }, [receiptLine()]), 'Select Branch');
same(receiptProblem({ date: '' }, [receiptLine()]), 'Enter Date');
same(receiptProblem({ date: '2026-12-14' }, [receiptLine()]), 'Date cannot be after today');
same(receiptProblem({ bookLedgerId: '' }, [receiptLine()]), 'Select Cash/Bank Book');
same(receiptProblem({}, []), 'Nothing to save');
same(receiptProblem({}, [receiptLine(), receiptLine({ amount: 0 })]), 'Line 2: Enter Amount');
same(receiptProblem({}, [receiptLine({ ledgerId: 9 })]), 'Line 1: Account cannot be the Cash/Bank Book itself');
same(receiptProblem({ payBy: 'PDC' }, [receiptLine()]), 'Select Payment By', 'PDC is a Payment Voucher choice only');
same(receiptProblem({ chqNo: '' }, [receiptLine()]), 'Enter CHQ/DD No');
same(receiptProblem({ chqDate: '2026-02-30' }, [receiptLine()]), 'Enter a valid CHQ/DD Date');
same(
  receiptProblem({ payBy: '', chqNo: '', chqDate: '' }, [receiptLine()], { bookIsCash: true }),
  null,
  'a cash book asks for no cheque details',
);
same(receiptProblem({ invoiceAmount: 10001 }, [against([bill()])]), 'Invoice Amount greater than total amount');
same(receiptProblem({ invoiceAmount: 9999 }, [against([bill()])]), 'Invoice Amount less than total amount');
same(receiptProblem({ invoiceAmount: 10000 }, [against([bill()])]), null);
same(receiptProblem({ narration: ' ' }, [receiptLine()]), 'Enter Narration');
same(receiptProblem({ verifiedDate: '2026-12-14' }, [receiptLine()]), 'Verified Date cannot be after today');
same(
  receiptProblem({}, [receiptLine({ amount: 40, bankCharge: 50, bankChargeLedgerId: 30 })]),
  'Bank Charge cannot be more than the Amount',
);

// ---- Receipt: totals and posting
const shortBill = bill({
  voucherId: 72,
  billNo: 'INV/2',
  dueAmount: 5000,
  billAmount: 5000,
  paidAmount: 4900,
  tds: 0,
  isShort: 1,
});
const receiptEntries = [
  against([bill(), shortBill], { amount: 14700, bankCharge: 50, bankChargeLedgerId: 30, docketNo: 'DEL/AE/101' }),
  receiptLine({ ledgerId: 6, amount: 1000, referenceType: 'On Account' }),
];
same(cashEntryProblem('receipt', receiptEntries[0]), null);
same(cashTotalsOf('receipt', receiptEntries), {
  bookTotal: 15650,
  totalTds: 200,
  totalPaid: 14700,
  tdsBalance: 0,
  balance: 1000,
});
const receiptPosting = cashPostingOf('receipt', receiptHeader({ bankName: 'ICICI' }), receiptEntries, {
  nameOf,
  shortLedgerId: 40,
});
same(sidesOf(receiptPosting.details), [
  ['ABC EXPORTS', 'Cr', 15000],
  ['TDS RECEIVABLE', 'Dr', 200],
  ['SHORT & EXCESS', 'Dr', 100],
  ['BANK CHARGES', 'Dr', 50],
  ['XYZ AIRLINES', 'Cr', 1000],
  ['HDFC BANK', 'Dr', 15650],
]);
same(balanced(receiptPosting.details), true);
same(receiptPosting.allocations, [
  { ledgerId: 5, againstVoucherId: 71, refNo: 'INV/1', refType: 'AGAINST', amount: 10000 },
  { ledgerId: 5, againstVoucherId: 72, refNo: 'INV/2', refType: 'AGAINST', amount: 5000 },
]);
same(receiptPosting.jobNo, 'DEL/AE/101');
same(receiptPosting.details.at(-1).remarks, 'NEFT No UTR123 ICICI');
const excess = cashPostingOf('receipt', receiptHeader(), [against([bill({ dueAmount: 9000, isExcess: 1 })])], {
  nameOf,
});
same(excess.allocations[0].amount, 9000, 'a bill is not set off by more than is due');
const foreign = cashPostingOf(
  'receipt',
  receiptHeader(),
  [receiptLine({ currency: 'USD', exRate: 80, fcAmount: 100 })],
  { nameOf },
);
same(
  [foreign.details[0].currency, foreign.details[0].amountFcy, foreign.details[0].roe, foreign.details[0].amount],
  ['USD', 100, 80, 8000],
);

// ---- Payment
const paymentLine = (extra) =>
  cleanCashEntry('payment', { ledgerId: 6, amount: 9800, referenceType: 'None', ...extra });
const paymentHeader = (extra) =>
  cleanCashHeader('payment', {
    branchCode: 'DEL',
    division: 'AE',
    date: '2026-12-10',
    bookLedgerId: 9,
    payBy: 'CHQ-DD',
    chqNo: '000123',
    chqDate: '2026-12-10',
    narration: 'Paid',
    payTo: 'XYZ',
    ...extra,
  });
same(
  paymentLine({ currency: 'USD', exRate: 80, fcAmount: 5 }).currency,
  'INR',
  'the Payment Voucher has no foreign currency',
);
same(
  cashVoucherProblem('payment', paymentHeader({ date: '2027-01-05', payBy: 'PDC' }), [paymentLine()], { today: TODAY }),
  null,
  'a PDC may carry a future date',
);
same(
  cashVoucherProblem('payment', paymentHeader({ date: '2027-01-05' }), [paymentLine()], { today: TODAY }),
  'Date cannot be after today',
);
const paidBill = bill({ voucherId: 81, billNo: 'XYZ-55' });
same(
  cashEntryProblem(
    'payment',
    paymentLine({
      referenceType: 'Against Ref.',
      tdsAmount: 200,
      tdsLedgerId: 21,
      bills: [{ ...paidBill, tds: 100, paidAmount: 9800, dueAmount: 20000 }],
    }),
  ),
  'TDS Balance should be zero',
);
const bankBill = {
  billNo: 'BK/9',
  billDate: '2026-12-09',
  placeOfSupply: 'Delhi',
  sac: '997119',
  sgstLedgerId: 51,
  sgstRate: 9,
  sgstAmount: 9,
  cgstLedgerId: 52,
  cgstRate: 9,
  cgstAmount: 9,
};
same(cashEntryProblem('payment', paymentLine({ bankBill: { ...bankBill, sgstLedgerId: '' } })), 'Select SGST Account');
same(
  cashEntryProblem('payment', paymentLine({ bankBill: { ...bankBill, placeOfSupply: '' } })),
  'Select Place of Supply',
);
same(
  cashEntryProblem(
    'payment',
    paymentLine({
      docketSplit: [
        { docketNo: 'A', amount: 5000 },
        { docketNo: 'B', amount: 4000 },
      ],
    }),
  ),
  'Docket-wise amounts should add up to the Amount',
);
same(cashEntryProblem('payment', paymentLine({ branchSplit: [{ branchCode: 'DEL', amount: 9800 }] })), null);
same(
  paymentLine({ fixedDeposit: { fdNo: '', fdAmount: 0 } }).fixedDeposit,
  null,
  'a Fixed Deposit window with nothing typed is not kept',
);
same(
  paymentLine({
    referenceType: 'TDS Payable',
    challan: { tdsSection: '194c', challanNo: '12345678901', bsrCode: '0510308' },
  }).challan,
  { tdsSection: '194C', challanNo: '1234567890', challanDate: '', bsrCode: '0510308' },
);
const paymentEntries = [
  paymentLine({
    referenceType: 'Against Ref.',
    tdsOnAmount: 10000,
    tdsSection: '194C',
    tdsRate: 2,
    tdsAmount: 200,
    tdsLedgerId: 21,
    bills: [paidBill],
    bankCharge: 100,
    bankChargeLedgerId: 30,
    bankBill,
  }),
];
same(cashEntryProblem('payment', paymentEntries[0]), null);
same(cashTotalsOf('payment', paymentEntries), {
  bookTotal: 9918,
  totalTds: 200,
  totalPaid: 9800,
  tdsBalance: 0,
  balance: 0,
});
const paymentPosting = cashPostingOf('payment', paymentHeader(), paymentEntries, { nameOf });
same(sidesOf(paymentPosting.details), [
  ['XYZ AIRLINES', 'Dr', 10000],
  ['TDS PAYABLE', 'Cr', 200],
  ['BANK CHARGES', 'Dr', 100],
  ['INPUT SGST', 'Dr', 9],
  ['INPUT CGST', 'Dr', 9],
  ['HDFC BANK', 'Cr', 9918],
]);
same(balanced(paymentPosting.details), true);
same(
  paymentPosting.details[1].remarks,
  'TDS 194C @2% - XYZ AIRLINES',
  'the TDS Payable screen reads the section from these words',
);

// ---- TDS rate of an account
const natures = [
  { id: 1, section: '194C', rate: 2, rateHuf: 1, rateWithoutPan: 20, invoiceLimit: 30000, cutOffAmount: 100000 },
  { id: 2, section: '194J', rate: 10, effectiveFrom: '2027-04-01' },
];
const vendor = { isTdsApplicable: 1, tdsNatureId: 1, deducteeType: 'Other', pan: 'AAACA1234B' };
same(tdsRateFor({ ledger: { ...vendor, isTdsApplicable: 0 }, natures, date: TODAY }).rate, 0);
same(tdsRateFor({ ledger: vendor, natures, date: TODAY }), {
  section: '194C',
  natureId: 1,
  rate: 2,
  note: 'Invoice Limit 30000, Cut Off Amt 100000',
});
same(tdsRateFor({ ledger: { ...vendor, deducteeType: 'HUF' }, natures, date: TODAY }).rate, 1);
same(tdsRateFor({ ledger: { ...vendor, pan: '' }, natures, date: TODAY }).rate, 20);
const certificate = { tdsNatureId: 1, rate: 0.5, certNo: 'C-9', effectFrom: '2026-04-01', effectTo: '2027-03-31' };
same(
  tdsRateFor({ ledger: { ...vendor, isTdsExempt: 1, tdsExemptions: [certificate] }, natures, date: TODAY }).rate,
  0.5,
);
same(
  tdsRateFor({ ledger: { ...vendor, isTdsExempt: 1, tdsExemptions: [certificate] }, natures, date: '2027-04-02' }).rate,
  2,
  'a certificate counts only between its dates',
);
same(
  tdsRateFor({ ledger: { ...vendor, tdsNatureId: 2 }, natures, date: TODAY }).rate,
  0,
  'a section not yet in force gives no rate',
);

// ---- a receipt made on the earlier screen
const oldReceipt = {
  branchCode: 'DEL',
  division: 'AE',
  date: '2026-11-20',
  refNo: 'UTR9',
  jobNo: 'DEL/AE/7',
  narration: 'Old one',
  lines: [
    { ledgerId: 5, ledgerName: 'ABC EXPORTS', dc: 'Cr', amount: 10000, remarks: 'NEFT No UTR9' },
    { ledgerId: 20, ledgerName: 'TDS RECEIVABLE', dc: 'Dr', amount: 200, remarks: 'TDS - ABC EXPORTS' },
    { ledgerId: 30, ledgerName: 'BANK CHARGES', dc: 'Dr', amount: 50, remarks: 'Bank charges' },
    {
      ledgerId: 9,
      ledgerName: 'HDFC BANK',
      groupName: 'Bank Accounts',
      dc: 'Dr',
      amount: 9750,
      remarks: 'NEFT No UTR9',
    },
  ],
  allocations: [{ ledgerId: 5, againstVoucherId: 71, refNo: 'INV/1', againstDate: '2026-11-01', amount: 10000 }],
};
const read = cashEntriesFromLines('receipt', oldReceipt);
same(
  [read.header.bookLedgerId, read.header.payBy, read.header.chqNo, read.header.chqDate],
  [9, 'NEFT', 'UTR9', '2026-11-20'],
);
const readEntry = cleanCashEntry('receipt', read.entries[0]);
same(
  [
    readEntry.amount,
    readEntry.tdsAmount,
    readEntry.bankCharge,
    readEntry.referenceType,
    readEntry.bills[0].paidAmount,
    readEntry.bills[0].tds,
  ],
  [9800, 200, 50, 'Against Ref.', 9800, 200],
);
same(
  sidesOf(cashPostingOf('receipt', cleanCashHeader('receipt', read.header), [readEntry], { nameOf }).details),
  [
    ['ABC EXPORTS', 'Cr', 10000],
    ['TDS RECEIVABLE', 'Dr', 200],
    ['BANK CHARGES', 'Dr', 50],
    ['HDFC BANK', 'Dr', 9750],
  ],
  'read back and posted again it gives the same lines',
);
same(
  cashEntriesFromLines('receipt', {
    lines: [...oldReceipt.lines, { ledgerId: 6, dc: 'Dr', amount: 5, remarks: 'something else' }],
  }),
  null,
  'lines that do not fit are not guessed',
);

// ---- Journal
const journalHeader = (extra) =>
  cleanJournalHeader({ branchCode: 'DEL', division: 'AE', date: '2026-12-10', narration: 'Adjustment', ...extra });
const journalLine = (extra) =>
  cleanJournalLine({ ledgerId: 5, amount: 1000, dc: 'Dr', referenceType: 'None', ...extra });
same(journalLineProblem(journalLine({ ledgerId: '' })), 'Select PARTY');
same(journalLineProblem(journalLine({ amount: '' })), 'Enter Amount');
same(journalLineProblem(journalLine({ referenceType: 'New Ref.' })), 'Enter Reference No');
same(journalLineProblem(journalLine({ referenceType: 'Against Ref.', referenceNo: 'INV/1' })), null);
same(journalLineProblem(journalLine({ isTds: 'YES' })), 'Enter TDS Party Name');
same(journalLineProblem(journalLine({ isGst: 'YES', gstin: '07AAACA1234B1Z' })), 'GSTIN should be 15 characters');
same(
  journalLineProblem(journalLine({ isGst: 'YES', gstin: '07AAACA1234B1Z5', igstAmount: 180 })),
  'Select IGST Account',
);
same(
  journalLineProblem(journalLine({ isGst: 'YES', gstin: '07AAACA1234B1Z5' })),
  'GST applicable: enter the GST amount',
);
same(journalLine({ isGst: 'YES', gstin: '07aaaca1234b1z5' }).stateCode, '07', 'the state code comes from the GSTIN');
same(journalLineProblem(journalLine({ narration: 'x'.repeat(141) })), 'Line Narration can be at most 140 characters');
same(journalVoucherProblem(journalHeader({ branchCode: '' }), [journalLine()]), 'Select Branch');
same(journalVoucherProblem(journalHeader({ currency: 'USD', exRate: 0 }), [journalLine()]), 'Ex. Rate cannot be 0');
same(journalVoucherProblem(journalHeader(), []), 'Nothing to save');
same(
  journalVoucherProblem(journalHeader(), [journalLine(), journalLine({ ledgerId: 6, dc: 'Cr', amount: 900 })]),
  'Voucher not balanced',
);
same(
  journalVoucherProblem(journalHeader({ narration: '' }), [journalLine(), journalLine({ ledgerId: 6, dc: 'Cr' })]),
  'Enter Narration',
);
const gstLine = journalLine({
  ledgerId: 30,
  isGst: 'YES',
  gstin: '07AAACA1234B1Z5',
  sac: '9967',
  sgstLedgerId: 51,
  sgstRate: 9,
  sgstAmount: 90,
  cgstLedgerId: 52,
  cgstRate: 9,
  cgstAmount: 90,
});
const journalLines = [
  gstLine,
  journalLine({
    ledgerId: 6,
    dc: 'Cr',
    amount: 1180,
    referenceType: 'Against Ref.',
    referenceNo: 'XYZ-55',
    againstVoucherId: 81,
    docketNo: 'DEL/AE/9',
  }),
];
same(journalVoucherProblem(journalHeader(), journalLines), null);
same(journalTotalsOf(journalHeader(), journalLines), { dr: 1180, cr: 1180 });
const journalPosting = journalPostingOf(journalHeader(), journalLines);
same(sidesOf(journalPosting.details), [
  ['BANK CHARGES', 'Dr', 1000],
  ['INPUT SGST', 'Dr', 90],
  ['INPUT CGST', 'Dr', 90],
  ['XYZ AIRLINES', 'Cr', 1180],
]);
same(journalPosting.allocations, [
  { ledgerId: 6, againstVoucherId: 81, refNo: 'XYZ-55', refType: 'AGAINST', amount: 1180 },
]);
same(journalPosting.jobNo, 'DEL/AE/9');
const dollars = journalPostingOf(journalHeader({ currency: 'usd', exRate: 80 }), [
  journalLine({ amount: 12.5 }),
  journalLine({ ledgerId: 6, dc: 'Cr', amount: 12.5 }),
]);
same(
  [dollars.details[0].amount, dollars.details[0].currency, dollars.details[0].amountFcy, dollars.details[0].roe],
  [1000, 'USD', 12.5, 80],
  'the books get rupees, the line keeps its currency',
);
const tdsLine = journalLine({
  ledgerId: 21,
  dc: 'Cr',
  amount: 200,
  isTds: 'YES',
  tdsPartyName: 'XYZ AIRLINES',
  tdsRate: 2,
  tdsOn: 10000,
});
same(journalPostingOf(journalHeader(), [tdsLine]).details[0].remarks, 'TDS @2% on 10000 - XYZ AIRLINES');
const oldJournal = journalLinesFromOld({
  branchCode: 'DEL',
  division: 'AE',
  date: '2026-11-02',
  narration: 'Old',
  jobNo: 'J1',
  lines: [
    { ledgerId: 5, dc: 'Dr', amount: 500, remarks: 'a' },
    { ledgerId: 6, dc: 'Cr', amount: 500 },
  ],
});
same(
  journalVoucherProblem(cleanJournalHeader(oldJournal.header), oldJournal.lines.map(cleanJournalLine)),
  null,
  'an old journal reads back as lines that can be saved again',
);

console.log('Receipt, Payment and Journal Voucher rules: ' + checks + ' checks pass');
