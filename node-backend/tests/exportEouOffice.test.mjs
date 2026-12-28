// The EOU Detail row the screen puts on every item under an EOU scheme, as the office files it
// (frontend/src/utils/exportSchemeParts.js: officeEouRow, withOfficeEouRows).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearedEouRows,
  eouRowProblem,
  isEouRowTyped,
  officeEouRow,
  withOfficeEouRows,
} from '../../frontend/src/utils/exportSchemeParts.js';

const JOB = {
  shipperIec: '0288049306',
  shipperBranchSrNo: '7',
  invoices: [
    { no: 'ERX/26/DEC/0511', date: '2026-12-26' },
    { no: 'ERX/26/DEC/0512', date: '2026-12-27' },
  ],
};
const EOU_ITEM = { invSr: 1, itemSr: 1, scheme: '21 - EOU/EPZ/SEZ/EHTP/STP' };
const FREE_ITEM = { invSr: 1, itemSr: 2, scheme: '99 - FREE SHIPPING BILL' };
const OFFICE_ROW = {
  iecCode: '0288049306',
  branchSrNo: '7',
  examDate: '2026-12-26',
  examinerName: '.',
  examinerDesig: '.',
  supervisorName: '.',
  supervisorDesig: '.',
  commissionerate: '.',
  division: '.',
  range: '.',
  sealNo: '.',
  itemValueVerified: 'Y',
  sample: 'N',
};

test("the office row: the unit's IEC and branch, the invoice date, dots, value verified Y, sample N", () => {
  // what iCAFFE holds for job 33300 and writes into its file: 0288049306|7|20261226|.|.|.|.|.|.|.|.|Y|N
  assert.deepEqual(officeEouRow(JOB, 1), OFFICE_ROW);
  assert.equal(officeEouRow(JOB, 2).examDate, '2026-12-27');
  assert.equal(eouRowProblem({ ...OFFICE_ROW, invSr: '1', itemSr: '1' }), '');
});

test('an item under an EOU scheme gets the row by itself; other items get none', () => {
  const rows = withOfficeEouRows([], [EOU_ITEM, FREE_ITEM], JOB);
  assert.equal(rows.length, 2);
  assert.deepEqual(
    { ...rows[0], id: undefined, invSr: undefined, itemSr: undefined, byOffice: undefined },
    { ...OFFICE_ROW, id: undefined, invSr: undefined, itemSr: undefined, byOffice: undefined },
  );
  assert.equal(rows[0].byOffice, true);
  assert.equal(isEouRowTyped(rows[1]), false);
  // put once, it is not put again
  assert.equal(withOfficeEouRows(rows, [EOU_ITEM, FREE_ITEM], JOB), null);
  assert.equal(withOfficeEouRows([], [FREE_ITEM], JOB), null);
  // scheme 49 (Drawback and EOU) is an EOU scheme too
  assert.equal(withOfficeEouRows([], [{ ...EOU_ITEM, scheme: '49' }], JOB)[0].iecCode, '0288049306');
});

test('the row follows the job until the operator changes a box of it', () => {
  const first = withOfficeEouRows([], [EOU_ITEM], { ...JOB, shipperIec: '', shipperBranchSrNo: '' });
  assert.equal(first[0].iecCode, '');
  // the exporter is picked afterwards, the invoice date corrected
  const later = withOfficeEouRows(first, [EOU_ITEM], { ...JOB, invoices: [{ date: '2026-12-24' }] });
  assert.deepEqual([later[0].iecCode, later[0].branchSrNo, later[0].examDate], ['0288049306', '7', '2026-12-24']);
  // a box changed by hand (the screen clears byOffice): the row is kept as the operator left it
  const byHand = [{ ...later[0], examinerName: 'R K SHARMA', byOffice: false }];
  assert.equal(withOfficeEouRows(byHand, [EOU_ITEM], JOB), null);
  // a row typed before this rule existed has no mark at all and is left alone too
  assert.equal(withOfficeEouRows([{ invSr: '1', itemSr: '1', examinerName: 'OLD ROW' }], [EOU_ITEM], JOB), null);
});

test('the row goes again when its item leaves the EOU scheme, but a row typed by hand stays', () => {
  const rows = withOfficeEouRows([], [EOU_ITEM], JOB);
  const moved = withOfficeEouRows(rows, [{ ...EOU_ITEM, scheme: '19 - DRAWBACK' }], JOB);
  assert.equal(isEouRowTyped(moved[0]), false);
  assert.equal(moved[0].byOffice, false);
  const byHand = [{ ...rows[0], sealNo: 'S123', byOffice: false }];
  assert.equal(withOfficeEouRows(byHand, [{ ...EOU_ITEM, scheme: '19 - DRAWBACK' }], JOB), null);
});

test('Reset on the EOU tab empties the rows, and they stay empty until the operator types or the item changes scheme', () => {
  const items = [EOU_ITEM, FREE_ITEM];
  const filled = withOfficeEouRows([], items, JOB);
  assert.equal(filled[0].iecCode, '0288049306');
  // Reset: one empty row per item, none of them typed
  const cleared = clearedEouRows(items);
  assert.equal(cleared.length, 2);
  assert.equal(cleared.some(isEouRowTyped), false);
  assert.deepEqual(
    cleared.map((row) => [String(row.invSr), String(row.itemSr), row.leftEmpty, row.byOffice]),
    [
      ['1', '1', true, false],
      ['1', '2', true, false],
    ],
  );
  // the office's row is not put back - not now, and not when the job changes
  assert.equal(withOfficeEouRows(cleared, [EOU_ITEM], JOB), null);
  assert.equal(withOfficeEouRows(cleared, [EOU_ITEM], { ...JOB, shipperBranchSrNo: '14' }), null);
  // what the operator types afterwards is his own and stays
  const typedByHand = cleared.map((row, index) =>
    index === 0 ? { ...row, iecCode: '0511111111', byOffice: false } : row,
  );
  assert.equal(withOfficeEouRows(typedByHand, [EOU_ITEM], JOB), null);
  // the item leaves the EOU scheme and comes back: the Reset is forgotten and the office's row is put again
  const left = withOfficeEouRows(cleared, [{ ...EOU_ITEM, scheme: '19 - DRAWBACK' }], JOB);
  assert.equal(left[0].leftEmpty, false);
  assert.equal(isEouRowTyped(left[0]), false);
  const back = withOfficeEouRows(left, [EOU_ITEM], JOB);
  assert.equal(back[0].iecCode, '0288049306');
  assert.equal(back[0].byOffice, true);
});
