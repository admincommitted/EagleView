// Rules of Remittance (Clubbing & Posting) that need no database: what Club Invoices and Post Invoice ask for, the
// locked totals, and what the remittance posts.
// Run: node tests/remittanceClubbingRules.test.mjs
import assert from 'node:assert/strict';
import {
  cleanClubHeader,
  cleanClubLine,
  cleanClubPosting,
  clubPostingOf,
  clubPostingProblem,
  clubPostingTotalsOf,
  clubProblem,
  clubTotalsOf,
} from '../src/modules/account/hub/remittance/remittanceClubbingRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const TODAY = '2026-12-13';
const NAMES = {
  1: 'BANK',
  5: 'AGENT',
  6: 'AGENT (CREDITOR)',
  21: 'TDS RECEIVABLE',
  22: 'TDS PAYABLE',
  30: 'FOREX',
  31: 'BANK CHARGES',
  53: 'INPUT IGST',
};
const header = (extra) =>
  cleanClubHeader({
    branchCode: 'del',
    division: 'ae',
    date: '2026-12-10',
    partyLedgerId: 5,
    narration: 'Clubbing for November',
    ...extra,
  });
const receivable = (extra) =>
  cleanClubLine({
    voucherId: 301,
    side: 'R',
    billNo: 'OS/1',
    billDate: '2026-11-05',
    currency: 'USD',
    billRate: 80,
    billFc: 1000,
    openFc: 1000,
    tdsFc: 20,
    docketNo: 'DEL/AE/201',
    ...extra,
  });
const payable = (extra) =>
  cleanClubLine({
    voucherId: 304,
    side: 'P',
    billNo: 'XB-9',
    billDate: '2026-11-25',
    currency: 'USD',
    billRate: 81,
    billFc: 300,
    openFc: 300,
    ...extra,
  });
const problem = (headerExtra, lines = [receivable(), payable()]) =>
  clubProblem(header(headerExtra), lines, { today: TODAY });
const sidesOf = (details) => details.map((entry) => [NAMES[entry.ledgerId], entry.dc, entry.amount]);
const balanced = (details) =>
  Math.abs(details.reduce((sum, entry) => sum + (entry.dc === 'Dr' ? 1 : -1) * entry.amount, 0)) < 0.005;

// ---- step 1: Club Invoices
same(problem({ partyLedgerId: '' }), 'Select Party');
same(problem({ division: '' }), 'Select Branch');
same(problem({ date: '' }), 'Enter Date');
same(problem({ date: '2026-12-14' }), 'Date cannot be after today');
same(problem({}, []), 'Tick the invoices to club');
same(problem({}, [receivable(), receivable()]), 'Invoice OS/1 is ticked twice');
same(
  problem({}, [receivable({ currency: 'INR' })]),
  'Invoice OS/1 is not in a foreign currency - it cannot be clubbed',
);
same(problem({}, [receivable(), payable({ currency: 'EUR' })]), 'Invoices of different currencies cannot be clubbed');
same(problem({}, [receivable({ openFc: 0 })]), 'Invoice OS/1 has nothing open');
same(
  problem({}, [receivable({ tdsFc: 1001 })]),
  'TDS of invoice OS/1 cannot be more than what is open on it (1000.00)',
);
same(problem({}, [receivable({ openFc: 300, tdsFc: 0 }), payable()]), 'FC Amt cannot be 0');
same(problem({ narration: '' }), 'Enter Narration');
same(problem({ narration: 'n'.repeat(151) }), 'Narration can be at most 150 characters');
same(problem({ asOnDate: '2026-12-14' }), 'As On Date cannot be after today');
same(problem({}), null);
same(clubTotalsOf(header({ isRoundOff: 1 }), [receivable(), payable({ tdsFc: 30, billRate: 81.333 })]), {
  currency: 'USD',
  receivableFc: 1000,
  tdsReceivableFc: 20,
  tdsReceivableInr: 1600,
  payableFc: 300,
  tdsPayableFc: 30,
  tdsPayableInr: 2439.99,
  debitAmount: 80000,
  creditAmount: 24399.9,
  totalDeduction: 50,
  fcAmount: 710,
  total: 56440,
  direction: 'Inward',
});
same(clubTotalsOf(header(), [payable()]).direction, 'Outward', 'only bills of the agent: we remit to it');

// ---- step 2: Post the remittance
const posting = (extra) =>
  cleanClubPosting({
    date: '2026-12-12',
    exRate: 82,
    remittedFc: 680,
    gainLossLedgerId: 30,
    bankLedgerId: 1,
    chqNo: 'SWIFT-9',
    chqDate: '2026-12-12',
    tdsReceivable: { ledgerId: 21, exRate: 82 },
    narration: 'Remittance of November',
    ...extra,
  });
const postProblem = (extra, lines = [receivable(), payable()], bankKind = 'bank') =>
  clubPostingProblem(header(), lines, posting(extra), { today: TODAY, bankKind });
