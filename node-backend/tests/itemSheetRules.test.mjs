// The checks of the Item Excel of the Items tab (frontend/src/utils/itemSheetRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkedSheetItems,
  sheetItemNotes,
  sheetItemProblems,
  sheetLineText,
} from '../../frontend/src/utils/itemSheetRules.js';

const good = {
  invSr: 1,
  desc: 'STEEL CLAMPS',
  scheme: '00',
  ritc: '73269099',
  qty: '500',
  unit: 'NOS',
  rate: '1',
  rateUnit: 'NOS',
  per: '1',
  endUse: 'GNX100',
  igstPayStatus: 'Export Under Bond (LUT)',
  taxableValue: '0',
  igstAmt: '0',
  stateCode: '07',
  districtCode: '77',
  rodtep: 'N',
};
const context = { job: {}, invoiceCount: 2, schemeCodes: new Set(['00', '19', '60', '99']) };
const said = (change, more = {}) => sheetItemProblems({ ...good, ...change }, { ...context, ...more });

test('a complete line is taken', () => {
  assert.deepEqual(said({}), []);
  assert.deepEqual(said({ scheme: '19 - DRAWBACK', invSr: '2', rodtep: 'Y' }), []);
});

test('the invoice of the line must be an invoice of the job', () => {
  assert.deepEqual(said({ invSr: 3 }), ['Inv Serial No 3: the job has 2 invoice(s)']);
  assert.deepEqual(said({}, { invoiceCount: 0 }), ['the job has no invoice yet (Invoices tab)']);
});

test('scheme, RITC, description, quantity, rate and per are checked as in the form', () => {
  assert.deepEqual(said({ scheme: '' }), ['Scheme Code is empty']);
  assert.deepEqual(said({ scheme: 'DBK' }), ['Scheme Code "DBK" must be 2 digits']);
  assert.deepEqual(said({ scheme: '77' }), ['Scheme Code 77 is not in the scheme list']);
  assert.deepEqual(said({ scheme: '77' }, { schemeCodes: new Set() }), []); // the list not read
  assert.match(said({ scheme: '60', rodtep: 'Y' })[0], /RoDTEP is not applicable for scheme 60/);
  assert.match(said({}, { job: { nfeiFlag: 'Yes' } })[0], /The job is NFEI: the scheme must be 99/);
  assert.deepEqual(said({ ritc: '7326909', desc: ' ', qty: '0', rate: '', per: '0' }), [
    'Ritc must be 8 digits',
    'Goods Description1 is empty',
    'Quantity must be more than 0',
    'Rate Value must be more than 0',
    'No of Unit (Per) must be more than 0',
  ]);
});

test('only a unit Customs takes goes on a Shipping Bill', () => {
  const refused = said({ unit: 'BOX', rateUnit: 'LOT' });
  assert.equal(refused.length, 2);
  assert.match(refused[0], /^Unit of Qty "BOX" is not one of the 37 units Customs takes/);
  assert.match(refused[1], /^Unit of Rate "LOT" is not one of the 37 units Customs takes/);
  assert.deepEqual(said({ unit: 'kgs', rateUnit: 'MTS' }), []);
});

test('end use, IGST status and the place of origin are needed', () => {
  assert.deepEqual(said({ endUse: '' }), ['END_USE is empty (such as GNX100)']);
  assert.deepEqual(said({ igstPayStatus: 'Select' }), ['IGST_PAYMENT_STATUS is empty (NA, LUT or P)']);
  assert.deepEqual(said({ igstPayStatus: 'ZERO' }), ['IGST_PAYMENT_STATUS "ZERO" must be NA, LUT or P']);
  assert.deepEqual(said({ igstPayStatus: 'Export Against Payment (P)' }), [
    'IGST paid (P): TAXABLE_VALUE and IGST_AMOUNT must be more than 0',
  ]);
  assert.deepEqual(said({ igstPayStatus: 'Export Against Payment (P)', taxableValue: '42500', igstAmt: '7650' }), []);
  assert.deepEqual(said({ stateCode: '', districtCode: '' }), [
    'SWI_STO (state of origin) is empty',
    'SWI_DOO (district of origin) is empty',
  ]);
  // the state of origin of the SB Header serves an item that has none of its own
  assert.deepEqual(said({ stateCode: '' }, { job: { stateOriginCode: '06' } }), []);
});

test('a taken line says which details the sheet could not carry', () => {
  assert.deepEqual(sheetItemNotes({ ...good, thirdParty: 'Y', ar4: 'N', str: 'y', cess: 'Y' }), [
    'Third Party, STR, Cess = Y: give the details on the item',
  ]);
  assert.deepEqual(sheetItemNotes(good), []);
  const rows = checkedSheetItems(
    [
      { rowNo: 2, item: { ...good, ar4: 'Y' } },
      { rowNo: 3, item: { ...good, ritc: '', ar4: 'Y' } },
    ],
    context,
  );
  assert.deepEqual(
    rows.map((row) => [row.rowNo, row.problems, row.notes]),
    [
      [2, [], ['AR4 = Y: give the details on the item']],
      [3, ['Ritc must be 8 digits'], []],
    ],
  );
  assert.equal(sheetLineText(rows[1], rows[1].problems), 'Row 3 (Inv 1, no RITC): Ritc must be 8 digits');
  assert.deepEqual(checkedSheetItems(undefined, context), []);
});
