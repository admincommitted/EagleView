// Rules of Inter Branch Transfer (bank, cash and journal) that need no database: the boxes of Raise and Accept, what stops a
// save, the lines of the two vouchers and the rows of the grids.
// Run: node tests/branchTransferRules.test.mjs
import assert from 'node:assert/strict';
import {
  cleanLines,
  linesOfJson,
  mirrorLines,
  netDebit,
  acceptBoxesOf,
  acceptLinesOf,
  acceptProblem,
  boxesOf,
  cleanAccept,
  cleanRaise,
  raiseBoxesOf,
  raiseLinesOf,
  raiseProblem,
  transferViewOf,
} from '../src/modules/account/hub/inter-branch/branchTransferRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};

// ---- Raise
const typed = {
  branchCode: 'del',
  division: 'ae',
  toBranch: ' bom ',
  date: '14/12/2026',
  fromLedgerId: '101',
  amount: '25,000.505',
  docType: 'CQ',
  docNo: '000751',
  docDate: '13-12-2026',
  docketNo: 'DEL/AE/101',
  narration: ' Funds to Mumbai ',
  verifiedBy: 'RK',
  verifiedOn: '2026-12-14',
};
const bank = (changes) => cleanRaise({ ...typed, ...changes }, 'bank');
same(bank({}), {
  lines: [],
  branchCode: 'DEL',
  division: 'AE',
  toBranch: 'BOM',
  date: '2026-12-14',
  fromLedgerId: 101,
  amount: 25000.51,
  docType: 'CQ',
  docNo: '000751',
  docDate: '2026-12-13',
  docDateTyped: '13-12-2026',
  docketNo: 'DEL/AE/101',
  narration: 'Funds to Mumbai',
  verifiedBy: 'RK',
  verifiedOn: '2026-12-14',
});
same(
  ((raise) => [raise.docType, raise.docNo, raise.docDate, raise.docDateTyped])(cleanRaise(typed, 'cash')),
  ['', '', '', ''],
  'a cash transfer has no DD / CQ, Document No or Document Dt',
);
same(bank({ docType: 'x' }).docType, 'DD');
same(raiseProblem(bank({}), 'bank'), null);
same(raiseProblem(bank({ date: '31/11/2026' }), 'bank'), 'Please enter valid Voucher Date');
same(raiseProblem(bank({ branchCode: '' }), 'bank'), 'Please select the Current Branch / Division');
same(raiseProblem(bank({ toBranch: '' }), 'bank'), 'Please select an Transfer To Branch / Division');
same(raiseProblem(bank({ toBranch: 'del' }), 'bank'), 'Cannot allow transfer to current Division itself.');
same(raiseProblem(bank({ fromLedgerId: '' }), 'bank'), 'Please select an Account Name.');
same(
  [
    raiseProblem(bank({ amount: '' }), 'bank'),
    raiseProblem(bank({ amount: '0' }), 'bank'),
    raiseProblem(bank({ amount: '-5' }), 'bank'),
  ],
  Array(3).fill('Please enter Amount.'),
);
same(raiseProblem(bank({ narration: '  ' }), 'bank'), 'Please enter Narration.');
same(
  [
    raiseProblem(bank({ narration: 'n'.repeat(301) }), 'bank'),
    raiseProblem(bank({ narration: 'n'.repeat(300) }), 'bank'),
  ],
  ['Narration can be at most 300 characters', null],
);
same(raiseProblem(bank({ verifiedBy: 'v'.repeat(16) }), 'bank'), 'Verified By can be at most 15 characters');
same(
  [
    raiseProblem(bank({ docNo: 'AB12' }), 'bank'),
    raiseProblem(bank({ docNo: '1'.repeat(16) }), 'bank'),
    raiseProblem(bank({ docNo: '' }), 'bank'),
  ],
  ['Document No takes digits only, up to 15', 'Document No takes digits only, up to 15', null],
);
same(
  [raiseProblem(bank({ docDate: '32/12/2026' }), 'bank'), raiseProblem(bank({ docDate: '' }), 'bank')],
  ['Please enter valid Cheque/DD Date', null],
);
same(
  raiseProblem(cleanRaise({ ...typed, docNo: 'AB', docDate: 'x', verifiedBy: '' }, 'cash'), 'cash'),
  null,
  'the document boxes of a cash transfer are not looked at',
);
same(raiseLinesOf(bank({}), 'bank', 900), [
  { ledgerId: 900, dc: 'Dr', amount: 25000.51, remarks: 'Inter branch to BOM' },
  { ledgerId: 101, dc: 'Cr', amount: 25000.51, remarks: 'Bank Transfer' },
]);
same(raiseLinesOf(cleanRaise(typed, 'cash'), 'cash', 900)[1].remarks, 'Cash Transfer');
same(raiseBoxesOf(bank({}), { modifiedBy: 'TESTER' }), {
  division: 'AE',
  docType: 'CQ',
  docDate: '2026-12-13',
  docketNo: 'DEL/AE/101',
  verifiedBy: 'RK',
  verifiedOn: '2026-12-14',
  modifiedBy: 'TESTER',
});
same(
  [boxesOf('{"division":"AE"}'), boxesOf(null), boxesOf('not json'), boxesOf('[1]').division],
  [{ division: 'AE' }, {}, {}, undefined],
);

