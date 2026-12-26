// The SB2 Details checks iCAFFE makes before it saves the SB2 tab, and the two Items-form helpers taken from it
// (Arrange Desc, Rate from a typed Total FC).   node --test tests/exportSb2Checks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { netWeightProblem, sb2Problems } from '../../frontend/src/utils/exportSb2Checks.js';
import { arrangeItemDescription, manualPmvFill, rateForTotal } from '../../frontend/src/utils/exportItemForm.js';

const UNITS = new Set(['KGS', 'MTS', 'NOS']);
const said = (job, words) =>
  assert.ok(
    sb2Problems(job, { uqcCodes: UNITS }).some((problem) => words.test(problem)),
    `${words} not in: ${sb2Problems(job, { uqcCodes: UNITS }).join(' | ') || '(nothing)'}`,
  );
const fine = (job) => assert.deepEqual(sb2Problems(job, { uqcCodes: UNITS }), []);

test('packages need their unit, and the unit is a package code', () => {
  said({ autoField_14: '12' }, /Total Packages are given: enter their Unit/);
  said({ autoField_14: '1,250', pkgsUnit: ' ' }, /enter their Unit/);
  said({ autoField_14: '12', pkgsUnit: 'XYZ' }, /Package Unit "XYZ" is not a package code/);
  fine({ autoField_14: '12', pkgsUnit: 'ctn' });
  // no packages typed: nothing is asked, as on iCAFFE (0 and blank alike)
  fine({ autoField_14: '0' });
  fine({});
  // a unit alone is still checked
  said({ pkgsUnit: 'KGS' }, /not a package code/);
});

test('both weights need the weight unit, and the unit is a unit code', () => {
  said({ autoField_18: '10.5', autoField_19: '9' }, /enter the weight Unit/);
  said({ autoField_18: '10.5', autoField_19: '9', grWtUnit: 'KILO' }, /Weight Unit "KILO" is not a unit code/);
  fine({ autoField_18: '10.5', autoField_19: '9', grWtUnit: 'kgs' });
  // iCAFFE asks only when both weights are there
  fine({ autoField_18: '10.5' });
  fine({ autoField_19: '9' });
  // the unit master could not be read: the unit is taken as typed
  assert.deepEqual(sb2Problems({ autoField_18: '1', autoField_19: '1', grWtUnit: 'KILO' }, {}), []);
});

test('an AWB / BL number and its date go together', () => {
  said({ shipmentMode: 'AIR', autoField_23: '2026-12-26' }, /MAWB Date is given: enter the MAWB No/);
  said({ shipmentMode: 'AIR', autoField_22: '17612345675' }, /MAWB No is given: enter the MAWB Date/);
  said({ shipmentMode: 'AIR', autoField_25: '2026-12-26' }, /HAWB Date is given: enter the HAWB No/);
  said({ shipmentMode: 'AIR', autoField_24: 'H123' }, /HAWB No is given: enter the HAWB Date/);
  said({ shipmentMode: 'SEA', autoField_22: 'MAEU1234567' }, /MBL No is given: enter the MBL Date/);
  said({ shipmentMode: 'sea', autoField_24: 'HBL9' }, /HBL No is given: enter the HBL Date/);
  fine({
    shipmentMode: 'AIR',
    autoField_22: '17612345675',
    autoField_23: '2026-12-26',
    autoField_24: 'H123',
    autoField_25: '2026-12-26',
  });
  fine({ shipmentMode: 'AIR' });
  // a land job has no such pair on iCAFFE: its boxes are left alone
  fine({ shipmentMode: 'LAND', autoField_22: 'LWB1' });
});

test('problems come in screen order', () => {
  assert.deepEqual(
    sb2Problems(
      { shipmentMode: 'AIR', autoField_14: '5', autoField_18: '2', autoField_19: '1', autoField_22: '176' },
      { uqcCodes: UNITS },
    ).map((problem) => problem.split(':')[0]),
    ['Total Packages are given', 'Gross Wt. and Net Wt. are given', 'MAWB No is given'],
  );
});

