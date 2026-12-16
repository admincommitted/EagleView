// Rules of the TDS Schedule and Division Mapping screens (Accounts > Master) that need no database.
// Run: node tests/tdsDivisionRules.test.mjs
import assert from 'node:assert/strict';
import { tdsScheduleProblem, tdsScheduleValues } from '../src/modules/account/hub/tds-schedule/tdsScheduleRules.js';
import {
  divisionMappingProblem,
  mappingRowsOf,
  DIVISIONS,
} from '../src/modules/account/hub/division-mapping/divisionMappingRules.js';
const good = {
  cutOffAmount: '30000',
  rateHuf: '1',
  rate: '2',
  invoiceLimit: '30000',
  exemptionLimit: '100000',
  effectiveFrom: '2026-04-01',
  effectiveTo: '2027-03-31T00:00:00',
};
assert.equal(tdsScheduleProblem(good), null);
assert.deepEqual(tdsScheduleValues(good), [30000, 1, 2, 30000, 100000, '2026-04-01', '2027-03-31']);
const order = [
  'Cut Off Amt',
  'Rate (HUF)',
  'Rate (Other)',
  'Invoice Limit',
  'Max Limit',
  'Effective From',
  'Effective To',
];
Object.keys(good).forEach((key, index) =>
  assert.equal(tdsScheduleProblem({ ...good, [key]: '' }), 'Enter ' + order[index]),
);
assert.equal(tdsScheduleProblem({}), 'Enter Cut Off Amt');
assert.equal(tdsScheduleProblem({ ...good, exemptionLimit: 100 }), 'Max Limit cannot be less than Invoice Limit');
assert.equal(tdsScheduleProblem({ ...good, exemptionLimit: 30000 }), null);
assert.equal(tdsScheduleProblem({ ...good, rate: 101 }), 'Rate (Other) cannot be more than 100');
assert.equal(tdsScheduleProblem({ ...good, rateHuf: -1 }), 'Rate (HUF) must be a number, zero or more');
assert.equal(tdsScheduleProblem({ ...good, cutOffAmount: 'abc' }), 'Cut Off Amt must be a number, zero or more');
assert.equal(tdsScheduleProblem({ ...good, effectiveTo: '31/03/2027' }), 'Effective To must be a date');
assert.equal(tdsScheduleProblem({ ...good, cutOffAmount: 0, rateHuf: 0 }), null);
const mapping = { ledgerId: 11, email: 'accts@example.com', rows: [{ branchCode: 'DEL', division: 'AI' }] };
assert.equal(divisionMappingProblem(mapping), null);
assert.equal(divisionMappingProblem({ ...mapping, ledgerId: '' }), 'Enter Account Name');
assert.equal(divisionMappingProblem({ ...mapping, email: 'accts@' }), 'Email ID is not valid');
assert.equal(divisionMappingProblem({ ...mapping, email: 'a'.repeat(45) + '@x.com' }), 'Email ID is not valid');
assert.equal(divisionMappingProblem({ ...mapping, email: '' }), null);
assert.equal(divisionMappingProblem({ ...mapping, rows: [] }), 'Select at least one Branch / Division');
assert.equal(
  divisionMappingProblem({ ...mapping, rows: [{ branchCode: 'DEL', division: 'XX' }] }),
  'A selected Branch / Division is not valid',
);
assert.equal(
  divisionMappingProblem({ ...mapping, rows: [{ branchCode: ' ', division: 'AE' }] }),
  'A selected Branch / Division is not valid',
);
const rows = mappingRowsOf(
  [
    { code: 'JAI', name: 'JAIPUR' },
    { code: 'DEL', name: 'NEW DELHI' },
  ],
  [
    {
      branchCode: 'DEL',
      division: 'AI',
      ledgerId: 11,
      accountName: 'X',
      email: 'a@b.co',
      modifiedBy: 'u',
      updatedAt: 't',
    },
  ],
);
assert.deepEqual(
  rows.map((row) => row.branchName + ' ' + row.divisionName),
  [
    'JAIPUR Export Air',
    'JAIPUR Export Sea',
    'JAIPUR Import Air',
    'JAIPUR Import Sea',
    'NEW DELHI Export Air',
    'NEW DELHI Export Sea',
    'NEW DELHI Import Air',
    'NEW DELHI Import Sea',
  ],
);
assert.deepEqual(rows[6], {
  branchCode: 'DEL',
  branchName: 'NEW DELHI',
  division: 'AI',
  divisionName: 'Import Air',
  ledgerId: 11,
  accountName: 'X',
  email: 'a@b.co',
  modifiedBy: 'u',
  updatedAt: 't',
});
assert.equal(rows[0].ledgerId, null);
assert.equal(DIVISIONS.length, 4);
console.log('TDS Schedule and Division Mapping rules: 27 checks pass');