// ---- Accept
const transfer = {
  id: 7,
  type: 'bank',
  status: 'Waiting',
  fromBranch: 'DEL',
  toBranch: 'bom',
  date: '2026-12-14',
  amount: 25000.51,
  fromLedgerId: 101,
  refNo: '000751',
  narration: 'Funds to Mumbai',
  raiseVoucherId: 501,
  raisedBy: 'RAISER',
  createdAt: '2026-12-14T05:00:00.000Z',
  raiseBoxes: JSON.stringify(raiseBoxesOf(bank({}), {})),
};
const accept = (changes) =>
  cleanAccept({
    branchCode: 'bom',
    division: 'ai',
    date: '15/12/2026',
    toLedgerId: '111',
    docketNo: '',
    narration: 'Received from Delhi',
    verifiedBy: 'SM',
    verifiedOn: '15-12-2026',
    ...changes,
  });
same(accept({}), {
  branchCode: 'BOM',
  division: 'AI',
  date: '2026-12-15',
  toLedgerId: 111,
  lines: [],
  docketNo: '',
  narration: 'Received from Delhi',
  verifiedBy: 'SM',
  verifiedOn: '2026-12-15',
});
same(acceptProblem(accept({}), transfer), null);
same(acceptProblem(accept({ date: '' }), transfer), 'Please enter valid Voucher Date');
same(
  acceptProblem(accept({}), null),
  'Please select an Transfer To Branch / Division',
  'no transfer picked from the pending list',
);
same(acceptProblem(accept({ branchCode: '' }), transfer), 'Please select the Current Branch / Division');
same(
  acceptProblem(accept({ branchCode: 'JAI' }), transfer),
  'This transfer was raised to branch BOM - accept it under that branch',
);
same(acceptProblem(accept({ toLedgerId: '' }), transfer), 'Please select an Account Name.');
same(
  acceptProblem(accept({ toLedgerId: 101 }), transfer),
  null,
  'two branches may keep their money in one account of the books',
);
same(acceptProblem(accept({ narration: '' }), transfer), 'Please enter Narration.');
same(
  [
    acceptProblem(accept({ narration: 'n'.repeat(101) }), transfer),
    acceptProblem(accept({ narration: 'n'.repeat(100) }), transfer),
  ],
  ['Narration can be at most 100 characters', null],
);
same(acceptProblem(accept({ verifiedBy: 'v'.repeat(16) }), transfer), 'Verified By can be at most 15 characters');
same(
  [acceptProblem(accept({ date: '13/12/2026' }), transfer), acceptProblem(accept({ date: '14/12/2026' }), transfer)],
  ['Date cannot be before the date the transfer was raised', null],
);
same(acceptLinesOf(transfer, accept({}), 901), [
  { ledgerId: 111, dc: 'Dr', amount: 25000.51, remarks: 'Bank Transfer' },
  { ledgerId: 901, dc: 'Cr', amount: 25000.51, remarks: 'Inter branch from DEL' },
]);

