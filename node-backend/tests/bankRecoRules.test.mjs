// Rules of Bank Reconciliation that need no database: the boxes of the search, which lines it keeps and the CSV of
// clear dates.
// Run: node tests/bankRecoRules.test.mjs
import assert from 'node:assert/strict';
import {
  CSV_COLUMNS,
  cleanRecoQuery,
  clearDateRows,
  isoDateOf,
  keepsRecoLine,
  matchClearDates,
  recoQueryProblem,
} from '../src/modules/account/hub/bank-reconciliation/bankRecoRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const refused = (work, message) => {
  checks += 1;
  assert.throws(work, { message });
};

same(['05-12-2026', '5/12/2026', '2026-12-05T10:00', '31-11-2026', 'soon', ''].map(isoDateOf), [
  '2026-12-05',
  '2026-12-05',
  '2026-12-05',
  '',
  '',
  '',
]);
same(
  ['05-Dec-2026', '5-dec-26', '05/12/26', '5 December 2026', '05-Foo-2026', '05-13-2026'].map(isoDateOf),
  ['2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', '', ''],
  'the ways Excel saves a date',
);

// ---- the boxes of the search
same(
  cleanRecoQuery({
    ledgerId: '101',
    from: '01/12/2026',
    to: '2026-12-31',
    status: 'Cleared',
    side: 'dr',
    condition: '>=',
    amount: '1,500.456',
  }),
  {
    ledgerId: 101,
    from: '2026-12-01',
    to: '2026-12-31',
    status: 'Cleared',
    side: 'DR',
    condition: '>=',
    amount: 1500.46,
  },
);
same(cleanRecoQuery({ status: 'x', side: 'both', condition: '<>', amount: '' }), {
  ledgerId: 0,
  from: '',
  to: '',
  status: 'All',
  side: 'CR',
  condition: '=',
  amount: null,
});
same(cleanRecoQuery(undefined).status, 'All');
const query = (changes) => cleanRecoQuery({ ledgerId: 101, from: '2026-12-01', to: '2026-12-31', ...changes });
same(recoQueryProblem(query({ ledgerId: '' })), 'Please Select Bank.');
same(recoQueryProblem(query({ from: '' })), 'Please Select From Date.');
same(recoQueryProblem(query({ to: 'x' })), 'Please Select To Date.');
same(
  recoQueryProblem(cleanRecoQuery({})),
  'Please Select Bank. Please Select From Date. Please Select To Date.',
  'every box still missing is named',
);
same(recoQueryProblem(query({ from: '2027-01-01' })), 'From Date cannot be after To Date');
same(recoQueryProblem(query({})), null);

// ---- which lines the grid keeps
const lines = [
  { id: 1, dc: 'Dr', amount: 5000, clearDate: '2026-12-03' },
  { id: 2, dc: 'Cr', amount: 1500, clearDate: null },
  { id: 3, dc: 'Cr', amount: 800.5, clearDate: '' },
  { id: 4, dc: 'Dr', amount: 1500, clearDate: '2026-12-10' },
];
const kept = (changes) => lines.filter((line) => keepsRecoLine(line, query(changes))).map((line) => line.id);
same(kept({}), [1, 2, 3, 4]);
same(kept({ status: 'Cleared' }), [1, 4]);
same(kept({ status: 'Un-Cleared' }), [2, 3]);
same(kept({ side: 'CR' }), [1, 2, 3, 4], 'CR / DR asks nothing until an amount is typed');
same(kept({ side: 'DR', condition: '>=' }), [1, 2, 3, 4]);
same(kept({ amount: 1500 }), [2], 'an amount alone is looked for on the CR side, as it is');
same(kept({ side: 'DR', amount: '1500' }), [4]);
same(kept({ side: 'CR', condition: '<=', amount: 1500 }), [2, 3], 'only the lines of the side picked');
same(kept({ side: 'DR', condition: '>=', amount: 1500 }), [1, 4]);
same(kept({ side: 'DR', condition: '>=', amount: 1500, status: 'Un-Cleared' }), []);
same(kept({ side: 'CR', condition: '=', amount: 0 }), [], 'an amount of 0 is an amount typed');

