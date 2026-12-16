// Rules of the purchase screens (Accounts > Purchase: Trade Invoice, Non Trade Invoice, their Reverse Charges versions
// and the Credit Note tabs) that need no database: what Add and Save ask for, the totals, and what a bill posts.
// Run: node tests/purchaseEntryRules.test.mjs
import assert from 'node:assert/strict';
import {
  cleanPurchaseHeader,
  cleanPurchaseLine,
  purchaseInfoOf,
  purchaseLineProblem,
  purchasePostingOf,
  purchaseTotalsOf,
  purchaseVoucherProblem,
  tradeGstOf,
} from '../src/modules/account/hub/purchase-entry/purchaseInvoiceRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const TODAY = '2026-12-13';
const NAMES = {
  5: 'XYZ AIRLINES',
  12: 'FREIGHT EXPENSE',
  13: 'INCENTIVE INCOME',
  14: 'RENT',
  21: 'TDS PAYABLE',
  51: 'INPUT SGST',
  52: 'INPUT CGST',
  53: 'INPUT IGST',
  61: 'OUTPUT SGST',
  62: 'OUTPUT CGST',
  71: 'RCM INPUT',
  72: 'RCM PAYABLE',
  80: 'ROUND OFF',
};
const tax = { inputSgst: 51, inputCgst: 52, inputIgst: 53, rcmInput: 71, rcmPayable: 72, roundOff: 80 };
const sidesOf = (details) => details.map((line) => [NAMES[line.ledgerId], line.dc, line.amount]);
const balanced = (details) =>
  Math.abs(details.reduce((sum, line) => sum + (line.dc === 'Dr' ? 1 : -1) * line.amount, 0)) < 0.005;
const creditor = { isCreditor: true, isUnregistered: false };

// ---- the GST of a Trade Invoice line
const gstCase = { amount: 10000, gstRate: 18, partyStateCode: '07', ownStateCode: '07' };
same(tradeGstOf(gstCase), { sgstAmount: 900, cgstAmount: 900, igstAmount: 0 });
same(tradeGstOf({ ...gstCase, partyStateCode: '27' }), { sgstAmount: 0, cgstAmount: 0, igstAmount: 1800 });
same(tradeGstOf({ ...gstCase, isUnregistered: true }), { sgstAmount: 0, cgstAmount: 0, igstAmount: 0 });
same(
  tradeGstOf({ ...gstCase, isUnregistered: true, isRcm: true }).sgstAmount,
  900,
  'reverse charge still works the GST out',
);
same(tradeGstOf({ ...gstCase, sez: 'SEZ supplies with payment' }).igstAmount, 1800);
same(tradeGstOf({ ...gstCase, sez: 'SEZ supplies without payment' }).igstAmount, 0);
same(
  tradeGstOf({ ...gstCase, amount: 101, gstRate: 5 }),
  { sgstAmount: 2.52, cgstAmount: 2.53, igstAmount: 0 },
  'the two halves add up to the GST',
);

// ---- a Trade Invoice line
const creditHeaderOf = () =>
  cleanPurchaseHeader('trade', 'cn', {
    branchCode: 'DEL',
    division: 'AE',
    discount: 100,
    tdsReceivable: { ledgerId: 22, amount: 50 },
  });
const tradeLine = (extra) =>
  cleanPurchaseLine('trade', 'bill', {
    chargeName: 'AIR FREIGHT',
    ledgerId: 12,
    quantity: 100,
    rate: 100,
    gstRate: 18,
    sgstAmount: 900,
    cgstAmount: 900,
    docketNo: 'DEL/AE/101',
    ...extra,
  });