// ---- the grids
const names = {
  ledgers: new Map([
    [101, 'HDFC BANK'],
    [111, 'ICICI BANK'],
  ]),
  vouchers: new Map([
    [501, 'CN/DEL/AE/1'],
    [601, 'CN/BOM/AI/1'],
  ]),
};
let view = transferViewOf(transfer, names);
same([view.id, view.kind, view.status, view.accept], [7, 'bank', 'Waiting', null]);
same(view.raise, {
  voucherId: 501,
  voucherNumber: 'CN/DEL/AE/1',
  date: '2026-12-14',
  branchCode: 'DEL',
  division: 'AE',
  toBranch: 'BOM',
  fromLedgerId: 101,
  accountName: 'HDFC BANK',
  amount: 25000.51,
  debit: 0,
  credit: 25000.51,
  docType: 'CQ',
  docNo: '000751',
  docDate: '2026-12-13',
  docketNo: 'DEL/AE/101',
  narration: 'Funds to Mumbai',
  verifiedBy: 'RK',
  verifiedOn: '2026-12-14',
  enteredBy: 'RAISER',
  enteredOn: '2026-12-14',
  modifiedBy: '',
  modifiedOn: '',
});
view = transferViewOf(
  {
    ...transfer,
    status: 'Accepted',
    acceptVoucherId: 601,
    toLedgerId: 111,
    decidedBy: 'ACCEPTER',
    decidedAt: '2026-12-15T06:00:00.000Z',
    acceptBoxes: JSON.stringify(
      acceptBoxesOf(accept({}), { modifiedBy: 'SM', modifiedOn: '2026-12-16T01:00:00.000Z' }),
    ),
  },
  names,
);
same(view.accept, {
  voucherId: 601,
  voucherNumber: 'CN/BOM/AI/1',
  date: '2026-12-15',
  branchCode: 'BOM',
  division: 'AI',
  toLedgerId: 111,
  accountName: 'ICICI BANK',
  amount: 25000.51,
  debit: 25000.51,
  credit: 0,
  docketNo: '',
  narration: 'Received from Delhi',
  verifiedBy: 'SM',
  verifiedOn: '2026-12-15',
  enteredBy: 'ACCEPTER',
  enteredOn: '2026-12-15',
  modifiedBy: 'SM',
  modifiedOn: '2026-12-16',
});
// a transfer of the older screen has no boxes kept beside it
view = transferViewOf(
  {
    id: 3,
    type: 'cash',
    status: 'Accepted',
    fromBranch: 'DEL',
    toBranch: 'BOM',
    date: '2026-11-01',
    amount: 500,
    fromLedgerId: 102,
    toLedgerId: 111,
    raiseVoucherId: 9,
    acceptVoucherId: 10,
    decidedBy: 'OLD',
    decidedAt: '2026-11-03T04:00:00.000Z',
  },
  names,
);
same(
  [
    view.raise.division,
    view.raise.docType,
    view.raise.voucherNumber,
    view.accept.date,
    view.accept.narration,
    view.accept.enteredBy,
  ],
  ['', '', '', '2026-11-03', '', 'OLD'],
);

// ================= a journal transfer: lines of accounts in place of the one account
const typedLines = [
  { ledgerId: '103', dc: 'Cr', amount: '10,000', docketNo: ' DEL/AE/101 ' },
  { ledgerId: 12, dc: 'Dr', amount: 2500 },
  { ledgerId: '', dc: 'Dr', amount: 5 },
  { ledgerId: 11, dc: 'Dr', amount: 0 },
  null,
];
const lines = cleanLines(typedLines);
same(
  lines,
  [
    { ledgerId: 103, dc: 'Cr', amount: 10000, docketNo: 'DEL/AE/101' },
    { ledgerId: 12, dc: 'Dr', amount: 2500, docketNo: '' },
  ],
  'a line needs an account and an amount',
);
same(
  [
    netDebit(lines),
    netDebit(mirrorLines(lines)),
    netDebit([]),
    cleanLines('x'),
    linesOfJson('not json'),
    linesOfJson(JSON.stringify(typedLines)).length,
  ],
  [-7500, 7500, 0, [], [], 2],
);
same(
  mirrorLines(lines).map((line) => line.dc),
  ['Dr', 'Cr'],
);
const journal = (changes) =>
  cleanRaise({ ...typed, lines: typedLines, fromLedgerId: 999, amount: 1, ...changes }, 'journal');
same(
  ((raise) => [raise.lines.length, raise.fromLedgerId, raise.amount, raise.docType, raise.docNo])(journal({})),
  [2, 103, 7500, '', ''],
  'a journal transfer is as much as its lines come to',
);
same(raiseProblem(journal({}), 'journal'), null);
same(
  raiseProblem(journal({ lines: [], toBranch: '', narration: '' }), 'journal'),
  'Enter Data in Grid',
  'the grid is asked for first',
);
same(raiseProblem(journal({ date: '' }), 'journal'), 'Please enter valid Voucher Date');
same(raiseProblem(journal({ toBranch: '' }), 'journal'), 'Please select an Division.');
same(raiseProblem(journal({ toBranch: 'DEL' }), 'journal'), 'Cannot allow transfer to current Division itself.');
same(raiseProblem(journal({ narration: '' }), 'journal'), 'Please enter Narration.');
same(
  raiseProblem(
    journal({
      lines: [
        { ledgerId: 103, dc: 'Cr', amount: 500 },
        { ledgerId: 12, dc: 'Dr', amount: 500 },
      ],
    }),
    'journal',
  ),
  'The lines come to nil - nothing is left to transfer to the other branch',
);
same(raiseLinesOf(journal({}), 'journal', 900), [
  { ledgerId: 103, dc: 'Cr', amount: 10000, remarks: 'Docket DEL/AE/101' },
  { ledgerId: 12, dc: 'Dr', amount: 2500, remarks: 'Inter branch journal' },
  { ledgerId: 900, dc: 'Dr', amount: 7500, remarks: 'Inter branch to BOM' },
]);
same(raiseBoxesOf(journal({}), {}).lines, lines);
const journalTransfer = {
  id: 9,
  ibNo: 'IB/DEL/9',
  type: 'journal',
  status: 'Waiting',
  fromBranch: 'DEL',
  toBranch: 'BOM',
  date: '2026-12-14',
  amount: 7500,
  fromLedgerId: 103,
  toLines: JSON.stringify(mirrorLines(lines)),
  narration: 'Debtor moved to Mumbai',
  raiseVoucherId: 501,
  raiseBoxes: JSON.stringify(raiseBoxesOf(journal({}), {})),
};
const journalAccept = (changes) =>
  cleanAccept({
    branchCode: 'BOM',
    division: 'AI',
    date: '15/12/2026',
    narration: 'Debtor taken over',
    lines: mirrorLines(lines),
    ...changes,
  });