same(postProblem({ date: '' }), 'Enter Voucher Date');
same(postProblem({ date: '2026-12-14' }), 'Voucher Date cannot be after today');
same(postProblem({ exRate: 0 }), 'Enter Ex Rate');
same(postProblem({ remittedFc: '' }), 'Enter Remitted Amt (FC)');
same(
  postProblem({ remittedFc: 670 }),
  'Remitted Amt (FC) should be the FC Amt of the clubbing (680.00) - what the bank kept goes in Bank Charges',
);
same(postProblem({ gainLossLedgerId: '' }), 'Select Gain/Loss Account');
same(postProblem({ bankLedgerId: '' }), 'Select Bank Book');
same(postProblem({}, undefined, 'cash'), 'Select a Bank book - this Book is not under Bank Accounts');
same(postProblem({ bankChargeFc: 10 }), 'Select Bank Charges Account');
same(postProblem({ chqNo: '' }), 'Enter CQ/DD No');
same(postProblem({ chqDate: '' }), 'Enter CQ/DD Date');
same(postProblem({ igstAmount: 148 }), 'Select the IGST Account of the bank charges');
same(postProblem({ tdsReceivable: {} }), 'Select TDS Receivable Account');
same(postProblem({ tdsReceivable: { ledgerId: 21 } }), 'Enter the Ex Rate of TDS Receivable');
same(
  postProblem({}, [receivable(), payable({ tdsFc: 30 })]),
  'Remitted Amt (FC) should be the FC Amt of the clubbing (710.00) - what the bank kept goes in Bank Charges',
);
same(postProblem({ remittedFc: 710 }, [receivable(), payable({ tdsFc: 30 })]), 'Select TDS Payable Account');
same(
  postProblem({ bankChargeFc: 700, bankChargeLedgerId: 31 }),
  'Bank Charges and their GST are more than the remittance',
);
same(postProblem({ narration: '' }), 'Enter Narration');
same(postProblem({}), null);

// ---- Inward: USD 1000 @ 80 receivable (TDS 20), USD 300 @ 81 payable, USD 680 remitted @ 82, bank charges USD 10 + IGST
const inward = posting({
  bankChargeFc: 10,
  bankChargeLedgerId: 31,
  igstLedgerId: 53,
  igstRate: 18,
  igstAmount: 147.6,
  sac: '997119',
});
const totals = clubPostingTotalsOf(header(), [receivable(), payable()], inward);
same(
  [
    totals.invoiceFc,
    totals.invoiceInr,
    totals.remittedInr,
    totals.chargeInr,
    totals.gstInr,
    totals.tdsReceivableInr,
    totals.bankInr,
    totals.gainLoss,
  ],
  [680, 54100, 55760, 820, 147.6, 1640, 54792.4, 1700],
);
const posted = clubPostingOf(header(), [receivable(), payable()], inward);
same(sidesOf(posted.details), [
  ['BANK', 'Dr', 54792.4],
  ['BANK CHARGES', 'Dr', 820],
  ['INPUT IGST', 'Dr', 147.6],
  ['TDS RECEIVABLE', 'Dr', 1640],
  ['AGENT', 'Cr', 80000],
  ['AGENT', 'Dr', 24300],
  ['FOREX', 'Cr', 1700],
]);
same(balanced(posted.details), true);
same(posted.allocations, [
  { ledgerId: 5, againstVoucherId: 301, refNo: 'OS/1', refType: 'AGAINST', amount: 80000, amountFcy: 1000 },
  { ledgerId: 5, againstVoucherId: 304, refNo: 'XB-9', refType: 'AGAINST', amount: 24300, amountFcy: 300 },
]);
same(
  [posted.jobNo, posted.refNo, posted.details[0].amountFcy, posted.details[2].remarks],
  ['DEL/AE/201', 'SWIFT-9', 680, 'IGST @18% on bank charges - SAC 997119'],
);

// ---- Outward: the agent's bills are more than its invoices; its bills sit in a creditor account of its own
const outHeader = header({ creditorLedgerId: 6 });
const outLines = [receivable({ openFc: 100, tdsFc: 0 }), payable({ tdsFc: 30 })];
const outPosting = posting({ remittedFc: 170, tdsReceivable: {}, tdsPayable: { ledgerId: 22, exRate: 82 } });
same(clubPostingProblem(outHeader, outLines, outPosting, { today: TODAY, bankKind: 'bank' }), null);
const outPosted = clubPostingOf(outHeader, outLines, outPosting);
same(sidesOf(outPosted.details), [
  ['BANK', 'Cr', 13940],
  ['TDS PAYABLE', 'Cr', 2460],
  ['AGENT', 'Cr', 8000],
  ['AGENT (CREDITOR)', 'Dr', 24300],
  ['FOREX', 'Dr', 100],
]);
same(
  [balanced(outPosted.details), outPosted.totals.direction, outPosted.allocations.map((entry) => entry.ledgerId)],
  [true, 'Outward', [5, 6]],
);

console.log('Remittance (Clubbing & Posting) rules: ' + checks + ' checks pass');
