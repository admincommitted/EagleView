// The rules behind scripts/mastersUpdate.js: what it changes, what it leaves alone, and that a second run finds nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { planAll } from '../scripts/mastersUpdatePlan.js';

const data = JSON.parse(fs.readFileSync(new URL('../scripts/data/mastersUpdate.json', import.meta.url), 'utf8'));
const EMPTY = {
  antiDumping: [],
  drawback: [],
  rodtep: [],
  tariffHeaders: [],
  exportPolicies: [],
  tariffValues: [],
  igstHeaders: [],
  igstLines: [],
};
const changesOf = (masters) =>
  planAll({ ...EMPTY, ...masters }, data).flatMap((section) => section.groups.flatMap((group) => group.changes));
const updatesOf = (masters) => changesOf(masters).filter((change) => change.id);
const addRow = (row) => ({
  serialNo: '1',
  cthSlNo: '1',
  cth: '38249900',
  notifDate: '2024-01-15',
  flag: 'S',
  rate: 0,
  amount: 10,
  isActive: 1,
  ...row,
});

test('an amount per unit loaded with flag A becomes a specific duty; a percentage stays as it is', () => {
  const changes = updatesOf({
    antiDumping: [
      addRow({ id: 1, notifNo: '001/2024', flag: 'A' }),
      addRow({ id: 2, notifNo: '001/2024', flag: 'A', rate: 35, amount: null }),
    ],
  });
  assert.deepEqual(
    changes.map((change) => [change.id, change.values]),
    [[1, { flag: 'S' }]],
  );
});

test('ended notifications and old ones without a date are switched off, never deleted', () => {
  const changes = updatesOf({
    antiDumping: [
      addRow({ id: 1, notifNo: '075/2021' }),
      addRow({ id: 2, notifNo: '014/2015', notifDate: null }),
      addRow({ id: 3, notifNo: '014/2015', notifDate: null, isActive: 0 }),
      addRow({ id: 4, notifNo: '025/2025', notifDate: null }),
    ],
  });
  assert.deepEqual(
    changes.map((change) => [change.id, change.values]),
    [
      [4, { notifDate: '2025-07-18' }],
      [1, { isActive: 0 }],
      [2, { isActive: 0 }],
    ],
  );
});

test('013/2025: only the two Chinese serials get the higher duty', () => {
  const rows = ['1', '2', '3'].map((cthSlNo, index) =>
    addRow({ id: index + 1, notifNo: '013/2025', cthSlNo, amount: cthSlNo === '3' ? 259 : 307 }),
  );
  assert.deepEqual(
    updatesOf({ antiDumping: rows }).map((change) => [change.id, change.values.amount]),
    [
      [1, 485],
      [2, 485],
    ],
  );
});

test('a code that lost its zero gets it back only when the full code has no row of its own', () => {
  const alone = updatesOf({ tariffHeaders: [{ id: 1, hsnCode: '8104000', uqc: 'KGS' }] });
  assert.equal(alone[0].values.hsnCode, '08104000');
  const twin = updatesOf({
    tariffHeaders: [
      { id: 1, hsnCode: '8104000', uqc: 'KGS' },
      { id: 2, hsnCode: '08104000', uqc: 'KGS' },
    ],
  });
  assert.equal(
    twin.some((change) => change.id === 1),
    false,
  );
});

test('a tariff value typed in from a later notification is not put back', () => {
  const row = { id: 1, serialNo: '1', cth: '15111000', tariffValue: 1120, isActive: 1, effectiveDate: '2026-12-31' };
  assert.deepEqual(updatesOf({ tariffValues: [row] }), []);
  assert.equal(updatesOf({ tariffValues: [{ ...row, effectiveDate: null }] })[0].values.tariffValue, 1109);
});

test('what it adds is found on the next run', () => {
  const added = changesOf({
    igstHeaders: [
      { id: 7, notifNo: '009/2025' },
      { id: 8, notifNo: '010/2025' },
    ],
  }).filter((change) => !change.id);
  const rowsOf = (table) =>
    added.filter((change) => change.table === table).map((change, index) => ({ id: index + 1, ...change.values }));
  const again = changesOf({
    antiDumping: rowsOf('AddDutyRates'),
    drawback: rowsOf('Drawbacks'),
    rodtep: rowsOf('Rodteps'),
    tariffValues: rowsOf('TariffValueRates'),
    igstHeaders: [
      { id: 7, notifNo: '009/2025' },
      { id: 8, notifNo: '010/2025' },
    ],
    igstLines: rowsOf('DutyNotifDetails'),
  });
  assert.deepEqual(again, []);
});

test('a master that is not in the database is left out, the rest goes on', () => {
  const plan = planAll({ ...EMPTY, tariffValues: null }, data);
  assert.ok(plan.find((section) => section.title.startsWith('Tariff values')).skipped);
});
