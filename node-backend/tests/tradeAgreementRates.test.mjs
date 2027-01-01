// The trade agreement tables of 1 January 2027: what the list says, and what the update does with the master.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { linesOf, readDuty, tradeAgreementGroups } from '../scripts/tradeAgreementPlan.js';

const data = JSON.parse(fs.readFileSync(new URL('../scripts/data/tradeAgreementRates.json', import.meta.url), 'utf8'));
const of = (notifNo) => data.notifications.find((one) => one.notifNo === notifNo);
const linesFor = (notifNo) => linesOf(of(notifNo), data.effectiveDate);
const line = (notifNo, serialNo, duty = 'BCD', head = undefined) =>
  linesFor(notifNo).find(
    (one) => one.serialNo === serialNo && one.itemDescription.startsWith(duty) && (!head || one.tariffHead === head),
  );
const headers = [
  ...data.notifications.map((one, at) => ({ id: at + 1, type: 'CUSTOM', notifNo: one.notifNo, isActive: 1 })),
  { id: 50, type: 'CUSTOM', notifNo: '030/2026', isActive: 1 },
  { id: 51, type: 'ADD', notifNo: '032/2026', isActive: 1 },
];
const changesOf = (masters) =>
  tradeAgreementGroups({ allHeaders: headers, notifCountries: [], agreementLines: [], ...masters }, data).map(
    ([, changes]) => changes,
  );

test('each table has as many serials as its notification prints', () => {
  assert.deepEqual(
    data.notifications.map((one) => [one.amendedBy, one.table.length]),
    [
      ['41/2026-Customs', 8693],
      ['42/2026-Customs', 8547],
      ['43/2026-Customs', 11105],
      ['44/2026-Customs', 10129],
      ['45/2026-Customs', 10159],
      ['46/2026-Customs', 10419],
    ],
  );
});

test('every line can be kept: a real tariff heading, a rate that fits, no line there twice', () => {
  for (const { notifNo } of data.notifications) {
    const seen = new Set();
    for (const one of linesFor(notifNo)) {
      assert.match(one.tariffHead, /^\d{4}(\d{2}){0,2}$/, `${notifNo} ${one.serialNo}`);
      assert.ok(one.dutyRate === null || (one.dutyRate >= 0 && one.dutyRate <= 150), `${notifNo} ${one.serialNo}`);
      assert.ok(one.itemDescription.length <= 250);
      const key = [one.serialNo, one.tariffHead, one.itemDescription.split(':')[0]].join('~');
      assert.ok(!seen.has(key), `${notifNo} ${key} twice`);
      seen.add(key);
    }
  }
});

test('rates read off the notifications', () => {
  assert.equal(line('062/2022', 'I10').dutyRate, 4.3); // 0301 19 00
  assert.equal(line('062/2022', 'II1', 'AIDC').dutyRate, 8.6);
  assert.equal(line('029/2026', 'I6942', 'BCD', '68022110').dutyRate, 16); // marble slab
  assert.equal(line('029/2026', 'I6942', 'AIDC', '68022110').dutyRate, 16);
  assert.equal(line('029/2026', 'III1(iii)', 'BCD', '87032499').dutyRate, 12.5);
  assert.equal(line('029/2026', 'III2o', 'BCD', '87041010').dutyRate, 19.6);
  assert.equal(line('032/2026', 'IV2').conditionNo, '1 and 3');
  assert.equal(line('041/2025', 'II1(b)', 'AIDC').dutyRate, 65);
  assert.equal(line('043/2025', '10129').tariffHead, '97069000');
  assert.equal(line('042/2025', '567', 'AIDC').dutyRate, 5.25); // 1511 10 00
});

test('a duty with an amount per unit keeps both sides and says it in words', () => {
  assert.deepEqual(readDuty('7.14 H 46.4 SQM'), {
    dutyRate: 7.14,
    dutyFlag: 'HIGHER',
    dutyAmount: 46.4,
    dutyUqc: 'SQM',
    inWords: '7.14% or Rs 46.4/SQM whichever is higher',
  });
  assert.equal(line('062/2022', 'I963').dutyFlag, 'SPECIFIC'); // electricity, Rs 286 per 1000 kWh
  const three = line('032/2026', 'I4351');
  assert.equal(three.dutyRate, null); // three ways to work it out: left to the person
  assert.match(three.itemDescription, /whichever is highest$/);
  assert.throws(() => readDuty('about 5'));
});

test('the old table goes out whole, lines of a table that was not replaced stay, and a second run finds nothing', () => {
  const old = [
    { id: 1, headerId: 1, serialNo: 'I9', tariffHead: '03011900', dutyRate: 8.6, itemDescription: 'BCD' },
    { id: 2, headerId: 1, serialNo: 'III1', tariffHead: '07134000', dutyRate: 50, itemDescription: 'SAPTA' },
  ];
  const [links, ended, tables] = changesOf({ agreementLines: old });
  assert.deepEqual(
    links.map((one) => one.values.countryCode),
    ['NZ'],
  );
  assert.deepEqual(
    ended.map((one) => one.id),
    [50],
  );
  const australia = tables.find((one) => one.headerId === 1);
  assert.deepEqual(
    australia.oldLines.map((one) => one.id),
    [1],
  );
  assert.match(australia.label, /03011900 8\.6% -> 4\.3%/);

  const after = tables.flatMap(({ headerId, newLines }) => newLines.map((one) => ({ ...one, headerId })));
  const second = tradeAgreementGroups(
    {
      allHeaders: headers.map((one) => (one.id === 50 ? { ...one, isActive: 0 } : one)),
      notifCountries: [{ notifNo: '032/2026', countryCode: 'NZ', isActive: 1 }],
      // as SQL Server gives them back: decimals as text, the date as a Date
      agreementLines: [
        old[1],
        ...after.map((one) => ({
          ...one,
          dutyRate: one.dutyRate === null ? null : one.dutyRate.toFixed(2),
          dutyAmount: one.dutyAmount === null ? null : one.dutyAmount.toFixed(2),
          effectiveDate: new Date(one.effectiveDate),
        })),
      ],
    },
    data,
  );
  assert.deepEqual(
    second.map(([, changes]) => changes.length),
    [0, 0, 0],
  );
});

test('a notification that is not in the master is left alone', () => {
  assert.deepEqual(
    changesOf({ allHeaders: [] }).map((changes) => changes.length),
    [1, 0, 0],
  );
});
