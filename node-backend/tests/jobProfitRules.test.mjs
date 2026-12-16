// The figures of the Job Profit report. Run: node tests/jobProfitRules.test.mjs
import assert from 'node:assert/strict';
import { JOB_PROFIT_COLUMNS, jobProfitOf, jobProfitRow } from '../src/modules/account/hub/reports/jobProfitRules.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};
const income = new Set([10, 11]);
const expense = new Set([20]);

check(
  'income is credit less debit of the income accounts, expense debit less credit of the expense accounts',
  jobProfitOf(
    [
      { groupId: 10, dc: 'Cr', total: 10000 },
      { groupId: 11, dc: 'Cr', total: 500 },
      { groupId: 10, dc: 'Dr', total: 500 },
      { groupId: 20, dc: 'Dr', total: 7000.555 },
      { groupId: 20, dc: 'Cr', total: 1000 },
      { groupId: 99, dc: 'Dr', total: 99999 },
    ],
    income,
    expense,
  ),
  { income: 10000, expense: 6000.56, profit: 3999.44, margin: 40 },
);
check(
  'a job that only cost money has a loss and no margin',
  jobProfitOf([{ groupId: 20, dc: 'Dr', total: 250 }], income, expense),
  {
    income: 0,
    expense: 250,
    profit: -250,
    margin: '',
  },
);
check('a job with no income or expense line', jobProfitOf([], income, expense), {
  income: 0,
  expense: 0,
  profit: 0,
  margin: '',
});
check(
  'the margin is kept to one decimal',
  jobProfitOf(
    [
      { groupId: 10, dc: 'Cr', total: 3 },
      { groupId: 20, dc: 'Dr', total: 2 },
    ],
    income,
    expense,
  ).margin,
  33.3,
);
check(
  'a line of the report: an open job',
  jobProfitRow(
    { jobNo: 'DEL/AE/1', firstDate: '2026-11-01T00:00:00', lastDate: '2026-12-05', vouchers: '3' },
    { income: 1, expense: 0, profit: 1, margin: 100 },
    undefined,
  ),
  {
    jobNo: 'DEL/AE/1',
    firstDate: '2026-11-01',
    lastDate: '2026-12-05',
    vouchers: 3,
    income: 1,
    expense: 0,
    profit: 1,
    margin: 100,
    status: 'Open',
    closedOn: '',
  },
);
check(
  'a closed job shows when it was closed',
  jobProfitRow({ jobNo: 'A' }, {}, { closedOn: '2026-12-14' }).closedOn +
    '/' +
    jobProfitRow({ jobNo: 'A' }, {}, { closedOn: '2026-12-14' }).status,
  '2026-12-14/Closed',
);
check(
  'the columns of the report',
  JOB_PROFIT_COLUMNS.map((column) => column[1]).join(' | '),
  'Docket No | First Voucher | Last Voucher | Vouchers | Income | Expense | Profit | Margin % | Status | Closed Date',
);

console.log('Job Profit rules: ' + passed + ' checks pass');
