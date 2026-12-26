// "Move to Consumables": which assets may leave the asset register for consumable stock, and the stock entries they
// make (modules/purchase/assets/assetToStock.js).   node --test tests/assetToStock.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { moveProblems, stockGroups, tagsNote } from '../src/modules/purchase/assets/assetToStock.js';

const label = (id, more = {}) => ({
  id,
  assetTag: `AST-0090${id}`,
  assetName: 'BARCODE LABEL',
  status: 'IN_STOCK',
  assignedTo: '',
  branch: 'DELHI',
  purchaseValue: '275.00',
  poItemId: 40,
  quantity: 1,
  ...more,
});
const line40 = { lineUnits: new Map([[40, 3]]), lineNames: new Map([[40, 'PO-2026-0004: BARCODE LABEL']]) };

test('plain stock of a whole PO line may be moved', () => {
  assert.deepEqual(moveProblems([label(6), label(7), label(8)], line40), []);
  // assets that came without a PO have no line to keep whole
  assert.deepEqual(moveProblems([label(1, { poItemId: null })], {}), []);
});

test('what stays an asset, and why', () => {
  assert.deepEqual(moveProblems([], {}), ['Tick the assets to move']);
  assert.match(
    moveProblems([label(6), label(7, { status: 'ASSIGNED', assignedTo: 'RAVI' }), label(8)], line40)[0],
    /Only assets In Stock can be moved - not AST-00907/,
  );
  assert.match(moveProblems([label(6, { status: 'DISCARDED' }), label(7), label(8)], line40)[0], /not AST-00906/);
  assert.match(
    moveProblems([label(6), label(7), label(8)], { ...line40, used: new Set([8]) })[0],
    /have been used as assets.*AST-00908/,
  );
  // a PO line moves as a whole
  assert.deepEqual(moveProblems([label(6), label(7)], line40), [
    'PO-2026-0004: BARCODE LABEL: tick all 3 units of the line (2 ticked) - a PO line moves as a whole',
  ]);
  // many tags are not all spelled out
  const many = Array.from({ length: 8 }, (unused, index) => label(index + 1, { status: 'ASSIGNED', poItemId: null }));
  assert.match(moveProblems(many, {})[0], /AST-00905 and 3 more$/);
});

test('one stock entry per branch, rate and PO line', () => {
  const groups = stockGroups([
    label(6, { billNo: '' }),
    label(7, { billNo: 'B-17' }),
    label(8),
    label(9, { purchaseValue: '300', poItemId: 41 }),
    label(1, { branch: 'MUMBAI', poItemId: null, purchaseValue: null, quantity: 5 }),
  ]);
  assert.deepEqual(groups, [
    { branch: 'DELHI', rate: 275, poItemId: 40, qty: 3, tags: ['AST-00906', 'AST-00907', 'AST-00908'], billNo: 'B-17' },
    { branch: 'DELHI', rate: 300, poItemId: 41, qty: 1, tags: ['AST-00909'], billNo: '' },
    { branch: 'MUMBAI', rate: 0, poItemId: null, qty: 5, tags: ['AST-00901'], billNo: '' },
  ]);
});

test('the note kept with the stock entry names the tags', () => {
  assert.equal(tagsNote(['AST-00907']), 'AST-00907');
  assert.equal(tagsNote(['AST-00907', 'AST-00906']), 'AST-00906, AST-00907');
  assert.equal(tagsNote(['AST-00908', 'AST-00906', 'AST-00907']), 'AST-00906 to AST-00908 (3 units)');
});
