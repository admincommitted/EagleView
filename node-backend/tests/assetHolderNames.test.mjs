import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holderNameOf, sameName, userForName } from '../src/modules/purchase/assets/assetHolderNames.js';

const users = [
  { id: 2, username: 'ravi', fullName: 'Ravi Kumar' },
  { id: 3, username: 'ravis', fullName: 'Ravi Sharma' },
  { id: 4, username: 'it1', fullName: '' },
  { id: 5, username: 'amit1', fullName: 'Amit Singh' },
  { id: 6, username: 'amit2', fullName: 'Amit  Singh' },
];

test('the name an asset shows is the full name in capitals, the login name when there is none', () => {
  assert.equal(holderNameOf(users[0]), 'RAVI KUMAR');
  assert.equal(holderNameOf(users[2]), 'IT1');
  assert.equal(holderNameOf({ fullName: '  Amit   Singh ' }), 'AMIT SINGH');
  assert.equal(holderNameOf(null), '');
});

test('two names are the same when their words are, whatever the order, the capitals or the dots', () => {
  assert.equal(sameName('KUMAR, RAVI', 'Ravi Kumar'), true);
  assert.equal(sameName('ravi  kumar.', 'RAVI KUMAR'), true);
  assert.equal(sameName('RAVI', 'Ravi Kumar'), false);
  assert.equal(sameName('MR RAVI KUMAR', 'Ravi Kumar'), false);
  assert.equal(sameName('', ''), false);
});

test('a typed name gets a user only when exactly one user has that name', () => {
  assert.equal(userForName('ravi kumar', users).id, 2);
  assert.equal(userForName('KUMAR RAVI', users).id, 2);
  assert.equal(userForName('IT1', users).id, 4);
  // a first name alone, a stranger, and a name two users share: nobody
  assert.equal(userForName('RAVI', users), null);
  assert.equal(userForName('SURESH YADAV', users), null);
  assert.equal(userForName('Amit Singh', users), null);
  assert.equal(userForName('', users), null);
});