// ---- the CSV of clear dates
same(CSV_COLUMNS, [
  'BANKBOOKID',
  'BANKNAME',
  'CHEQUENO',
  'CHQAMOUNT',
  'CLEARDATE',
  'VoucherNo',
  'VoucherDate',
  'VMID',
  'TRID',
]);
refused(() => clearDateRows(''), 'The file is empty - use Sample CSV File for the layout');
refused(
  () => clearDateRows('Date,Narration\n01/12/2026,x'),
  'This is not the CSV of clear dates - use Sample CSV File for the layout',
);
refused(
  () => clearDateRows('BANKNAME,CLEARDATE\nHDFC,01/12/2026'),
  'This is not the CSV of clear dates - use Sample CSV File for the layout',
);
const csv = [
  '﻿' + CSV_COLUMNS.join(','),
  '101,"HDFC BANK, DELHI",000123,"1,500.00",05/12/2026,BA/DEL/AE/7,03/12/2026,71,902',
  '101,HDFC BANK,000124,800.50,,BA/DEL/AE/8,04/12/2026,72,903',
  '',
  '101,HDFC BANK,000125,5000,2026-12-06,"BA ""X""",01/12/2026,70,',
].join('\r\n');
const rows = clearDateRows(csv);
same(rows.length, 3);
same(rows[0], {
  rowNo: 2,
  bankBookId: 101,
  bankName: 'HDFC BANK, DELHI',
  chequeNo: '000123',
  amount: 1500,
  clearDateText: '05/12/2026',
  clearDate: '2026-12-05',
  voucherNo: 'BA/DEL/AE/7',
  voucherDate: '03/12/2026',
  voucherId: 71,
  lineId: 902,
});
same(
  [rows[1].clearDate, rows[2].clearDate, rows[2].voucherNo, rows[2].lineId, rows[2].rowNo],
  ['', '2026-12-06', 'BA "X"', 0, 4],
);
same(
  clearDateRows(CSV_COLUMNS.join(',') + "\n101,HDFC BANK,'000123,1500,05/12/2026,'BA/DEL/AE/7,'03/12/2026,'71,'902")[0],
  rows[0].bankName === 'HDFC BANK, DELHI' ? { ...rows[0], bankName: 'HDFC BANK' } : null,
  "the apostrophes iCAFFE's sample puts before a text cell are dropped",
);
same(
  clearDateRows('cleardate,chequeno\n07-12-2026,000126')[0].clearDate,
  '2026-12-07',
  'the columns are known by name, in any order and letter case',
);

// ---- a row finds its cheque by TRID, else by VMID and amount, else by cheque no and amount
const cheques = [
  { id: 902, voucherId: 71, chequeNo: '000123', amount: 1500, voucherNumber: 'BA/DEL/AE/7' },
  { id: 903, voucherId: 72, chequeNo: '000124', amount: 800.5, voucherNumber: 'BA/DEL/AE/8' },
  { id: 901, voucherId: 70, chequeNo: '000125', amount: 5000, voucherNumber: 'BA/DEL/AE/6' },
  { id: 904, voucherId: 73, chequeNo: 'CHQ-000126', amount: 250, voucherNumber: 'BA/DEL/AE/9' },
];
same(
  matchClearDates(rows, cheques, 101),
  {
    updates: [
      { id: 902, clearDate: '2026-12-05' },
      { id: 901, clearDate: '2026-12-06' },
    ],
    failed: [],
  },
  'a row without a clear date is left alone',
);
const row = (changes) => ({
  rowNo: 2,
  bankBookId: 0,
  bankName: '',
  chequeNo: '',
  amount: 0,
  clearDateText: '07/12/2026',
  clearDate: '2026-12-07',
  voucherNo: '',
  voucherDate: '',
  voucherId: 0,
  lineId: 0,
  ...changes,
});
same(
  matchClearDates([row({ chequeNo: 'chq 000126', amount: 250 })], cheques, 101).updates,
  [{ id: 904, clearDate: '2026-12-07' }],
  'a cheque no is found however it is punctuated',
);
same(
  matchClearDates([row({ chequeNo: '123', amount: 1500 })], cheques, 101).updates,
  [{ id: 902, clearDate: '2026-12-07' }],
  'Excel drops the zeros in front of a cheque no',
);
same(
  matchClearDates([row({ chequeNo: '000127' })], cheques, 101).failed.map((entry) => entry.reason),
  ['No cheque of this bank matches the row'],
);
same(matchClearDates([row({ voucherId: 72, amount: 800.5 })], cheques, 101).updates, [
  { id: 903, clearDate: '2026-12-07' },
]);
same(
  matchClearDates([row({ lineId: 902, amount: 1400 })], cheques, 101).failed.map((entry) => entry.reason),
  ['The amount differs from the cheque (1500.00)'],
);
same(
  matchClearDates([row({ lineId: 902, clearDateText: '32/12/2026', clearDate: '' })], cheques, 101).failed.map(
    (entry) => entry.reason,
  ),
  ['CLEARDATE is not a date (dd/mm/yyyy)'],
);
same(
  matchClearDates([row({ lineId: 902, bankBookId: 111 })], cheques, 101).failed.map((entry) => entry.reason),
  ['The row is of another bank'],
);
same(
  matchClearDates([row({ lineId: 902 }), row({ lineId: 902, rowNo: 3 })], cheques, 101).failed.map((entry) => [
    entry.rowNo,
    entry.reason,
  ]),
  [[3, 'No cheque of this bank matches the row']],
  'a cheque is cleared by one row only',
);

console.log('Bank Reconciliation rules: ' + checks + ' checks pass');