same(purchaseLineProblem('trade', tradeLine({ chargeName: '' })), 'Select Charge');
same(
  purchaseLineProblem('trade', tradeLine({ ledgerId: '' })),
  'Charge AIR FREIGHT has no Expense Head - set it in GST Charges',
);
same(purchaseLineProblem('trade', tradeLine({ currency: 'USD', exRate: 0 })), 'Ex.Rate cannot be 0');
same(purchaseLineProblem('trade', tradeLine({ quantity: 0 })), 'Enter Quantity');
same(purchaseLineProblem('trade', tradeLine({ rate: '' })), 'Enter Rate');
same(purchaseLineProblem('trade', tradeLine({ isMaster: 1 })), 'Select Basis');
same(purchaseLineProblem('trade', tradeLine({ isMaster: 1, basis: 'CBM' })), null);
same(purchaseLineProblem('trade', tradeLine({ docketNo: '' })), 'Select Docket No');
same(
  [
    tradeLine({ currency: 'usd', exRate: 80, quantity: 2, rate: 12.5 }).amount,
    tradeLine({ currency: 'usd', exRate: 80, quantity: 2, rate: 12.5 }).fcAmount,
  ],
  [2000, 25],
  'Amount = Qty x Rate x Ex.Rate',
);
same(
  cleanPurchaseLine('trade', 'cn', { payRec: 'Rec', isHold: 1 }).payRec +
    cleanPurchaseLine('trade', 'cn', { isHold: 1 }).isHold,
  'Pay0',
  'a credit note line has no Pay. / Rec. and no Hold Payment',
);

// ---- Save of a Trade Invoice
const header = (extra) =>
  cleanPurchaseHeader('trade', 'bill', {
    branchCode: 'del',
    division: 'ae',
    date: '2026-12-10',
    partyLedgerId: 5,
    address: '12 Cargo Complex, Delhi',
    partyGstin: '07aaacx1234b1z5',
    stateName: 'Delhi',
    stateCode: '07',
    invoiceNo: 'XYZ-55',
    invoiceDate: '2026-12-09',
    dueDate: '2027-01-08',
    narration: 'Freight bill',
    tds: [{}],
    ...extra,
  });
const problem = (headerExtra, lines, context) =>
  purchaseVoucherProblem('trade', 'bill', header(headerExtra), lines, { today: TODAY, party: creditor, ...context });
same(problem({ date: '2026-12-14' }, [tradeLine()]), 'Date cannot be after today');
same(problem({ division: '' }, [tradeLine()]), 'Select Branch');
same(problem({ partyLedgerId: '' }, [tradeLine()]), 'Select Party');
same(problem({}, [tradeLine()], { party: { isCreditor: false } }), 'You have selected other than Creditor Account');
same(
  problem({}, [tradeLine()], { party: { isCreditor: true, isUnregistered: true } }),
  'You have selected Un-Registered Vendor. Please select RCM to book.',
);
same(
  purchaseVoucherProblem('tradercm', 'bill', header(), [tradeLine()], {
    today: TODAY,
    party: { isCreditor: true, isUnregistered: true },
  }),
  null,
  'the Reverse Charges version takes an unregistered vendor',
);
same(problem({ address: '' }, [tradeLine()]), 'Select Address');
same(problem({ invoiceNo: '' }, [tradeLine()]), 'Enter Invoice No');
same(problem({ invoiceNo: 'X'.repeat(17) }, [tradeLine()]), 'Invoice No can be at most 16 characters');
same(problem({ invoiceDate: '' }, [tradeLine()]), 'Enter Invoice Date');
same(problem({ dueDate: '' }, [tradeLine()]), 'Enter Due Date');
same(problem({}, []), 'Nothing to save');
same(problem({}, [tradeLine(), tradeLine({ rate: 0 })]), 'Line 2: Enter Rate');
same(problem({ invoiceAmount: 11801 }, [tradeLine()]), 'Invoice Amount greater than total amount');
same(problem({ invoiceAmount: 11799 }, [tradeLine()]), 'Invoice Amount less than total amount');
same(problem({ tds: [{ amount: 200 }] }, [tradeLine()]), 'TDS: select TDS Account');
same(
  problem({ hasTds2: 1, tds: [{ ledgerId: 21, amount: 200 }, { amount: 50 }] }, [tradeLine()]),
  '2nd TDS: select TDS Account',
);
same(problem({ narration: '' }, [tradeLine()]), 'Enter Narration');
same(problem({ verifiedDate: '2026-12-14' }, [tradeLine()]), 'On Date cannot be after today');
same(problem({}, [tradeLine({ payRec: 'Rec' })]), 'Total should be more than zero');
same(problem({ invoiceAmount: 11800 }, [tradeLine()]), null);

