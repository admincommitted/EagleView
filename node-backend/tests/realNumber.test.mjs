// Rates kept in a REAL column come back as they were stored.
import assert from 'node:assert/strict';
import test from 'node:test';
import { realNumber } from '../src/utils/db/realNumber.js';

test('CBIC rates come back as notified', () => {
  // as shown on the Currency master before
  assert.equal(realNumber(93.69999694824219), 93.7);
  assert.equal(realNumber(122.3499984741211), 122.35);
  assert.equal(realNumber(0.5860000252723694), 0.586);
  assert.equal(realNumber(24.549999237060547), 24.55);
  for (let paise = 1; paise <= 40000; paise += 1) {
    const rate = paise / 100;
    assert.equal(realNumber(Math.fround(rate)), rate);
    const perHundred = Number((paise / 10000).toFixed(6));
    assert.equal(realNumber(Math.fround(perHundred)), perHundred);
  }
});

test('other numbers are left alone', () => {
  for (const value of [0, 92, -1.5, 1234567.891, 0.1 + 0.2, 93.7, null, undefined, 'text', NaN])
    assert.ok(Object.is(realNumber(value), value));
});