same(acceptProblem(journalAccept({}), journalTransfer), null);
same(acceptProblem(journalAccept({ lines: [] }), journalTransfer), 'Enter Data in Grid');
same(acceptProblem(journalAccept({ narration: '' }), journalTransfer), 'Please enter Narration.');
same(
  acceptProblem(journalAccept({ narration: 'n'.repeat(300) }), journalTransfer),
  null,
  'the narration of a journal accept takes 300',
);
same(
  acceptProblem(journalAccept({ lines: [{ ledgerId: 103, dc: 'Dr', amount: 7000 }] }), journalTransfer),
  'The lines must come to 7500.00 Dr in all, as the other branch raised',
);
same(
  acceptProblem(
    journalAccept({
      lines: [
        { ledgerId: 104, dc: 'Dr', amount: 8000 },
        { ledgerId: 107, dc: 'Cr', amount: 500 },
      ],
    }),
    journalTransfer,
  ),
  null,
  'other accounts may be used, as long as they come to the same',
);
same(acceptLinesOf(journalTransfer, journalAccept({}), 901), [
  { ledgerId: 103, dc: 'Dr', amount: 10000, remarks: 'Docket DEL/AE/101' },
  { ledgerId: 12, dc: 'Cr', amount: 2500, remarks: 'Inter branch journal' },
  { ledgerId: 901, dc: 'Cr', amount: 7500, remarks: 'Inter branch from DEL' },
]);
const journalNames = {
  ledgers: new Map([
    [103, 'ABC EXPORTS'],
    [12, 'FREIGHT EXPENSE'],
  ]),
  vouchers: new Map([
    [501, 'JN/DEL/AE/1'],
    [601, 'JN/BOM/AI/1'],
  ]),
};
view = transferViewOf(journalTransfer, journalNames);
same(
  [
    view.raise.accountName,
    view.raise.debit,
    view.raise.credit,
    view.raise.lines.map((line) => line.accountName + ' ' + line.dc + ' ' + line.amount),
    view.otherLines.map((line) => line.accountName + ' ' + line.dc),
    view.accept,
  ],
  [
    'ABC EXPORTS (+1 more)',
    2500,
    10000,
    ['ABC EXPORTS Cr 10000', 'FREIGHT EXPENSE Dr 2500'],
    ['ABC EXPORTS Dr', 'FREIGHT EXPENSE Cr'],
    null,
  ],
);
view = transferViewOf(
  {
    ...journalTransfer,
    status: 'Accepted',
    acceptVoucherId: 601,
    toLines: JSON.stringify([{ ledgerId: 103, dc: 'Dr', amount: 7500 }]),
    decidedAt: '2026-12-15T05:00:00.000Z',
  },
  journalNames,
);
same(
  [view.accept.accountName, view.accept.debit, view.accept.credit, view.otherLines.length],
  ['ABC EXPORTS', 7500, 0, 1],
);
// a journal transfer of the older screen: one account of its own, and the entries it asked the other branch to book
view = transferViewOf(
  {
    id: 4,
    type: 'journal',
    status: 'Waiting',
    fromBranch: 'DEL',
    toBranch: 'BOM',
    date: '2026-11-05',
    amount: 900,
    fromLedgerId: 12,
    toLines: JSON.stringify([{ ledgerId: 103, dc: 'Dr', amount: 900, remarks: null }]),
  },
  journalNames,
);
same(
  [view.raise.lines, view.otherLines.map((line) => line.accountName + ' ' + line.dc + ' ' + line.amount)],
  [[{ ledgerId: 12, dc: 'Cr', amount: 900, docketNo: '', accountName: 'FREIGHT EXPENSE' }], ['ABC EXPORTS Dr 900']],
);

console.log('Inter Branch Transfer (bank, cash and journal) rules: ' + checks + ' checks pass');
