// The jobs a GST invoice bills (the ones Job Closing is asked about before the invoice is saved).
// Run: node tests/invoiceJobs.test.mjs
import assert from 'node:assert/strict';
import { jobsOfInvoices } from '../src/modules/account/gst-invoice/shared/invoiceJobs.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};

check('an invoice bills its own job, in capitals', jobsOfInvoices({ jobNo: ' del/ae/101 ' }), ['DEL/AE/101']);
check('an invoice without a job bills none', jobsOfInvoices({ jobNo: '' }, { jobNo: null }, {}), []);
check(
  'a bulk invoice bills its dockets, not the job box',
  jobsOfInvoices({ bulk: true, jobNo: 'X/1', dockets: ['del/ae/1', ' DEL/AE/2 ', ''] }),
  ['DEL/AE/1', 'DEL/AE/2'],
);
check(
  'a saved bulk invoice keeps its dockets as JSON text',
  jobsOfInvoices({ bulk: 1, jobNo: null, dockets: '["DEL/AE/1","DEL/AE/3"]' }),
  ['DEL/AE/1', 'DEL/AE/3'],
);
check('dockets that cannot be read bill no job', jobsOfInvoices({ bulk: 1, dockets: '{oops' }, { bulk: 1 }), []);
check(
  'a saved invoice that is not bulk ignores its dockets',
  jobsOfInvoices({ bulk: 0, jobNo: 'A/1', dockets: '["B/2"]' }),
  ['A/1'],
);
check(
  'the invoice as it was and as it is now: every job once',
  jobsOfInvoices({ jobNo: 'A/1' }, { jobNo: 'a/1' }, { jobNo: 'B/2' }, null, undefined),
  ['A/1', 'B/2'],
);

console.log('Invoice jobs: ' + passed + ' checks pass');
