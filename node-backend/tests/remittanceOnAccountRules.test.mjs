// Rules of the Remittance (On Account) screen that need no database: what Add and Save ask for, the locked figures in
// FC and rupees, and what the remittance posts.
// Run: node tests/remittanceOnAccountRules.test.mjs
import assert from 'node:assert/strict';
import {
  cleanRemittanceHeader,
  cleanRemittanceLine,
  lineGainLossOf,
  remittanceLineProblem,
  remittancePostingOf,
  remittanceProblem,
  remittanceTotalsOf,
} from '../src/modules/account/hub/remittance/remittanceOnAccountRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const TODAY = '2026-12-13';
const NAMES = { 1: 'BANK', 5: 'AGENT', 21: 'TDS', 30: 'FOREX', 31: 'BANK CHARGES' };
const header = (extra) =>
  cleanRemittanceHeader({
    branchCode: 'del',
    division: 'ae',
    date: '2026-12-10',
    direction: 'Inward',
    partyLedgerId: 5,
    currency: 'usd',
    exRate: 82,
    remAmountFc: 1000,
    bankLedgerId: 1,
    chqNo: 'SWIFT-1',
    gainLossLedgerId: 30,
    narration: 'Remittance from agent',
    ...extra,
  });
const line = (extra) =>
  cleanRemittanceLine({
    voucherId: 201,
    billNo: 'OS/1',
    billDate: '2026-11-01',
    currency: 'USD',
    billRate: 80,
    billFc: 1000,
    openFc: 1000,
    paidFc: 1000,
    docketNo: 'DEL/AE/9',
    ...extra,
  });
const problem = (headerExtra, lines = [line()], bankKind = 'bank') =>
  remittanceProblem(header(headerExtra), lines, { today: TODAY, bankKind });
const sidesOf = (details) => details.map((entry) => [NAMES[entry.ledgerId], entry.dc, entry.amount]);
const balanced = (details) =>
  Math.abs(details.reduce((sum, entry) => sum + (entry.dc === 'Dr' ? 1 : -1) * entry.amount, 0)) < 0.005;

// ---- an invoice line
same(remittanceLineProblem(header(), line({ voucherId: '' })), 'Select Bill No');
same(remittanceLineProblem(header(), line({ billRate: 0 })), 'Bill OS/1 has no exchange rate in the books');
same(remittanceLineProblem(header(), line({ currency: 'EUR' })), 'Bill OS/1 is in EUR - the remittance is in USD');
same(remittanceLineProblem(header(), line({ paidFc: 0 })), 'Enter Paid (FC)');
same(remittanceLineProblem(header(), line({ paidFc: 1000.01 })), 'Paid (FC) cannot be above the receivable (1000.00)');
same(
  remittanceLineProblem(header({ direction: 'Outward' }), line({ paidFc: 990, tdsFc: 20 })),
  'Paid (FC) + TDS (FC) cannot be above the payable (1000.00)',
);
same(remittanceLineProblem(header(), line({ docketNo: '' })), 'Select Docket No');
same(remittanceLineProblem(header(), line({ paidFc: 980, tdsFc: 20 })), null);
same(
  [
    lineGainLossOf(header(), line()),
    lineGainLossOf(header({ direction: 'Outward' }), line()),
    lineGainLossOf(header({ exRate: 79 }), line()),
  ],
  [2000, -2000, -1000],
);

// ---- Save, in the order of the boxes
same(problem({ date: '' }), 'Enter Voucher Dt');
same(problem({ date: '2026-12-14' }), 'Voucher Dt cannot be after today');
same(problem({ division: '' }), 'Select Branch');
same(problem({ direction: 'Sideways' }), 'Select Inward / Outward');
same(problem({ partyLedgerId: '' }), 'Select Party Name');
same(problem({ currency: '' }), 'Select Currency');
same(problem({ currency: 'INR' }), 'A remittance is in a foreign currency - use the Receipt / Payment Voucher for INR');
same(problem({ exRate: 0 }), 'Enter Ex. Rt.');
same(problem({ remAmountFc: '' }), 'Enter Rem. Amount (FC)');
same(problem({ bankLedgerId: '' }), 'Select Bank Book');
same(problem({}, [line()], 'cash'), 'Select a Bank book - this Book is not under Bank Accounts');
same(problem({ chqNo: '' }), 'Enter CQ/DD No');
same(problem({ gainLossLedgerId: '' }), 'Select Forex Gain/Loss Account');
same(problem({ bankChargeFc: 10 }), 'Select Bank Charges Account');
same(
  problem({ bankChargeFc: 10, borneBy: 'Party' }, [line({ paidFc: 990 })]),
  null,
  'charges borne by the party need no account of ours',
);
same(problem({ bankChargeFc: 1000, bankChargeLedgerId: 31 }), 'Bank Charges should be less than the Rem. Amount');
same(problem({ tdsOnFc: 1000, tdsRate: 2 }), 'Select TDS Account');
same(problem({}, [line(), line({ rate: 0, paidFc: 0 })]), 'Line 2: Enter Paid (FC)');
same(problem({ remAmountFc: 3000 }, [line(), line()]), 'Line 2: Bill OS/1 is already in the list');
same(
  problem({}, [line({ paidFc: 980, tdsFc: 20 })]),
  'TDS on the invoices (20.00) is more than the TDS Amt of the remittance',
);
same(problem({ remAmountFc: 900 }), 'The invoices settled (1000.00) are more than the remittance covers (900.00)');
same(problem({ remAmountFc: 999.99 }), null, 'a difference within a rupee is let through');
same(problem({ narration: '' }), 'Enter Narration');
same(problem({ narration: 'n'.repeat(151) }), 'Narration can be at most 150 characters');
same(problem({ verifiedDate: '2026-12-14' }), 'Verified Dt cannot be after today');
same(problem({}, []), null, 'a remittance may be left wholly on account');

