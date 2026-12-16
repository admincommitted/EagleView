// Rules of Cheque Book Management that need no database: the boxes of a new cheque book, the leaves of a book, the
// status of a leaf, which leaves a search keeps and when a leaf may be cancelled.
// Run: node tests/chequeLeafRules.test.mjs
import assert from 'node:assert/strict';
import {
  bookRangeOf,
  booksOverlap,
  cancelProblem,
  chequeKeyOf,
  chequeQueryProblem,
  cleanChequeQuery,
  cleanNewBook,
  keepsCheque,
  leafKey,
  leafStatusOf,
  leavesOf,
  newBookProblem,
  uncancelProblem,
} from '../src/modules/account/hub/cheque-books/chequeLeafRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};

// ---- a cheque no as the number it is
same(['000123', '123', '000 123', '00-0123', '0000', 'NEFT-9', 'UTR123', 'CHQ000126', '', null].map(leafKey), [
  '123',
  '123',
  '123',
  '123',
  '0',
  '',
  '',
  '',
  '',
  '',
]);

// ---- Add New Cheque(s)
const book = (changes) =>
  cleanNewBook({
    bankLedgerId: '101',
    receivedDate: '10/12/2026',
    branchCode: 'del',
    chequeNo: ' 000751 ',
    count: '50',
    ...changes,
  });
same(book({}), { bankLedgerId: 101, receivedDate: '2026-12-10', branchCode: 'DEL', chequeNo: '000751', count: '50' });
same(newBookProblem(book({})), null);
same(
  newBookProblem(cleanNewBook({})),
  'Please Select Bank Name, Please Enter Received Date, Please Select Branch Name, Please Enter Cheque No, Please Enter Number of Cheques',
  'every box still missing is named',
);
same(
  newBookProblem(book({ receivedDate: '31-11-2026', count: '' })),
  'Please Enter Received Date, Please Enter Number of Cheques',
);
same(newBookProblem(book({ chequeNo: 'AB751' })), 'Cheque No takes digits only, up to 16');
same(newBookProblem(book({ chequeNo: '12345678901234567' })), 'Cheque No takes digits only, up to 16');
same(
  ['0', '1000', '5.5', '-3', 'x'].map((count) => newBookProblem(book({ count }))),
  Array(5).fill('Number of Cheques is 1 to 999'),
);
same([newBookProblem(book({ count: '1' })), newBookProblem(book({ count: '999' }))], [null, null]);
same(
  newBookProblem(book({ chequeNo: '9999999999999990', count: '11' })),
  'The last cheque no of the book would be longer than 16 digits',
);
same(newBookProblem(book({ chequeNo: '9999999999999990', count: '10' })), null);
same(bookRangeOf('000751', '50'), { fromNo: '000751', toNo: '000800' }, 'the last leaf keeps the zeros of the first');
same(bookRangeOf('9998', 5), { fromNo: '9998', toNo: '10002' });
same(bookRangeOf('0000000000000001', 999), { fromNo: '0000000000000001', toNo: '0000000000000999' });
same(bookRangeOf('9007199254740993', 2).toNo, '9007199254740994', 'a 16-digit cheque no is counted exactly');
same(bookRangeOf('000751', 1), { fromNo: '000751', toNo: '000751' });

const range = (fromNo, toNo) => ({ fromNo, toNo });
same(
  [
    booksOverlap(range('000751', '000800'), range('800', '850')),
    booksOverlap(range('000751', '000800'), range('000801', '000850')),
    booksOverlap(range('10', '20'), range('12', '15')),
    booksOverlap(range('A1', 'A9'), range('1', '9')),
  ],
  [true, false, true, false],
);

// ---- the leaves of a book
same(leavesOf(range('000798', '000801')), {
  leaves: [
    { chequeNo: '000798', key: '798' },
    { chequeNo: '000799', key: '799' },
    { chequeNo: '000800', key: '800' },
    { chequeNo: '000801', key: '801' },
  ],
  isCut: false,
});
same(
  leavesOf(range('98', '101')).leaves.map((leaf) => leaf.chequeNo),
  ['98', '99', '100', '101'],
);
same(((walk) => [walk.leaves.length, walk.leaves[2].chequeNo, walk.isCut])(leavesOf(range('1', '5000'), 3)), [
  3,
  '3',
  true,
]);
same(leavesOf(range('1', '3'), 3).isCut, false);
same(
  [leavesOf(range('9', '3')), leavesOf(range('', '10')), leavesOf(range('X1', 'X9'))],
  Array(3).fill({ leaves: [], isCut: false }),
  'a book whose boxes are no cheque numbers has no leaves',
);

// ---- the status of a leaf
same(
  [
    leafStatusOf({ payment: { payBy: 'CHQ-DD' }, isCancelled: false }),
    leafStatusOf({ payment: { payBy: 'PDC' }, isCancelled: false }),
    leafStatusOf({ payment: { payBy: '' }, isCancelled: true }),
    leafStatusOf({ payment: null, isCancelled: true }),
    leafStatusOf({ payment: null, isCancelled: false }),
  ],
  ['Issued', 'PDC', 'Issued', 'Cancelled', 'Not Issued'],
);
same(
  [
    chequeKeyOf({ refNo: '000755' }, undefined),
    chequeKeyOf({ refNo: 'NEFT-755' }, undefined),
    chequeKeyOf({ refNo: '000755' }, { payBy: 'CHQ-DD', chqNo: '000752' }),
    chequeKeyOf({ refNo: '' }, { payBy: 'PDC', chqNo: '753' }),
    chequeKeyOf({ refNo: '000755' }, { payBy: 'NEFT', chqNo: '000754' }),
    chequeKeyOf({ refNo: '000755' }, { payBy: 'Online', chqNo: '' }),
  ],
  ['755', '', '752', '753', '', ''],
  'a number typed with NEFT or Online is no cheque',
);

