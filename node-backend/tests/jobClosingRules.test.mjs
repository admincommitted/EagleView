// Rules of Job Closing that need no database: the boxes of the search and of a Closed / Open, what stops them, and
// a job as the list shows it.
// Run: node tests/jobClosingRules.test.mjs
import assert from 'node:assert/strict';
import {
  cleanJobChange,
  cleanJobQuery,
  jobChangeProblem,
  jobQueryProblem,
  jobRowOf,
  keepsJob,
} from '../src/modules/account/hub/job-closing/jobClosingRules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};

// ---- the boxes of the search
const query = (changes) =>
  cleanJobQuery({
    scope: 'Division',
    branchCode: 'del',
    division: 'ae',
    partyType: 'Shipper',
    partyLedgerId: '103',
    from: '01/11/2026',
    to: '2026-11-30',
    status: 'Open',
    docket: ' del/ae ',
    ...changes,
  });
same(query({}), {
  scope: 'Division',
  branchCode: 'DEL',
  division: 'AE',
  partyLedgerId: 103,
  from: '2026-11-01',
  to: '2026-11-30',
  status: 'Open',
  docket: 'DEL/AE',
});
same(
  ((cleaned) => [cleaned.branchCode, cleaned.division])(query({ scope: 'Company' })),
  ['', ''],
  'Company asks for no branch',
);
same(((cleaned) => [cleaned.branchCode, cleaned.division])(query({ scope: 'Branch' })), ['DEL', '']);
same(query({ partyType: '' }).partyLedgerId, 0, 'a party counts only with its Party Type');
same(cleanJobQuery(undefined), {
  scope: '',
  branchCode: '',
  division: '',
  partyLedgerId: 0,
  from: '',
  to: '',
  status: '',
  docket: '',
});
same(jobQueryProblem(query({})), null);
same(jobQueryProblem(query({ scope: '' })), 'Please Select Scope');
same(jobQueryProblem(query({ scope: 'Branch', branchCode: '' })), 'Please Select relevant Branch/Division.');
same(jobQueryProblem(query({ division: '' })), 'Please Select relevant Branch/Division.');
same(jobQueryProblem(query({ scope: 'Company', branchCode: '', division: '' })), null);
same(jobQueryProblem(query({ status: 'x' })), 'Please Select status');
same(jobQueryProblem(query({ from: '2026-12-01' })), 'Date From cannot be after Date To');
same(
  [jobQueryProblem(query({ from: '', to: '' })), jobQueryProblem(query({ to: '' }))],
  [null, null],
  'an empty date asks nothing',
);
same(
  [
    keepsJob({ isClosed: true }, { status: 'Close' }),
    keepsJob({ isClosed: false }, { status: 'Close' }),
    keepsJob({ isClosed: false }, { status: 'Open' }),
    keepsJob({ isClosed: true }, { status: 'Open' }),
    keepsJob({ isClosed: true }, { status: 'All' }),
  ],
  [true, false, true, false, true],
);

// ---- Closed / Open
same(
  cleanJobChange({ jobNos: [' del/ae/101 ', 'DEL/AE/101', '', null, 'del/ai/7'], remarks: '  Final bill raised ' }),
  { jobNos: ['DEL/AE/101', 'DEL/AI/7'], remarks: 'Final bill raised' },
);
same(cleanJobChange(undefined), { jobNos: [], remarks: '' });
same(jobChangeProblem({ jobNos: [], remarks: '' }), 'Please Enter Remarks.', 'the remark is asked for first');
same(jobChangeProblem({ jobNos: [], remarks: 'Done' }), 'Please Select at least one record');
same(
  [
    jobChangeProblem({ jobNos: ['A'], remarks: 'r'.repeat(301) }),
    jobChangeProblem({ jobNos: ['A'], remarks: 'r'.repeat(300) }),
  ],
  ['Remarks can be at most 300 characters', null],
);
same(
  jobChangeProblem({ jobNos: Array.from({ length: 2001 }, (unused, index) => 'J' + index), remarks: 'Done' }),
  'Tick at most 2000 jobs at a time',
);

// ---- a job as the list shows it
const job = {
  jobNo: 'DEL/AE/101',
  docketDate: '2026-11-01T00:00:00',
  branchCode: 'del',
  division: 'ae',
  invoices: '2',
  expenses: 1,
};
same(jobRowOf(job, undefined, 'ABC EXPORTS'), {
  jobNo: 'DEL/AE/101',
  docketDate: '2026-11-01',
  shipperName: 'ABC EXPORTS',
  isClosed: false,
  division: 'DEL / AE',
  remarks: '',
  actionBy: '',
  closedDate: '',
  invoices: 2,
  expenses: 1,
});
same(
  ((row) => [row.isClosed, row.remarks, row.actionBy, row.closedDate])(
    jobRowOf(
      job,
      {
        isActive: 1,
        remarks: 'Final bill raised',
        closedBy: 'RK',
        closedOn: '2026-12-14',
        openedBy: 'OLD',
        openRemarks: 'old',
      },
      '',
    ),
  ),
  [true, 'Final bill raised', 'RK', '2026-12-14'],
);
same(
  ((row) => [row.isClosed, row.remarks, row.actionBy, row.closedDate])(
    jobRowOf(
      job,
      {
        isActive: 0,
        remarks: 'Final bill raised',
        closedBy: 'RK',
        closedOn: '2026-12-14',
        openedBy: 'SM',
        openedOn: '2026-12-15',
        openRemarks: 'One more bill',
      },
      '',
    ),
  ),
  [false, 'One more bill', 'SM', '2026-12-15'],
  'a job opened again shows who opened it',
);
same(
  ((row) => [row.isClosed, row.remarks, row.actionBy, row.closedDate])(
    jobRowOf(job, { isActive: 0, remarks: 'x', closedBy: 'RK', closedOn: '2026-12-14' }, ''),
  ),
  [false, '', '', ''],
  'a job opened on the older screen has no one noted',
);
same(jobRowOf({ jobNo: 'X', docketDate: null, branchCode: null, division: null }, undefined, '').division, '');

console.log('Job Closing rules: ' + checks + ' checks pass');