// ---- Inward: an invoice of USD 1000 @ 80 received @ 82, bank charges USD 10 borne by us, TDS 2% on 1000
const inward = header({
  remAmountFc: 980,
  bankChargeFc: 10,
  bankChargeLedgerId: 31,
  tdsLedgerId: 21,
  tdsRate: 2,
  tdsOnFc: 1000,
});
const inwardLines = [line({ paidFc: 980, tdsFc: 20 })];
const totals = remittanceTotalsOf(inward, inwardLines);
same(
  [
    totals.remInr,
    totals.tdsFc,
    totals.tdsInr,
    totals.chargeInr,
    totals.partyFc,
    totals.partyInr,
    totals.bankFc,
    totals.bankInr,
  ],
  [80360, 20, 1640, 820, 1000, 80000, 970, 79540],
);
same(
  [
    totals.settledFc,
    totals.settledInr,
    totals.paidOnInvoicesInr,
    totals.tdsOnInvoicesInr,
    totals.onAccountFc,
    totals.forexGain,
    totals.forexLoss,
  ],
  [1000, 80000, 78400, 1600, 0, 2000, 0],
);
const posted = remittancePostingOf(inward, inwardLines);
same(sidesOf(posted.details), [
  ['BANK', 'Dr', 79540],
  ['BANK CHARGES', 'Dr', 820],
  ['TDS', 'Dr', 1640],
  ['AGENT', 'Cr', 80000],
  ['FOREX', 'Cr', 2000],
]);
same(balanced(posted.details), true);
same(posted.allocations, [
  { ledgerId: 5, againstVoucherId: 201, refNo: 'OS/1', refType: 'AGAINST', amount: 80000, amountFcy: 1000 },
]);
same(
  [posted.details[3].currency, posted.details[3].roe, posted.details[3].amountFcy, posted.jobNo, posted.refNo],
  ['USD', 82, 1000, 'DEL/AE/9', 'SWIFT-1'],
);

// ---- part of the remittance stays on account at the rate of the day; charges borne by the party come off its credit
const partly = header({ remAmountFc: 1500, bankChargeFc: 10, borneBy: 'Party' });
const partlyPosted = remittancePostingOf(partly, [line()]);
same(
  [
    partlyPosted.totals.partyFc,
    partlyPosted.totals.onAccountFc,
    partlyPosted.totals.onAccountInr,
    partlyPosted.totals.partyInr,
    partlyPosted.totals.expenseInr,
  ],
  [1490, 490, 40180, 120180, 0],
);
same(sidesOf(partlyPosted.details), [
  ['BANK', 'Dr', 122180],
  ['AGENT', 'Cr', 120180],
  ['FOREX', 'Cr', 2000],
]);

// ---- Outward: a bill of USD 1000 @ 80 paid @ 82 is a loss; bank charges borne by us go out of the bank too
const outward = header({
  direction: 'Outward',
  bankChargeFc: 10,
  bankChargeLedgerId: 31,
  tdsLedgerId: 21,
  tdsRate: 10,
  tdsOnFc: 200,
  remAmountFc: 980,
});
const outwardPosted = remittancePostingOf(outward, [line({ paidFc: 980, tdsFc: 20 })]);
same(sidesOf(outwardPosted.details), [
  ['BANK', 'Cr', 81180],
  ['BANK CHARGES', 'Dr', 820],
  ['TDS', 'Cr', 1640],
  ['AGENT', 'Dr', 80000],
  ['FOREX', 'Dr', 2000],
]);
same([balanced(outwardPosted.details), outwardPosted.totals.forexLoss, outwardPosted.totals.bankFc], [true, 2000, 990]);
same(
  sidesOf(remittancePostingOf(header({ direction: 'Outward', exRate: 80 }), []).details),
  [
    ['BANK', 'Cr', 80000],
    ['AGENT', 'Dr', 80000],
  ],
  'wholly on account: no forex line',
);

console.log('Remittance (On Account) rules: ' + checks + ' checks pass');
