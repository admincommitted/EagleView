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
  customHeaders: [],
  customLines: [],
  airlines: [],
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

test('a RoDTEP line gets the unit the schedule prints; a line that has it, or is switched off, is left alone', () => {
  const line = (id, tariffItem, uqc, isActive = 1) => ({ id, tariffItem, uqc, rate: 0.9, cap: 0, isActive });
  const changes = updatesOf({
    rodtep: [
      line(1, '64029910', 'NOS'),
      line(2, '64029990', 'PRS'),
      line(3, '69010030', 'KGS'),
      line(4, '44012100', 'KGS'),
      line(5, '44072600', 'KGS'),
      line(6, '64031200', 'NOS', 0),
      line(7, '84713010', 'NOS'),
    ],
  }).filter((change) => change.table === 'Rodteps');
  assert.deepEqual(
    changes.map((change) => [change.id, change.values]),
    [
      [1, { uqc: 'PRS' }],
      [3, { uqc: 'MTS' }],
      [4, { uqc: 'MTS' }],
      [5, { uqc: 'CBM' }],
    ],
  );
});

test('an export policy line of chapter 5 or 6 that was left in square metres goes back to kilograms', () => {
  const changes = updatesOf({
    exportPolicies: [
      { id: 1, tariffItem: '05010010', uqc: 'SQM' },
      { id: 2, tariffItem: '06031100', uqc: 'SQM' },
      { id: 3, tariffItem: '05021020', uqc: 'KGS' },
    ],
  });
  assert.deepEqual(
    changes.map((change) => [change.id, change.values]),
    [
      [1, { uqc: 'KGS' }],
      [2, { uqc: 'KGS' }],
    ],
  );
});

test('a master that is not in the database is left out, the rest goes on', () => {
  const plan = planAll({ ...EMPTY, tariffValues: null }, data);
  assert.ok(plan.find((section) => section.title.startsWith('Tariff values')).skipped);
});

test('serials missing in the customs notifications are added once, headings and "any chapter" alike', () => {
  const customHeaders = [
    { id: 7, notifNo: '011/2018' },
    { id: 8, notifNo: '057/2017' },
  ];
  const serialsIn = (masters) => changesOf(masters).filter((change) => change.table === 'DutyNotifDetails');
  const first = serialsIn({ customHeaders, customLines: [{ headerId: 7, serialNo: '56C', tariffHead: '9018' }] });
  assert.deepEqual(
    first.map(({ values }) => [values.headerId, values.serialNo, values.tariffHead, values.dutyRate]),
    [
      [7, '56C', '9019', 0],
      [7, '56C', '9020', 0],
      [7, '56C', '9021', 0],
      [7, '56C', '9022', 0],
      [8, '5D(a)', null, 10],
      [8, '6D', null, 10],
    ],
  );
  const lines = [{ headerId: 7, serialNo: '56C', tariffHead: '9018' }, ...first.map(({ values }) => values)];
  assert.deepEqual(serialsIn({ customHeaders, customLines: lines }), []);
});

test('a drawback code or an airline that is there twice keeps one row; rows that differ are left alone', () => {
  const dbk = (id, schemeCode, drawbackRate, more) => ({
    id,
    schemeCode,
    drawbackRate,
    drawbackRateSpec: 0,
    drawbackCap: 0,
    isActive: true,
    ...more,
  });
  const masters = {
    drawback: [
      dbk(1, '999901B', 1.5),
      dbk(2, '999901B', 1.5, { uqc: 'KGS' }),
      dbk(3, '999902B', 1.5),
      dbk(4, '999902B', 2),
      dbk(5, '999903B', 1),
      dbk(6, '999903B', 1, { isActive: false }),
    ],
    airlines: [
      { id: 1, prefix: '139', name: 'AEROMEXICO', status: 'ACTIVE' },
      { id: 2, prefix: '139', name: 'AEROMEXICO', status: 'ACTIVE', city: 'DELHI' },
      { id: 3, prefix: '098', name: 'AIR INDIA', status: 'ACTIVE' },
      { id: 4, prefix: '176', name: 'EMIRATES', status: 'ACTIVE' },
    ],
  };
  const changes = updatesOf(masters);
  assert.deepEqual(
    changes.map((change) => [change.table, change.id, change.values]),
    [
      ['Drawbacks', 1, { isActive: 0 }],
      ['Airlines', 1, { status: 'INACTIVE' }],
    ],
  );
  // a second run finds nothing
  for (const change of changes) {
    const table = change.table === 'Airlines' ? masters.airlines : masters.drawback;
    Object.assign(
      table.find((row) => row.id === change.id),
      change.values,
    );
  }
  assert.equal(updatesOf(masters).length, 0);
});