// ---- totals and posting of a Trade Invoice with a Rec. line, TDS and round off
const billHeader = header({
  hasTds2: 1,
  isRoundOff: 1,
  tds: [
    { ledgerId: 21, onAmount: 10000, rate: 2, amount: 200 },
    { ledgerId: 21, onAmount: 10000, rate: 0.1, amount: 10 },
  ],
});
const billLines = [
  tradeLine({ rate: 100.004 }),
  tradeLine({
    chargeName: 'INCENTIVE',
    ledgerId: 13,
    payRec: 'Rec',
    quantity: 1,
    rate: 500,
    sgstAmount: 45,
    cgstAmount: 45,
    isHold: 1,
  }),
];
const totals = purchaseTotalsOf('trade', billHeader, billLines);
same(totals, {
  discount: 0,
  tdsReceivable: 0,
  taxable: 9500.4,
  sgst: 855,
  cgst: 855,
  igst: 0,
  gst: 1710,
  total: 11210.4,
  tds1: 200,
  tds2: 10,
  roundOff: -0.4,
  grandTotal: 11000,
});
const posting = purchasePostingOf('trade', 'bill', billHeader, billLines, { tax, partyName: 'XYZ AIRLINES' });
same(sidesOf(posting.details), [
  ['FREIGHT EXPENSE', 'Dr', 10000.4],
  ['INCENTIVE INCOME', 'Cr', 500],
  ['INPUT SGST', 'Dr', 855],
  ['INPUT CGST', 'Dr', 855],
  ['TDS PAYABLE', 'Cr', 200],
  ['TDS PAYABLE', 'Cr', 10],
  ['ROUND OFF', 'Cr', 0.4],
  ['XYZ AIRLINES', 'Cr', 11000],
]);
same(balanced(posting.details), true);
same(
  [posting.jobNo, posting.allocations, posting.details.at(-1).remarks, posting.details[4].remarks],
  ['DEL/AE/101', [], 'Bill XYZ-55', 'TDS @2% on 10000 - XYZ AIRLINES'],
);
same(purchaseInfoOf('trade', 'bill', billHeader, billLines, totals), {
  kind: 'bill',
  desk: 'trade',
  billNo: 'XYZ-55',
  billDate: '2026-12-09',
  dueDate: '2027-01-08',
  isSez: 0,
  sezType: null,
  tds1Amount: 200,
  tds2Amount: 10,
  againstVoucherId: null,
  holdPayment: 1,
  holdReason: 'Hold Payment ticked on the bill',
});
const ownHead = purchasePostingOf('trade', 'bill', header(), [tradeLine({ sgstLedgerId: 61, cgstLedgerId: 62 })], {
  tax,
  partyName: 'XYZ',
});
same(
  sidesOf(ownHead.details).slice(1, 3),
  [
    ['OUTPUT SGST', 'Dr', 900],
    ['OUTPUT CGST', 'Dr', 900],
  ],
  'a charge with In. Cr. Heads of its own posts its GST there',
);

