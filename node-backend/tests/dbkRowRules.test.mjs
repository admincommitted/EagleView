// Scheme > Dbk: unit and quantity of a drawback row (frontend/src/utils/dbkRowRules.js), as iCAFFE's Scheme tab.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dbkQtyUnitProblem, dbkUnitFor, dbkUnitPatch, isDbkInItemUnit } from '../../frontend/src/utils/dbkRowRules.js';

const item = { qty: '20', unit: 'PCS' };

test("the unit of a row is the schedule line's, else the item's", () => {
  assert.equal(dbkUnitFor({ uqc: 'kgs' }, item), 'KGS');
  assert.equal(dbkUnitFor({ uqc: '' }, item), 'PCS');
  assert.equal(dbkUnitFor(null, { uqc: 'nos' }), 'NOS');
});

test("a schedule in the item's own unit leaves the quantity alone", () => {
  assert.deepEqual(dbkUnitPatch({ accUnit: 'PCS', dbkQty: '20', dbkQtyAuto: true }, item, { uqc: 'PCS' }), {
    accUnit: 'PCS',
  });
  assert.deepEqual(dbkUnitPatch({ accUnit: 'PCS', dbkQty: '20', dbkQtyAuto: true }, item, { uqc: '' }), {
    accUnit: 'PCS',
  });
});

test('a schedule in another unit empties the quantity that followed the item', () => {
  assert.deepEqual(dbkUnitPatch({ accUnit: 'PCS', dbkQty: '20', dbkQtyAuto: true }, item, { uqc: 'KGS' }), {
    accUnit: 'KGS',
    dbkQty: '',
  });
  // also a quantity typed while the row was still in the item's unit
  assert.deepEqual(dbkUnitPatch({ accUnit: 'PCS', dbkQty: '18', dbkQtyAuto: false }, item, { uqc: 'KGS' }), {
    accUnit: 'KGS',
    dbkQty: '',
  });
});

test("a quantity already keyed in the schedule's unit stays", () => {
  assert.deepEqual(dbkUnitPatch({ accUnit: 'KGS', dbkQty: '4.5', dbkQtyAuto: false }, item, { uqc: 'KGS' }), {
    accUnit: 'KGS',
  });
  assert.deepEqual(dbkUnitPatch({ accUnit: 'KGS', dbkQty: '4.5', dbkQtyAuto: '0' }, item, { uqc: 'KGS' }), {
    accUnit: 'KGS',
  });
});

test("back to a schedule in the item's unit: the item quantity again", () => {
  assert.deepEqual(dbkUnitPatch({ accUnit: 'KGS', dbkQty: '4.5', dbkQtyAuto: false }, item, { uqc: 'PCS' }), {
    accUnit: 'PCS',
    dbkQty: '20',
  });
  assert.deepEqual(dbkUnitPatch({ accUnit: 'KGS', dbkQty: '4.5' }, item, { uqc: '' }), {
    accUnit: 'PCS',
    dbkQty: '20',
  });
});

test('nothing is known without a unit', () => {
  assert.deepEqual(dbkUnitPatch({}, {}, {}), {});
  assert.equal(isDbkInItemUnit({ accUnit: '' }, item), true);
  assert.equal(isDbkInItemUnit({ accUnit: 'KGS' }, {}), true);
  assert.equal(isDbkInItemUnit({ accUnit: 'kgs' }, item), false);
});

test('the row says when its quantity is not a quantity in its unit', () => {
  assert.equal(dbkQtyUnitProblem({ accUnit: 'PCS', dbkQty: '20' }, item), '');
  assert.match(dbkQtyUnitProblem({ accUnit: 'KGS', dbkQty: '' }, item), /Give the DBK Qty in KGS/);
  assert.match(
    dbkQtyUnitProblem({ accUnit: 'KGS', dbkQty: '20' }, item),
    /item quantity in PCS, but the schedule counts in KGS/,
  );
  assert.equal(dbkQtyUnitProblem({ accUnit: 'KGS', dbkQty: '4.5' }, item), '');
});
