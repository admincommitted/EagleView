// The rules behind scripts/mastersUpdate.js: what it changes, what it leaves alone, and that a second run finds nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { planAll } from '../scripts/mastersUpdatePlan.js';

const data = JSON.parse(fs.readFileSync(new URL('../scripts/data/mastersUpdate.json', import.meta.url), 'utf8'));
const EMPTY = {
  antiDumping: [],
  countervailing: [],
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
  // the first line of the list (crude palm oil), typed in by hand a day after the list came into force
  const [serialNo, cth, , listValue] = data.tariffValues.rows[0];
  const dayAfter = new Date(Date.parse(data.tariffValues.effectiveDate) + 86400000).toISOString().slice(0, 10);
  const row = { id: 1, serialNo, cth, tariffValue: listValue + 11, isActive: 1, effectiveDate: dayAfter };
  assert.deepEqual(updatesOf({ tariffValues: [row] }), []);
  assert.equal(updatesOf({ tariffValues: [{ ...row, effectiveDate: null }] })[0].values.tariffValue, listValue);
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
    countervailing: rowsOf('CvdDutyRates'),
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

test('an extra copy of a notification line is taken out; the fullest copy stays; copies that disagree are left', () => {
  const copy = (row) => ({
    headerId: 7,
    headerType: 'CUSTOM',
    headerNotifNo: '029/2026',
    serialNo: 'I1',
    tariffHead: '01022110',
    specificSeries: null,
    effectiveDate: null,
    dutyRate: null,
    itemDescription: '',
    conditionNo: '',
    dutyFlag: null,
    dutyAmount: 0,
    dutyUqc: null,
    cvdFlag: null,
    cvdRate: 0,
    cvdAmount: null,
    cvdUqc: null,
    subType: null,
    isConditional: false,
    countryFlag: null,
    ...row,
  });
  const repeatedLines = [
    // three copies, one with the rate: it stays though it is not the oldest
    copy({ id: 11 }),
    copy({ id: 12, dutyRate: 4.8 }),
    copy({ id: 13 }),
    // two copies the same in everything: the older one stays
    copy({ id: 21, serialNo: '1', tariffHead: null, effectiveDate: '2017-07-01' }),
    copy({ id: 22, serialNo: '1', tariffHead: null, effectiveDate: new Date('2017-07-01T00:00:00Z') }),
    // two rates for one line: nobody but a person can say which is right
    copy({ id: 31, serialNo: 'II10', tariffHead: '9401', dutyRate: 10 }),
    copy({ id: 32, serialNo: 'II10', tariffHead: '9401', dutyRate: 5 }),
    // a nil rate is a rate: the copy without one goes, and a copy with a condition of its own stays beside it
    copy({ id: 41, serialNo: '5', tariffHead: '8517', dutyRate: 0 }),
    copy({ id: 42, serialNo: '5', tariffHead: '8517' }),
    copy({ id: 43, serialNo: '5', tariffHead: '8517', conditionNo: '9' }),
    // the same serial and heading in another notification is another line
    copy({ id: 51, headerId: 8, headerNotifNo: '041/2025' }),
  ];
  const plan = planAll({ ...EMPTY, repeatedLines }, data);
  const section = plan.find((one) => one.title === 'Notification lines that are there more than once');
  const removed = section.groups.flatMap((group) => group.changes);
  assert.deepEqual(
    removed.map((change) => [change.table, change.id, change.remove]),
    [
      ['DutyNotifDetails', 11, true],
      ['DutyNotifDetails', 13, true],
      ['DutyNotifDetails', 22, true],
      ['DutyNotifDetails', 42, true],
    ],
  );
  // the whole row goes to the log, without the two columns that only name its notification
  assert.equal(removed[0].before.serialNo, 'I1');
  assert.equal('headerType' in removed[0].before, false);
  assert.match(removed[0].label, /CUSTOM 029\/2026 S\.No\. I1 CTH 01022110: extra copy \(row 11; row 12 stays\)/);
  // with the copies gone there is nothing left to take out
  const gone = new Set(removed.map((change) => change.id));
  const after = planAll({ ...EMPTY, repeatedLines: repeatedLines.filter((row) => !gone.has(row.id)) }, data);
  assert.deepEqual(
    after.flatMap((one) => one.groups.flatMap((group) => group.changes)).filter((change) => change.remove),
    [],
  );
  // a plan made without these rows has no such section
  assert.equal(
    planAll(EMPTY, data).some((one) => /more than once/.test(one.title)),
    false,
  );
});

test('a heading loaded wrongly for a serial is put right on its line, and the right one is not added again', () => {
  const notifications = {
    source: 'test',
    notificationLines: [
      {
        type: 'CUSTOM',
        notifNo: '011/2026',
        date: '2026-04-01',
        lines: [['I391', '2026-04-01', 9, '85392190 85392200', 'Lamps']],
      },
    ],
    wrongHeads: [['CUSTOM', '011/2026', 'I391', '853930', '85392190']],
    antiDumpingHeaders: [],
    rsp: [],
  };
  const lineChanges = (allLines) =>
    planAll(
      { ...EMPTY, allHeaders: [{ id: 9, type: 'CUSTOM', notifNo: '011/2026' }], allLines, rsp: [] },
      data,
      notifications,
    )
      .flatMap((one) => one.groups.flatMap((group) => group.changes))
      .filter((change) => change.table === 'DutyNotifDetails')
      .map((change) => [change.id || 'new', change.values.tariffHead]);
  // the description of the entry goes on the lines that are added
  const [added] = planAll(
    { ...EMPTY, allHeaders: [{ id: 9, type: 'CUSTOM', notifNo: '011/2026' }], allLines: [], rsp: [] },
    data,
    notifications,
  )
    .flatMap((one) => one.groups.flatMap((group) => group.changes))
    .filter((change) => change.table === 'DutyNotifDetails');
  assert.equal(added.values.itemDescription, 'Lamps');
  assert.deepEqual(lineChanges([{ id: 5, headerId: 9, serialNo: 'I391', tariffHead: '853930' }]), [
    [5, '85392190'],
    ['new', '85392200'],
  ]);
  // the next run: the line has the right heading, the other one is there
  assert.deepEqual(
    lineChanges([
      { id: 5, headerId: 9, serialNo: 'I391', tariffHead: '85392190' },
      { id: 6, headerId: 9, serialNo: 'I391', tariffHead: '85392200' },
    ]),
    [],
  );
  // a master that never had the wrong line simply gets both headings
  assert.deepEqual(lineChanges([]), [
    ['new', '85392190'],
    ['new', '85392200'],
  ]);
  // the right heading has a line of its own already: the wrong one is left for a person
  assert.deepEqual(
    lineChanges([
      { id: 5, headerId: 9, serialNo: 'I391', tariffHead: '853930' },
      { id: 6, headerId: 9, serialNo: 'I391', tariffHead: '85392190' },
    ]),
    [['new', '85392200']],
  );
});

test('the lines for 052/2003 and 011/2026: one entry a serial, real headings, none the notification leaves out', () => {
  const notifications = JSON.parse(
    fs.readFileSync(new URL('../scripts/data/notificationLines.json', import.meta.url), 'utf8'),
  );
  const entryOf = (notifNo) => notifications.notificationLines.filter((one) => one.notifNo === notifNo);
  for (const notifNo of ['052/2003', '011/2026', '073/2005', '075/2005', '011/2017']) {
    const [entry, ...again] = entryOf(notifNo);
    assert.equal(again.length, 0, `${notifNo} is in the list once`);
    const serials = entry.lines.map(([serialNo]) => serialNo);
    assert.equal(new Set(serials).size, serials.length, `${notifNo}: a serial is listed once`);
    for (const [serialNo, date, rate, heads] of entry.lines) {
      assert.match(date, /^\d{4}-\d{2}-\d{2}$/, `${notifNo} ${serialNo}`);
      assert.equal(typeof rate, 'number', `${notifNo} ${serialNo}`);
      const list = heads ? heads.split(' ') : [];
      assert.ok(
        list.every((head) => /^\d{4}(\d{2}){0,2}$/.test(head)),
        `${notifNo} ${serialNo}`,
      );
      // no heading inside another of the same serial: the line would be there twice in effect
      assert.ok(
        !list.some((head, at) => list.some((other, j) => j !== at && head.startsWith(other))),
        `${notifNo} ${serialNo}`,
      );
    }
  }
  // 052/2003 as the notification has it: 15A and 15B of Annexure-I, and the 24 entries of Annexure-VII (79/2018-Customs)
  const [eou] = entryOf('052/2003');
  assert.deepEqual(
    eou.lines.map(([serialNo]) => serialNo),
    ['I-15A', 'I-15B', ...Array.from({ length: 24 }, (_, at) => `VII-${at + 1}`)],
  );
  const annexOf = (serialNo) => eou.lines.find(([one]) => one === serialNo)[3];
  assert.equal(annexOf('VII-10'), '85286200');
  assert.equal(annexOf('VII-2'), '847130 847141 84714900 84715000');
  assert.equal(annexOf('VII-5'), '8517');
  // 011/2026: "5802 to 5811 (except 5804 21 00, 5806 32 00)", "8453 to 8468 (except 8456 90 10)", "9022 90 (except 9022 90 90)"
  const [sez] = entryOf('011/2026');
  const headsOf = (serialNo) => sez.lines.find(([one]) => one === serialNo)[3].split(' ');
  const covers = (serialNo, code) => headsOf(serialNo).some((head) => code.startsWith(head));
  assert.equal(covers('I119', '58042100') || covers('I119', '58063200'), false);
  assert.equal(covers('I119', '58042910') && covers('I119', '58063190') && covers('I119', '58101000'), true);
  assert.equal(covers('I308', '84569010'), false);
  assert.equal(covers('I308', '84569020') && covers('I308', '84681000') && covers('I308', '84541000'), true);
  assert.equal(covers('I449', '90229090'), false);
  // 075/2005 S.No. 116 is "29183020 to 29199090": 2918 30 10 before it and 2920 after it are not in it
  const [singapore] = entryOf('075/2005');
  const in116 = (code) => singapore.lines[0][3].split(' ').some((head) => code.startsWith(head));
  assert.equal(in116('29183010') || in116('29181990') || in116('29201100'), false);
  assert.equal(in116('29183020') && in116('29189100') && in116('29189990') && in116('29199090'), true);
  // serials where iCAFFE has more than the notification gives (5007 under S.No. 90, a range for "8423 10 00 and 8423 90 10") stay out
  assert.equal(
    sez.lines.some(([serialNo]) => serialNo === 'I90' || serialNo === 'I284'),
    false,
  );
});

test('a duty that is a share of the CIF value goes in as a rate; an amount per unit stays a specific duty', () => {
  const added = changesOf({}).filter((change) => change.table === 'AddDutyRates' && !change.id);
  const linesOf = (notifNo) =>
    added.filter((change) => change.values.notifNo === notifNo).map((change) => change.values);
  // printed circuit board tools: 17% of the CIF value, nil for the one producer the notification names
  const tools = linesOf('045/2026');
  assert.deepEqual(
    [...new Set(tools.map((line) => [line.cthSlNo, line.flag, line.rate, line.amount].join(' ')))].sort(),
    ['1 A 0 0', '2 A 17 0', '3 A 17 0'],
  );
  assert.ok(tools.every((line) => line.currency === null && line.uqc === null));
  // mobile covers: US$ 72 a thousand pieces, on the four sub-headings the notification names
  const covers = linesOf('042/2026');
  assert.deepEqual([...new Set(covers.map((line) => line.cth))].sort(), ['392610', '392640', '392690', '851779']);
  assert.ok(
    covers.every((line) => line.flag === 'S' && line.rate === 0 && line.currency === 'USD' && line.uqc === 'THD'),
  );
  assert.deepEqual(
    [...new Set(covers.map((line) => line.amount))].sort((a, b) => a - b),
    [0, 72],
  );
});

test('countervailing duty: every heading of a row gets its own line, and a line that is there is not added again', () => {
  const added = changesOf({}).filter((change) => change.table === 'CvdDutyRates');
  const jute = added.filter((change) => change.values.notifNo === '006/2026').map((change) => change.values);
  // the 15 rows of the notification's table, on its four headings
  assert.equal(jute.length, 60);
  const first = jute.find((line) => line.itemSlNo === '1' && line.cth === '5307');
  assert.deepEqual(
    [first.originCountry, first.exportCountry, first.rate, first.calcMethod, first.producer],
    ['BD', null, 132.36, 'SPECIFIC ON QTY', 'Hasan Jute Mills Limited'],
  );
  // goods of another origin sent from Nepal: no country of origin, Nepal as the country of export
  const viaNepal = jute.find((line) => line.itemSlNo === '15' && line.cth === '6305');
  assert.deepEqual([viaNepal.originCountry, viaNepal.exportCountry, viaNepal.rate], [null, 'NP', 60.54]);
  const there = added.map((change, index) => ({ id: index + 1, ...change.values }));
  assert.deepEqual(
    changesOf({ countervailing: there }).filter((change) => change.table === 'CvdDutyRates'),
    [],
  );
  // a database that has no such table yet: the section is left out and the rest goes on
  const plan = planAll({ ...EMPTY, countervailing: null }, data);
  assert.ok(plan.find((section) => section.title === 'Countervailing duty').skipped);
});

test('the notifications of December 2026: each row of their tables once, and the date decor paper now runs to', () => {
  const rowsOf = (notifNo) => data.antiDumping.add.find((one) => one.notifNo === notifNo).rows;
  const counts = Object.fromEntries(
    ['042/2026', '043/2026', '044/2026', '045/2026', '046/2026'].map((notifNo) => [notifNo, rowsOf(notifNo).length]),
  );
  assert.deepEqual(counts, { '042/2026': 16, '043/2026': 18, '044/2026': 4, '045/2026': 9, '046/2026': 5 });
  for (const notifNo of Object.keys(counts)) {
    const keys = rowsOf(notifNo).map((row) => row.slice(0, 5).join('~'));
    assert.equal(new Set(keys).size, keys.length, `${notifNo} has a row twice`);
    // a row names the country of origin or the country of export, never both and never neither
    assert.ok(
      rowsOf(notifNo).every((row) => Boolean(row[3]) !== Boolean(row[4])),
      `${notifNo}: country of origin / export`,
    );
  }
  // 41/2026-Customs (ADD): the duty on decor paper from China runs to 26 June 2027
  assert.equal(data.antiDumping.dates['077/2021'].endDate, '2027-06-26');
  // what the jute rows print as their two parts adds up to the duty of the row
  for (const [slNo, , , , total, , note] of data.countervailing.add.find((one) => one.notifNo === '006/2026').rows) {
    const [subsidy, tax] = note.match(/[\d.]+/g).map(Number);
    assert.ok(Math.abs(subsidy + tax - total) < 0.005, `jute S.No. ${slNo}`);
  }
});

test('152/2009 serial 233A: the safeguard rate on its eight tariff items, and not yet the serial of a year later', () => {
  const notifications = JSON.parse(
    fs.readFileSync(new URL('../scripts/data/notificationLines.json', import.meta.url), 'utf8'),
  );
  const korea = notifications.notificationLines.find((one) => one.type === 'CUSTOM' && one.notifNo === '152/2009');
  const [serialNo, from, rate, heads, description] = korea.lines.find(([serial]) => serial === '233A');
  assert.deepEqual([serialNo, from, rate, heads.split(' ').length], ['233A', '2026-12-18', 7.5, 8]);
  // the description goes into a column of 255 letters
  assert.ok(description.length <= 255);
  // 233B (5.625%) starts on 18-Dec-2027; the master offers every line it has, so it is added when its time comes
  assert.equal(
    korea.lines.some(([serial]) => serial === '233B'),
    false,
  );
});