// ---- Query
same(cleanChequeQuery(undefined), {
  status: 'Issued',
  dateKind: 'Issue Date',
  from: '',
  to: '',
  bankLedgerId: 0,
  partyLedgerId: 0,
  payTo: '',
  chequeNo: '',
  amount: null,
});
same(
  cleanChequeQuery({
    status: 'PDC',
    dateKind: 'Received Date',
    from: '01/12/2026',
    to: '2026-12-31',
    bankLedgerId: '101',
    partyLedgerId: '104',
    payTo: ' xyz cargo ',
    chequeNo: '000 752',
    amount: '5,000.004',
  }),
  {
    status: 'PDC',
    dateKind: 'Received Date',
    from: '2026-12-01',
    to: '2026-12-31',
    bankLedgerId: 101,
    partyLedgerId: 104,
    payTo: 'XYZ CARGO',
    chequeNo: '000752',
    amount: 5000,
  },
);
same(
  [cleanChequeQuery({ status: 'x', dateKind: 'y' }).status, cleanChequeQuery({ status: 'x', dateKind: 'y' }).dateKind],
  ['Issued', 'Issue Date'],
);
same(
  [
    chequeQueryProblem(cleanChequeQuery({ from: '2026-12-31', to: '2026-12-01' })),
    chequeQueryProblem(cleanChequeQuery({ from: '2026-12-01' })),
  ],
  ['From date cannot be after To date', null],
);
const leaves = [
  {
    chequeNo: '000751',
    status: 'Not Issued',
    bankLedgerId: 101,
    partyLedgerId: 0,
    payTo: '',
    receivedDate: '2026-12-10',
    issueDate: '',
    amount: null,
  },
  {
    chequeNo: '000752',
    status: 'Issued',
    bankLedgerId: 101,
    partyLedgerId: 104,
    payTo: 'Xyz Cargo Pvt',
    receivedDate: '2026-12-10',
    issueDate: '2026-12-11',
    amount: 5000,
  },
  {
    chequeNo: '000753',
    status: 'PDC',
    bankLedgerId: 101,
    partyLedgerId: 103,
    payTo: '',
    receivedDate: '2026-12-10',
    issueDate: '2026-12-12',
    amount: 2500,
  },
  {
    chequeNo: '000100',
    status: 'Cancelled',
    bankLedgerId: 111,
    partyLedgerId: 0,
    payTo: '',
    receivedDate: '2026-11-01',
    issueDate: '',
    amount: null,
  },
];
const kept = (boxes) =>
  leaves.filter((leaf) => keepsCheque(leaf, cleanChequeQuery(boxes))).map((leaf) => leaf.chequeNo);
same(kept({}), ['000752'], 'the search starts on Issued');
same(kept({ status: 'All' }), ['000751', '000752', '000753', '000100']);
same(
  [kept({ status: 'Not Issued' }), kept({ status: 'Cancelled' }), kept({ status: 'PDC' })],
  [['000751'], ['000100'], ['000753']],
);
same(kept({ status: 'All', from: '2026-12-12' }), ['000753'], 'with a date, a leaf without an Issue Date is left out');
same(kept({ status: 'All', to: '2026-12-11' }), ['000752']);
same(kept({ status: 'All', dateKind: 'Received Date', from: '2026-12-01', to: '2026-12-31' }), [
  '000751',
  '000752',
  '000753',
]);
same(kept({ status: 'All', dateKind: 'Received Date', to: '2026-11-30' }), ['000100']);
same(kept({ status: 'All', bankLedgerId: 111 }), ['000100']);
same(kept({ status: 'All', partyLedgerId: 103 }), ['000753']);
same(kept({ status: 'All', payTo: 'cargo' }), ['000752']);
same(kept({ status: 'All', chequeNo: '75' }), ['000751', '000752', '000753']);
same(kept({ status: 'All', chequeNo: '0007 53' }), ['000753']);
same(kept({ status: 'All', amount: '2500' }), ['000753']);
same(kept({ status: 'All', amount: '0' }), [], 'an amount asks for issued leaves only');

// ---- Cancel Cheque / Un-Cancel Cheque
same(cancelProblem(null, 'Torn'), 'Please Select Cheque');
same(
  [cancelProblem(leaves[1], 'Torn'), cancelProblem(leaves[2], 'Torn'), cancelProblem(leaves[3], 'Torn')],
  Array(3).fill('Please Select Valid (Un-Cancel) Cheque'),
);
same(
  [cancelProblem(leaves[0], ''), cancelProblem(leaves[0], ' . '), cancelProblem(leaves[0], undefined)],
  Array(3).fill('Please Enter Remarks'),
);
same(
  [
    cancelProblem(leaves[0], 'x'.repeat(71)),
    cancelProblem(leaves[0], 'x'.repeat(70)),
    cancelProblem(leaves[0], 'Torn'),
  ],
  ['Remarks take 70 letters', null, null],
);
same(uncancelProblem(null), 'Please Select Cheque');
same(
  [uncancelProblem(leaves[0]), uncancelProblem(leaves[1]), uncancelProblem(leaves[2]), uncancelProblem(leaves[3])],
  [
    'Please Select Valid (Cancel) Cheque',
    'Please Select Valid (Cancel) Cheque',
    'Please Select Valid (Cancel) Cheque',
    null,
  ],
);

console.log('Cheque Book Management rules: ' + checks + ' checks pass');