test('Net Wt. above Gross Wt. is said while it is typed', () => {
  assert.equal(netWeightProblem({ autoField_18: '10', autoField_19: '10.001' }), 'Net Wt. is greater than Gross Wt.');
  assert.equal(netWeightProblem({ autoField_18: '', autoField_19: '5' }), 'Net Wt. is greater than Gross Wt.');
  assert.equal(netWeightProblem({ autoField_18: '10', autoField_19: '10' }), '');
  assert.equal(netWeightProblem({ autoField_18: '1,000', autoField_19: '999.5' }), '');
  assert.equal(netWeightProblem({}), '');
});

test('Arrange Desc: 120 characters for customs, the rest for the checklist', () => {
  const long = 'A'.repeat(118) + ' BCDEF GHI';
  assert.deepEqual(arrangeItemDescription(long), { desc: 'A'.repeat(118) + ' B', chkDesc: 'CDEF GHI' });
  assert.deepEqual(arrangeItemDescription('COTTON SHIRTS'), { desc: 'COTTON SHIRTS', chkDesc: '' });
  // a pasted text of several lines is one description
  assert.deepEqual(arrangeItemDescription('COTTON SHIRTS\r\n  MENS\nSIZE L '), {
    desc: 'COTTON SHIRTS MENS SIZE L',
    chkDesc: '',
  });
  assert.deepEqual(arrangeItemDescription(null), { desc: '', chkDesc: '' });
});

test('a typed Total FC gives the Rate, and qty x rate / per is that total again', () => {
  assert.equal(rateForTotal('1000', '4', '1'), '250');
  assert.equal(rateForTotal('1,000.50', '3', ''), String(1000.5 / 3));
  assert.equal(rateForTotal('100', '8', '10'), '125');
  for (const [total, qty, per] of [
    [10, 3, 1],
    [999.99, 7, 1],
    [1234.56, 1000, 100],
    [0.07, 13, 1],
    [250000.01, 2376, 12],
  ]) {
    const rate = Number(rateForTotal(total, qty, per));
    assert.equal(Number(((qty * rate) / per).toFixed(2)), total, `${total} / ${qty} per ${per}`);
  }
  // a quantity corrected on a line that has its total: the same sum, so the total stays and the rate moves
  assert.equal(rateForTotal('50.00', '4', '1'), '12.5');
  assert.equal(rateForTotal('8.00', '16', '10'), '5');
  // nothing to work from
  assert.equal(rateForTotal('100', '0', '1'), '');
  assert.equal(rateForTotal('', '5', '1'), '');
  assert.equal(rateForTotal('0', '5', '1'), '');
});

test('PMV typed by hand: leaving one box of the pair fills the other when it is empty', () => {
  assert.deepEqual(manualPmvFill({ qty: '10', per: '1', pmv: '55', totalPmv: '' }), { totalPmv: '550.00' });
  assert.deepEqual(manualPmvFill({ qty: '10', per: '1', pmv: '0', totalPmv: '550' }), { pmv: '55.00' });
  assert.deepEqual(manualPmvFill({ qty: '100', per: '10', pmv: '', totalPmv: '1,234.50' }), { pmv: '123.45' });
  // both typed: neither is touched, even when they do not agree
  assert.deepEqual(manualPmvFill({ qty: '10', per: '1', pmv: '55', totalPmv: '600' }), {});
  // nothing typed, or no quantity to work with
  assert.deepEqual(manualPmvFill({ qty: '10', per: '1', pmv: '', totalPmv: '' }), {});
  assert.deepEqual(manualPmvFill({ qty: '', per: '1', pmv: '55', totalPmv: '' }), {});
  assert.deepEqual(manualPmvFill(null), {});
});