// ---- Discount and TDS Receivable of a Trade Invoice: Grand Total = Total - Discount - TDS + TDS Receivable
const NAMES_MORE = { 22: 'TDS RECEIVABLE', 90: 'DISCOUNT RECEIVED' };
const extraHeader = header({
  discount: 100,
  tdsReceivable: { ledgerId: 22, onAmount: 500, rate: 10, amount: 50 },
  tds: [{ ledgerId: 21, amount: 200 }],
});
const extraLines = [
  tradeLine(),
  tradeLine({
    chargeName: 'INCENTIVE',
    ledgerId: 13,
    payRec: 'Rec',
    quantity: 1,
    rate: 500,
    sgstAmount: 0,
    cgstAmount: 0,
  }),
];
const extraTotals = purchaseTotalsOf('trade', extraHeader, extraLines);
same(
  [extraTotals.total, extraTotals.discount, extraTotals.tdsReceivable, extraTotals.grandTotal],
  [11300, 100, 50, 11050],
);
const extraPosting = purchasePostingOf('trade', 'bill', extraHeader, extraLines, {
  tax: { ...tax, discount: 90 },
  partyName: 'XYZ AIRLINES',
});
same(
  extraPosting.details.map((line) => [NAMES[line.ledgerId] || NAMES_MORE[line.ledgerId], line.dc, line.amount]),
  [
    ['FREIGHT EXPENSE', 'Dr', 10000],
    ['INCENTIVE INCOME', 'Cr', 500],
    ['INPUT SGST', 'Dr', 900],
    ['INPUT CGST', 'Dr', 900],
    ['TDS PAYABLE', 'Cr', 200],
    ['TDS RECEIVABLE', 'Dr', 50],
    ['DISCOUNT RECEIVED', 'Cr', 100],
    ['XYZ AIRLINES', 'Cr', 11050],
  ],
);
same(balanced(extraPosting.details), true);
same(extraPosting.details[5].remarks, 'TDS receivable @10% - XYZ AIRLINES');
same(problem({ discount: 11800 }, [tradeLine()]), 'Discount should be less than the Total');
same(problem({ tdsReceivable: { amount: 50 } }, [tradeLine()]), 'TDS Receivable: select Account');
same(problem({ discount: 100, tdsReceivable: { ledgerId: 22, amount: 50 } }, [tradeLine()]), null);
same(
  [
    creditHeaderOf().discount,
    creditHeaderOf().tdsReceivable.amount,
    cleanPurchaseHeader('nontrade', 'bill', { ...header(), discount: 100 }).discount,
  ],
  [0, 0, 0],
  'Discount and TDS Receivable belong to the Trade Invoice only',
);

// ---- a bill wholly in one foreign currency keeps that currency on the vendor's line (for an Outward remittance)
const usdLine = tradeLine({ currency: 'USD', exRate: 80, quantity: 10, rate: 12.5, sgstAmount: 0, cgstAmount: 0 });
const usdBill = purchasePostingOf('trade', 'bill', header(), [usdLine, usdLine], { tax, partyName: 'XYZ' });
same(
  [
    usdBill.details.at(-1).amount,
    usdBill.details.at(-1).currency,
    usdBill.details.at(-1).roe,
    usdBill.details.at(-1).amountFcy,
  ],
  [20000, 'USD', 80, 250],
);
same(
  Object.keys(
    purchasePostingOf('trade', 'bill', header(), [usdLine, tradeLine()], { tax, partyName: 'XYZ' }).details.at(-1),
  ).includes('currency'),
  false,
  'mixed currencies: no FC on the vendor line',
);

// ---- reverse charge: the vendor is paid without the GST, the tax is input credit and liability
const reverse = purchasePostingOf('tradercm', 'bill', header(), [tradeLine()], { tax, partyName: 'XYZ' });
same(sidesOf(reverse.details), [
  ['FREIGHT EXPENSE', 'Dr', 10000],
  ['RCM INPUT', 'Dr', 1800],
  ['RCM PAYABLE', 'Cr', 1800],
  ['XYZ AIRLINES', 'Cr', 10000],
]);
same([reverse.totals.total, reverse.totals.gst, balanced(reverse.details)], [10000, 1800, true]);

// ---- Non Trade Invoice: ledger-wise, GST with its accounts
const nonTradeLine = (extra) =>
  cleanPurchaseLine('nontrade', 'bill', {
    itemName: 'OFFICE RENT',
    ledgerId: 14,
    sac: '997212',
    quantity: 1,
    rate: 50000,
    sgstRate: 9,
    sgstAmount: 4500,
    sgstLedgerId: 51,
    cgstRate: 9,
    cgstAmount: 4500,
    cgstLedgerId: 52,
    ...extra,
  });
