// Rules of the Expense List screen (Accounts > Purchase > Expense List) that need no database: what Add and Save ask
// for, the totals, and what the voucher posts.
// Run: node tests/expenseListRules.test.mjs
import assert from 'node:assert/strict';
import {
  cleanExpenseHeader,
  cleanExpenseLine,
  expenseLineProblem,
  expensePostingOf,
  expenseTotalsOf,
  expenseVoucherProblem,
} from '../src/modules/account/hub/expense-list/expenseListRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const TODAY = '2026-12-13';
const header = (extra) =>
  cleanExpenseHeader({
    branchCode: 'del',
    division: 'ae',
    date: '2026-12-10',
    mode: 'Cash',
    bookLedgerId: 2,
    narration: 'Airport expenses',
    ...extra,
  });
const line = (extra) =>
  cleanExpenseLine({
    chargeName: 'AIRLINE DO FEE',
    ledgerId: 12,
    quantity: 2,
    rate: 250.5,
    docketNo: 'DEL/AI/77',
    ...extra,
  });
const problem = (headerExtra, lines, bookKind = 'cash') =>
  expenseVoucherProblem(header(headerExtra), lines, { today: TODAY, bookKind });

// ---- a line
same(line().amount, 501, 'Amount = Qty x Rate');
same(line({ rate: 10.1234 }).rate, 10.123, 'Rate keeps three decimals');
same(expenseLineProblem(line({ chargeName: '' })), 'Select Charge');
same(expenseLineProblem(line({ ledgerId: '' })), 'Charge AIRLINE DO FEE has no Expense Head - set it in GST Charges');
same(expenseLineProblem(line({ quantity: 0 })), 'Enter Qty');
same(expenseLineProblem(line({ rate: '' })), 'Enter Rate');
same(expenseLineProblem(line({ remarks: 'x'.repeat(101) })), 'Remarks can be at most 100 characters');
same(expenseLineProblem(line({ docketNo: ' ' })), 'Select Docket No');
same(expenseLineProblem(line({ category: 'Nonsense' })), null);
same(line({ category: 'Nonsense' }).category, 'Company');

// ---- Save, in the order of the boxes
same(problem({ date: '2026-02-30' }, [line()]), 'Enter Date');
same(problem({ date: '2026-12-14' }, [line()]), 'Date cannot be after today');
same(problem({ division: '' }, [line()]), 'Select Branch');
same(problem({ mode: '' }, [line()]), 'Select Cash / Bank / Journal');
same(problem({ bookLedgerId: '' }, [line()]), 'Select Book');
same(problem({ mode: 'Journal', bookLedgerId: '' }, [line()], 'other'), 'Select Account (Cr.)');
same(problem({}, [line()], 'bank'), 'Select a Cash book - this Book is not under Cash-in-Hand');
same(problem({ mode: 'Bank' }, [line()], 'cash'), 'Select a Bank book - this Book is not under Bank Accounts');
same(
  problem({ mode: 'Journal' }, [line()], 'bank'),
  'A Journal is not paid out of a cash or bank book - select Cash or Bank',
);
same(problem({ mode: 'Bank', chqNo: '1'.repeat(31) }, [line()], 'bank'), 'Chq/DD No can be at most 30 characters');
same(problem({}, []), 'Nothing to save');
same(problem({}, [line(), line({ rate: 0 })]), 'Line 2: Enter Rate');
same(problem({}, [line({ ledgerId: 2 })]), 'Line 1: the charge is booked to the Book itself');
same(problem({ tdsAmount: 10 }, [line()]), 'Select TDS Account');
same(problem({ tdsAmount: 501, tdsLedgerId: 21 }, [line()]), 'TDS Amount should be less than the Total');
same(problem({ payTo: 'p'.repeat(51) }, [line()]), 'Pay To can be at most 50 characters');
same(problem({ narration: '' }, [line()]), 'Enter Narration');
same(problem({ verifiedBy: 'v'.repeat(31) }, [line()]), 'Verified By can be at most 30 characters');
same(problem({ verifiedDate: '2026-12-14' }, [line()]), 'On Date cannot be after today');
same(problem({}, [line()]), null);
same(problem({ mode: 'Journal' }, [line()], 'other'), null);

// ---- the receipts of a line: numbered, not dated after today, adding up to its Amount
const receipts = (rows) => [line({ receipts: rows })];
same(
  line({
    receipts: [
      { receiptNo: 'R1', amount: 0 },
      { receiptNo: ' R2 ', receiptDate: '2026-12-09', amount: '501' },
    ],
  }).receipts,
  [{ receiptNo: 'R2', receiptDate: '2026-12-09', amount: 501 }],
);
same(problem({}, receipts([{ amount: 501 }])), 'Line 1: enter the Receipt No of every receipt');
same(
  problem({}, receipts([{ receiptNo: 'R1', receiptDate: '2026-12-14', amount: 501 }])),
  'Line 1: Receipt Date cannot be after today',
);
same(
  problem(
    {},
    receipts([
      { receiptNo: 'R1', amount: 300 },
      { receiptNo: 'R2', amount: 200 },
    ]),
  ),
  'Line 1: the receipts should add up to the Amount (501.00)',
);
same(
  problem(
    {},
    receipts([
      { receiptNo: 'R1', amount: 300 },
      { receiptNo: 'R2', amount: 201 },
    ]),
  ),
  null,
);

// ---- cheque details belong to a bank payment only
same(
  [
    header({ chqKind: 'NEFT', chqNo: 'N1', chqDate: '2026-12-10' }).chqNo,
    header({ mode: 'Bank', chqKind: 'NEFT', chqNo: 'N1', chqDate: '2026-12-10' }).chqNo,
  ],
  ['', 'N1'],
);

// ---- totals and posting
const paid = header({
  mode: 'Bank',
  bookLedgerId: 1,
  chqKind: 'Cheque',
  chqNo: '000123',
  chqDate: '2026-12-10',
  tdsLedgerId: 21,
  tdsAmount: 10,
  payTo: 'Ramesh',
  costCentreId: 4,
});
const lines = [
  line({ remarks: 'DO charges', receiptNo: 'R-9' }),
  line({ chargeName: 'PARKING', ledgerId: 13, quantity: 1, rate: 100, docketNo: 'DEL/AI/78', costCentreId: 7 }),
];
same(expenseTotalsOf(paid, lines), { total: 601, tds: 10, paid: 591 });
const posting = expensePostingOf(paid, lines);
same(posting.details, [
  {
    ledgerId: 12,
    dc: 'Dr',
    amount: 501,
    remarks: 'AIRLINE DO FEE Docket DEL/AI/77 Rcpt R-9 DO charges',
    costCentreId: 4,
  },
  { ledgerId: 13, dc: 'Dr', amount: 100, remarks: 'PARKING Docket DEL/AI/78', costCentreId: 7 },
  { ledgerId: 21, dc: 'Cr', amount: 10, remarks: 'TDS' },
  { ledgerId: 1, dc: 'Cr', amount: 591, remarks: 'Paid to Ramesh - Cheque 000123', costCentreId: 4 },
]);
same([posting.jobNo, posting.refNo], ['DEL/AI/77', '000123']);
same(expensePostingOf(header(), [line()]).details.at(-1), {
  ledgerId: 2,
  dc: 'Cr',
  amount: 501,
  remarks: 'Expense List',
  costCentreId: null,
});

console.log('Expense List rules: ' + checks + ' checks pass');
