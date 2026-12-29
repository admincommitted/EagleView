// Brand rate of drawback: the DBK numbers 9801 and 9807 + schedule number are answered from the schedule itself.
// Run: node --test tests/exportBrandRateDbk.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NO_AIR_LINE,
  brandRateLineOf,
  dbkLineOf,
  dbkLinesOfType,
  isBrandRateDbk,
  scheduleNoOfBrandRate,
} from '../../frontend/src/utils/exportBrandRateDbk.js';

// lines as /masters/drawbacks gives them (rates of December 2026)
const schedule = [
  {
    id: 1,
    tariffItem: '84',
    schemeCode: '8467B',
    description: 'Tools for working in the hand',
    drawbackRate: 1.5,
    drawbackRateSpec: 0,
    drawbackCap: 0,
    uqc: '',
  },
  {
    id: 2,
    tariffItem: '62',
    schemeCode: '62040303B',
    description: 'Trousers of cotton',
    drawbackRate: 2.9,
    drawbackRateSpec: 0,
    drawbackCap: 40.2,
    uqc: 'PCS',
  },
  {
    id: 3,
    tariffItem: '87',
    schemeCode: '870899B',
    description: 'Others',
    drawbackRate: 2,
    drawbackRateSpec: 0,
    drawbackCap: 0,
    uqc: '',
  },
];
const numbers = (lines) => lines.map((line) => line.schemeCode);

test('a schedule number is found as before: itself, or with the suffix B', () => {
  assert.equal(dbkLineOf(schedule, '8467B'), schedule[0]);
  assert.equal(dbkLineOf(schedule, ' 870899 '), schedule[2]);
  assert.equal(dbkLineOf(schedule, '62040303b'), schedule[1]);
  assert.equal(dbkLineOf(schedule, '999999B'), null);
  assert.equal(dbkLineOf(schedule, ''), null);
  assert.equal(dbkLineOf(null, '8467B'), null);
});

test('9807 + schedule number is paid at the rate of that line (iCAFFE sea jobs 31012 and 31057: 98078467B)', () => {
  const line = dbkLineOf(schedule, '98078467B');
  assert.deepEqual(
    [line.schemeCode, line.drawbackRate, line.drawbackCap, line.uqc, line.isBrandRate, line.id],
    ['98078467B', 1.5, 0, '', true, 'brand-1'],
  );
  // the cap and the unit come along, and the suffix B is added as on a schedule number
  const capped = dbkLineOf(schedule, '980762040303b');
  assert.deepEqual(
    [capped.schemeCode, capped.drawbackRate, capped.drawbackCap, capped.uqc],
    ['980762040303B', 2.9, 40.2, 'PCS'],
  );
  assert.equal(dbkLineOf(schedule, '9807870899').schemeCode, '9807870899B');
  // the schedule line itself is not changed
  assert.equal(schedule[0].schemeCode, '8467B');
});

test('a 9807 number without a schedule line behind it is not known', () => {
  assert.equal(dbkLineOf(schedule, '98079999B'), null);
  assert.equal(dbkLineOf(schedule, '9807'), null);
  assert.equal(dbkLineOf([], '98078467B'), null);
});

test('9801 is the brand rate of goods without an all-industry rate: known, with no rate of its own', () => {
  assert.equal(dbkLineOf(schedule, '9801'), NO_AIR_LINE);
  assert.equal(dbkLineOf([], '9801'), NO_AIR_LINE);
  assert.deepEqual([NO_AIR_LINE.drawbackRate, NO_AIR_LINE.drawbackRateSpec, NO_AIR_LINE.drawbackCap], [0, 0, 0]);
});

test('a 98.. line the master itself holds is used as it is', () => {
  const own = {
    id: 9,
    tariffItem: '84',
    schemeCode: '98078467B',
    drawbackRate: 1.2,
    drawbackRateSpec: 0,
    drawbackCap: 0,
    uqc: '',
  };
  const master = [...schedule, own];
  assert.equal(dbkLineOf(master, '98078467B'), own);
  // ... and is not made a second time for the list
  const branded = numbers(dbkLinesOfType(master, 'Branded'));
  assert.deepEqual(branded, ['98078467B', '9801', '980762040303B', '9807870899B']);
  assert.equal(dbkLinesOfType(master, 'Branded')[0], own);
});

test('the DBK No list by Drawback Type', () => {
  assert.deepEqual(numbers(dbkLinesOfType(schedule, 'Standard')), ['8467B', '62040303B', '870899B']);
  assert.deepEqual(numbers(dbkLinesOfType(schedule, 'Branded')), ['9801', '98078467B', '980762040303B', '9807870899B']);
  assert.deepEqual(numbers(dbkLinesOfType(schedule, 'All')), [
    '8467B',
    '62040303B',
    '870899B',
    '9801',
    '98078467B',
    '980762040303B',
    '9807870899B',
  ]);
  // a line known only by its tariff item has no number to put 9807 before
  const onlyItem = [{ id: 5, tariffItem: '6109', schemeCode: '', drawbackRate: 2.1 }];
  const numberOf = (line) => line.schemeCode || line.tariffItem;
  assert.deepEqual(dbkLinesOfType(onlyItem, 'Branded', numberOf).map(numberOf), ['9801']);
  assert.deepEqual(dbkLinesOfType(null, 'All'), [NO_AIR_LINE]);
});

test('the small helpers', () => {
  assert.equal(isBrandRateDbk('98078467B'), true);
  assert.equal(isBrandRateDbk(' 9801 '), true);
  assert.equal(isBrandRateDbk('870899B'), false);
  assert.equal(scheduleNoOfBrandRate('9807870899b'), '870899B');
  assert.equal(scheduleNoOfBrandRate('9807'), '');
  assert.equal(scheduleNoOfBrandRate('870899B'), '');
  assert.equal(brandRateLineOf({ schemeCode: '0409B' }).id, 'brand-0409B');
});