same(purchaseLineProblem('nontrade', nonTradeLine({ ledgerId: '' })), 'Select Account Name');
same(purchaseLineProblem('nontrade', nonTradeLine({ sgstLedgerId: '' })), 'Select SGST (Input) Account');
same(purchaseLineProblem('nontrade', nonTradeLine({ docketNo: '' })), null, 'a Non Trade line needs no docket');
const rent = purchasePostingOf(
  'nontrade',
  'bill',
  cleanPurchaseHeader('nontrade', 'bill', {
    ...header(),
    tds: [{ ledgerId: 21, onAmount: 50000, rate: 10, amount: 5000 }],
  }),
  [nonTradeLine()],
  { tax, partyName: 'LANDLORD' },
);
same(sidesOf(rent.details), [
  ['RENT', 'Dr', 50000],
  ['INPUT SGST', 'Dr', 4500],
  ['INPUT CGST', 'Dr', 4500],
  ['TDS PAYABLE', 'Cr', 5000],
  ['XYZ AIRLINES', 'Cr', 54000],
]);
const reverseLine = cleanPurchaseLine('nontradercm', 'bill', {
  ...nonTradeLine(),
  sgstOutLedgerId: 61,
  cgstOutLedgerId: '',
});
same(purchaseLineProblem('nontradercm', reverseLine), 'Select CGST (Output) Account');
const reverseRent = purchasePostingOf('nontradercm', 'bill', header(), [{ ...reverseLine, cgstOutLedgerId: 62 }], {
  tax,
  partyName: 'LANDLORD',
});
same(sidesOf(reverseRent.details), [
  ['RENT', 'Dr', 50000],
  ['INPUT SGST', 'Dr', 4500],
  ['INPUT CGST', 'Dr', 4500],
  ['OUTPUT SGST', 'Cr', 4500],
  ['OUTPUT CGST', 'Cr', 4500],
  ['XYZ AIRLINES', 'Cr', 50000],
]);
same(balanced(reverseRent.details), true);

// ---- Credit Note
const creditHeader = (extra) =>
  cleanPurchaseHeader('trade', 'cn', {
    ...header(),
    invoiceNo: 'CN-9',
    previousVoucherId: 203,
    previousInvoiceNo: 'XYZ-55',
    previousInvoiceDate: '2026-12-09',
    performaNo: 'PF-1',
    dueDate: '2027-01-01',
    ...extra,
  });
const creditProblem = (extra, context) =>
  purchaseVoucherProblem('trade', 'cn', creditHeader(extra), [tradeLine()], {
    today: TODAY,
    party: creditor,
    previousLeft: 11800,
    ...context,
  });
same(creditHeader().dueDate, '', 'a credit note has no Due Date');
same(creditProblem({ previousVoucherId: '' }), 'Select Previous Invoice No');
same(creditProblem({ previousVoucherId: '', isWithoutPrevious: 1 }), null, '"without previous invoice" needs none');
same(creditProblem({}, { previousLeft: 11000 }), 'Credit Note total cannot be more than the Previous Invoice total');
same(creditProblem({}), null);
const credit = purchasePostingOf('trade', 'cn', creditHeader(), [tradeLine()], { tax, partyName: 'XYZ' });
same(sidesOf(credit.details), [
  ['FREIGHT EXPENSE', 'Cr', 10000],
  ['INPUT SGST', 'Cr', 900],
  ['INPUT CGST', 'Cr', 900],
  ['XYZ AIRLINES', 'Dr', 11800],
]);
same(credit.allocations, [{ ledgerId: 5, againstVoucherId: 203, refNo: 'XYZ-55', refType: 'AGAINST', amount: 11800 }]);
same(credit.details.at(-1).remarks, 'Credit note CN-9');
same(purchaseInfoOf('trade', 'cn', creditHeader(), [tradeLine()], credit.totals).againstVoucherId, 203);

console.log('Purchase screens rules: ' + checks + ' checks pass');
