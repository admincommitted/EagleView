// The record of a rate change in the Currency master: what is kept, and that nothing is written when nothing changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { rateChangeOf, rateSnapshot } from '../src/utils/customs/currencyRateChanges.js';

const USD = {
  currencyCode: 'USD',
  currencyName: 'US DOLLAR',
  standard: true,
  importRate: 93.7,
  exportRate: 92,
  // 4 December in India, as the database gives it
  effectiveDate: new Date('2026-12-03T18:30:00Z'),
  notificationNo: 'CBIC 34/2026',
};
const changeOf = (before, after, action = 'EDIT') =>
  rateChangeOf({ before: rateSnapshot(before), after: rateSnapshot(after), action, by: 'ravi' });

test('a change keeps who, the old and the new values, and the day in India', () => {
  const row = changeOf(USD, { ...USD, importRate: 93.2, effectiveDate: '2026-12-18', notificationNo: 'CBIC 35/2026' });
  assert.deepEqual(
    [
      row.currencyCode,
      row.action,
      row.changedBy,
      row.oldImportRate,
      row.newImportRate,
      row.oldExportRate,
      row.newExportRate,
    ],
    ['USD', 'EDIT', 'ravi', 93.7, 93.2, 92, 92],
  );
  assert.deepEqual([row.oldEffectiveDate, row.newEffectiveDate], ['2026-12-04', '2026-12-18']);
  assert.deepEqual([row.oldNotificationNo, row.newNotificationNo, row.note], ['CBIC 34/2026', 'CBIC 35/2026', null]);
});

test('saving without a change writes nothing', () => {
  assert.equal(changeOf(USD, { ...USD, standard: 1, importRate: '93.700000', effectiveDate: '2026-12-04' }), null);
});

test('added, deleted, and a change of the name or Standard', () => {
  assert.deepEqual([changeOf(null, USD, 'ADD').oldImportRate, changeOf(null, USD, 'ADD').newImportRate], [null, 93.7]);
  assert.deepEqual(
    [changeOf(USD, null, 'DELETE').currencyCode, changeOf(USD, null, 'DELETE').newImportRate],
    ['USD', null],
  );
  assert.equal(changeOf(USD, { ...USD, standard: false }).note, 'Standard YES -> NO');
});
