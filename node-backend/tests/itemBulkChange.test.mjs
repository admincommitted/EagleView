// Change Scheme/RITC Code of the Items tab (frontend/src/utils/itemBulkChange.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHANGE_BOTH,
  CHANGE_RITC,
  bulkChangeProblem,
  withSchemeRitc,
} from '../../frontend/src/utils/itemBulkChange.js';

const schemeCodes = new Set(['19', '60', '99']);

test('nothing is changed without ticked items and a new code', () => {
  assert.match(bulkChangeProblem({ kind: CHANGE_BOTH, scheme: '19', pickedCount: 0 }), /Select the items/);
  assert.match(bulkChangeProblem({ kind: CHANGE_BOTH, pickedCount: 2 }), /New Scheme Code or the New RITC Code/);
  assert.match(bulkChangeProblem({ kind: CHANGE_RITC, scheme: '19', pickedCount: 2 }), /Enter the New RITC Code/);
  assert.equal(bulkChangeProblem({ kind: CHANGE_BOTH, scheme: '19', pickedCount: 2, schemeCodes }), '');
  assert.equal(bulkChangeProblem({ kind: CHANGE_BOTH, ritc: '85177990', pickedCount: 1 }), '');
  assert.equal(bulkChangeProblem({ kind: CHANGE_RITC, ritc: '85177990', pickedCount: 1 }), '');
});

test('the new codes are checked', () => {
  assert.match(bulkChangeProblem({ kind: CHANGE_RITC, ritc: '8517', pickedCount: 1 }), /8 digits/);
  assert.match(
    bulkChangeProblem({ kind: CHANGE_BOTH, scheme: '77', pickedCount: 1, schemeCodes }),
    /not in the scheme list/,
  );
  assert.equal(bulkChangeProblem({ kind: CHANGE_BOTH, scheme: '77', pickedCount: 1, schemeCodes: new Set() }), ''); // the list not read
  assert.match(
    bulkChangeProblem({ kind: CHANGE_BOTH, scheme: '19', pickedCount: 1, schemeCodes, isNfei: true }),
    /scheme 99/,
  );
  assert.equal(bulkChangeProblem({ kind: CHANGE_BOTH, scheme: '99', pickedCount: 1, schemeCodes, isNfei: true }), '');
  // Update RITC Code does not look at the scheme box
  assert.equal(
    bulkChangeProblem({ kind: CHANGE_RITC, scheme: '77', ritc: '85177990', pickedCount: 1, schemeCodes, isNfei: true }),
    '',
  );
});

test('the item gets the new scheme and RITC, and keeps the rest', () => {
  const item = { id: 5, scheme: '00 - FREE SB', ritc: '85177990', desc: 'PHONE PARTS', rodtep: 'N' };
  assert.deepEqual(withSchemeRitc(item, { kind: CHANGE_BOTH, schemeText: '19 - DRAWBACK', ritc: '85177910' }), {
    ...item,
    scheme: '19 - DRAWBACK',
    ritc: '85177910',
  });
  assert.deepEqual(withSchemeRitc(item, { kind: CHANGE_BOTH, schemeText: '19 - DRAWBACK', ritc: '' }), {
    ...item,
    scheme: '19 - DRAWBACK',
  });
  assert.deepEqual(withSchemeRitc(item, { kind: CHANGE_RITC, schemeText: '19 - DRAWBACK', ritc: '85177910' }), {
    ...item,
    ritc: '85177910',
  });
  assert.equal(item.scheme, '00 - FREE SB'); // the item given is not changed itself
});
