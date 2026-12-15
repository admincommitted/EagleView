// Rules of the Groups screen (Accounts > Master > Groups) that need no database.
// Run: node tests/groupRules.test.mjs
import assert from 'node:assert/strict';
import {
  groupDetailsOf,
  orderOfNewGroup,
  inTreeOrder,
  SUB_TYPES,
} from '../src/modules/account/hub/groups/groupRules.js';
const says = (run, words) => assert.throws(run, (error) => error.status === 400 && words.test(error.message));
// rules
says(() => groupDetailsOf({ name: ' ' }, null), /Enter Group Name\./);
says(() => groupDetailsOf({ name: 'X' }, null), /Choose the Group Type/);
says(
  () => groupDetailsOf({ name: 'X', nature: 'Assets', subType: 'Nope' }, null),
  /Sub Type is not one of the choices/,
);
assert.deepEqual(
  groupDetailsOf({ name: ' Loans ', nature: 'Liabilities', subType: 'Bank', isPrimary: 1, toTally: true }, null),
  {
    name: 'Loans',
    nature: 'Liabilities',
    subType: 'Bank',
    isPrimary: 1,
    isEditable: 0,
    affectsProfit: 0,
    toTally: 1,
    tallyAlter: 0,
  },
);
// a child takes the parent's type and sub type whatever the request says
assert.deepEqual(
  groupDetailsOf({ name: 'HDFC', nature: 'Income', subType: 'Cash' }, { nature: 'Assets', subType: 'Bank' }),
  {
    name: 'HDFC',
    nature: 'Assets',
    subType: 'Bank',
    isPrimary: 0,
    isEditable: 0,
    affectsProfit: 0,
    toTally: 0,
    tallyAlter: 0,
  },
);
// a rename keeps the saved ticks
assert.equal(
  groupDetailsOf({ name: 'New name' }, null, {
    name: 'Old',
    nature: 'Assets',
    subType: 'Bank',
    isEditable: 1,
    affectsProfit: 1,
  }).affectsProfit,
  1,
);
assert.equal(orderOfNewGroup('begin', [3, 5, null]), 2);
assert.equal(orderOfNewGroup('end', [3, 5]), 6);
assert.equal(orderOfNewGroup('end', []), 0);
assert.equal(orderOfNewGroup('begin', [null]), 0);
assert.deepEqual(
  [
    { name: 'b', sortOrder: null },
    { name: 'a', sortOrder: null },
    { name: 'z', sortOrder: 1 },
  ]
    .sort(inTreeOrder)
    .map((g) => g.name),
  ['z', 'a', 'b'],
);
assert.equal(SUB_TYPES.length, 16);
console.log('Groups rules: 11 checks pass');