test('serials without a heading are added to the notification that is there, and to one that is made in the same run', () => {
  const notifications = {
    source: 'test',
    notificationLines: [
      {
        type: 'CUSTOM',
        notifNo: '011/2018',
        date: '2018-02-02',
        lines: [
          ['56B', '2022-05-01', 0, ''],
          ['1', '2022-01-01', 5, '7107 7108'],
        ],
      },
      { type: 'CUSTOM', notifNo: '026/2023', date: '2023-04-01', lines: [['1', '2023-04-01', null, '']] },
    ],
    antiDumpingHeaders: [['031/2026', '2026-12-01']],
    rsp: [
      ['24031190', '21', 55],
      ['17019990', '1', 35],
    ],
  };
  const masters = {
    ...EMPTY,
    allHeaders: [{ id: 7, type: 'CUSTOM', notifNo: '011/2018' }],
    allLines: [{ headerId: 7, serialNo: '1', tariffHead: '7107' }],
    rsp: [
      { id: 1, cethCode: '24031190', abatementRate: 55, notificationNo: null },
      // another rate: not touched
      { id: 2, cethCode: '17019990', abatementRate: 40, notificationNo: null },
    ],
  };
  const changes = planAll(masters, data, notifications).flatMap((one) => one.groups.flatMap((group) => group.changes));
  assert.deepEqual(
    changes.filter((change) => change.table === 'DutyNotifHeaders').map((change) => change.values.notifNo),
    ['026/2023', '031/2026'],
  );
  assert.deepEqual(
    changes
      .filter((change) => change.table === 'DutyNotifDetails')
      .map((change) => [
        change.values.serialNo,
        change.values.tariffHead,
        change.values.headerId,
        change.header?.notifNo,
      ]),
    [
      ['56B', null, 7, undefined],
      ['1', '7108', 7, undefined],
      ['1', null, null, '026/2023'],
    ],
  );
  assert.deepEqual(
    changes.filter((change) => change.table === 'RspAbatements').map((change) => [change.id, change.values]),
    [[1, { notificationNo: '049/2008', serialNo: '21' }]],
  );
});

test('a tariff code listed as gone from the tariff is marked old; an unlisted, RoDTEP or already marked code is not', () => {
  const [first, second, third] = data.oldTariffLines.old.split(' ');
  const line = (row) => ({ uqc: 'KGS', isActive: null, ...row });
  const masters = {
    tariffHeaders: [
      line({ id: 1, hsnCode: first }), // listed, never marked
      line({ id: 2, hsnCode: '84131110' }), // a line of the tariff: not in the list
      line({ id: 3, hsnCode: second, isActive: true }), // listed, saved as a line of the tariff
      line({ id: 4, hsnCode: third }), // listed, but RoDTEP is still paid on it
      line({ id: 5, hsnCode: '87042190', isActive: 0 }), // marked old already
      { id: 6, hsnCode: '90091200', uqc: 'NOS' }, // listed, read from a database that has no mark yet
    ],
    rodtep: [{ id: 1, tariffItem: third, isActive: 1, rate: 2.5, cap: 42, uqc: 'KGS' }],
  };
  const marks = (rows) =>
    updatesOf({ ...masters, tariffHeaders: rows })
      .filter((change) => change.table === 'TariffHeaders' && 'isActive' in change.values)
      .map((change) => [change.id, change.values, change.before]);
  assert.deepEqual(marks(masters.tariffHeaders), [
    [1, { isActive: 0 }, { isActive: null }],
    [3, { isActive: 0 }, { isActive: true }],
    [6, { isActive: 0 }, { isActive: null }],
  ]);
  // the next run finds them marked and has nothing left to do
  const after = masters.tariffHeaders.map((row) => ([1, 3, 6].includes(row.id) ? { ...row, isActive: 0 } : row));
  assert.deepEqual(marks(after), []);
});

test('the list of old tariff codes: 8 digits each, none twice, none this file still treats as a line of the tariff', () => {
  const codes = data.oldTariffLines.old.split(' ');
  assert.equal(codes.length, 1875);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((code) => /^\d{8}$/.test(code)));
  // a code this same file gives a RoDTEP line, a unit or its leading zero to is a line of the tariff
  const inUse = new Set([
    ...data.rodtep.add.map(([code]) => code),
    ...Object.values(data.rodtep.units || {}).flatMap((list) => list.split(' ')),
    ...Object.values(data.units).flatMap((list) => list.split(' ')),
    ...data.leadingZero.split(' '),
  ]);
  assert.deepEqual(
    codes.filter((code) => inUse.has(code)),
    [],
  );
});
