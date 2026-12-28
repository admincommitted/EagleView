// The duty flag of a tariff line / notification serial (Advalorem, Specific, Sum, Difference, Lower, Higher), on the
// screen (frontend/src/utils/dutyFlags.js) and on the server (src/utils/customs/dutyFlags.js).
// Run: node --test tests/dutyFlags.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as screen from '../../frontend/src/utils/dutyFlags.js';
import * as server from '../src/utils/customs/dutyFlags.js';

const SPELLINGS = [
  'A',
  'Advalorem',
  'ad-valorem',
  'P',
  'S',
  'Specific',
  'Q',
  '+',
  'Sum',
  'B',
  'BOTH',
  '-',
  'Difference',
  'D',
  'L',
  'Lower',
  'MIN',
  'H',
  'Higher',
  'MAX',
  'whichever is higher',
  'N',
  'New Type',
  'X',
  'Custom Cess',
  'BLANK',
  '',
  null,
  'ZZ',
];

test('every spelling of a flag is one word and one letter, the same on the screen and on the server', () => {
  for (const spelling of SPELLINGS) {
    assert.equal(screen.flagWord(spelling), server.flagWord(spelling), `word of ${spelling}`);
    assert.equal(screen.basisLetterOf(spelling), server.basisLetterOf(spelling), `letter of ${spelling}`);
  }
  assert.deepEqual(['H', 'Higher', 'MAX'].map(screen.flagWord), ['HIGHER', 'HIGHER', 'HIGHER']);
  // iCAFFE's signs: "+" is the two added, "-" the rate less the amount. Read by the first letter, "SUM" was Specific.
  assert.deepEqual(['+', 'SUM', 'B', '-', 'DIFFERENCE'].map(screen.basisLetterOf), ['B', 'B', 'B', 'D', 'D']);
  assert.deepEqual(['A', 'S', 'L', 'H'].map(screen.basisLetterOf), ['A', 'S', 'L', 'H']);
  // nothing to work a duty out with: the item screen then decides from the rates it has
  assert.deepEqual(['BLANK', '', 'N', 'X', 'ZZ'].map(screen.basisLetterOf), ['', '', '', '', '']);
});

test("the lists are iCAFFE's: seven flags on a tariff line, no Sum on a notification", () => {
  assert.deepEqual(
    screen.TARIFF_FLAGS.map((flag) => flag.value),
    ['ADVALOREM', 'SPECIFIC', 'SUM', 'DIFFERENCE', 'LOWER', 'HIGHER', 'BLANK'],
  );
  assert.deepEqual(
    screen.NOTIFICATION_FLAGS.map((flag) => flag.value),
    ['ADVALOREM', 'SPECIFIC', 'DIFFERENCE', 'LOWER', 'HIGHER', 'NEW_TYPE', 'CUSTOM_CESS', 'BLANK'],
  );
  for (const flag of [...screen.TARIFF_FLAGS, ...screen.NOTIFICATION_FLAGS])
    assert.equal(screen.flagWord(flag.value), flag.value);
});

test('a flag opens the boxes iCAFFE opens, and a changed flag empties the ones it closes', () => {
  assert.deepEqual(screen.sidesOfFlag('ADVALOREM'), { rate: true, amount: false });
  assert.deepEqual(screen.sidesOfFlag('SPECIFIC'), { rate: false, amount: true });
  for (const flag of ['SUM', 'DIFFERENCE', 'LOWER', 'HIGHER', 'BLANK', ''])
    assert.deepEqual(screen.sidesOfFlag(flag), { rate: true, amount: true });
  const row = { dutyCategory: 'BCD', calculationFlag: 'HIGHER', rate: 20, amount: 115, uqc: 'KGS' };
  assert.deepEqual(screen.withFlag(row, 'ADVALOREM'), { ...row, calculationFlag: 'ADVALOREM', amount: '', uqc: '' });
  assert.deepEqual(screen.withFlag(row, 'SPECIFIC'), { ...row, calculationFlag: 'SPECIFIC', rate: '' });
  assert.deepEqual(screen.withFlag(row, 'LOWER'), { ...row, calculationFlag: 'LOWER' });
  const serial = { dutyFlag: 'LOWER', dutyRate: 10, dutyAmount: 35, dutyUqc: 'KGS', cvdRate: 4 };
  const names = { flag: 'dutyFlag', rate: 'dutyRate', amount: 'dutyAmount', uqc: 'dutyUqc' };
  assert.deepEqual(screen.withFlag(serial, 'ADVALOREM', names), {
    ...serial,
    dutyFlag: 'ADVALOREM',
    dutyAmount: '',
    dutyUqc: '',
  });
});

test('a duty line that lacks what its flag needs is named, on the screen and on the server alike', () => {
  const lines = [
    [{ flag: 'ADVALOREM', rate: 0 }, ''],
    [{ flag: 'ADVALOREM', rate: '' }, 'BCD: Advalorem needs the rate %'],
    [{ flag: 'SPECIFIC', amount: 115, uqc: 'KGS' }, ''],
    [{ flag: 'SPECIFIC', amount: 0, uqc: 'KGS' }, 'BCD: Specific needs the amount per unit'],
    [{ flag: 'SPECIFIC', amount: 115, uqc: '' }, 'BCD: Specific needs the unit (UQC) of the amount'],
    [{ flag: 'HIGHER', rate: 20, amount: 115, uqc: 'KGS' }, ''],
    [{ flag: 'HIGHER', rate: 20, amount: '', uqc: '' }, 'BCD: Higher needs both the rate % and the amount per unit'],
    [{ flag: '+', rate: '', amount: 115, uqc: 'KGS' }, 'BCD: Sum needs both the rate % and the amount per unit'],
    [{ flag: 'DIFFERENCE', rate: 20, amount: 115, uqc: '' }, 'BCD: the amount needs its unit (UQC)'],
    [{ flag: 'BLANK' }, ''],
    [{ flag: '' }, 'BCD: choose the flag'],
  ];
  for (const [line, problem] of lines) {
    assert.equal(screen.dutyLineProblem(line, 'BCD'), problem);
    assert.equal(server.dutyLineProblem(line, 'BCD'), problem);
  }
});

test('the server keeps only the side a flag uses, and a rate that was not given stays not given', () => {
  assert.deepEqual(server.tidyDutyLine({ flag: 'h', rate: '20', amount: '115', uqc: 'kgs' }), {
    flag: 'HIGHER',
    rate: 20,
    amount: 115,
    uqc: 'KGS',
  });
  assert.deepEqual(server.tidyDutyLine({ flag: 'A', rate: 7.5, amount: 115, uqc: 'KGS' }), {
    flag: 'ADVALOREM',
    rate: 7.5,
    amount: 0,
    uqc: '',
  });
  assert.deepEqual(server.tidyDutyLine({ flag: 'S', rate: 20, amount: 35, uqc: 'kgs' }), {
    flag: 'SPECIFIC',
    rate: null,
    amount: 35,
    uqc: 'KGS',
  });
  assert.deepEqual(server.tidyDutyLine({ flag: 'BLANK', rate: null, amount: null, uqc: null }), {
    flag: 'BLANK',
    rate: null,
    amount: 0,
    uqc: '',
  });
  assert.deepEqual(server.tidyDutyLine({ flag: 'ADVALOREM', rate: 0 }), {
    flag: 'ADVALOREM',
    rate: 0,
    amount: 0,
    uqc: '',
  });
});

test('a duty line reads in a list as the tariff says it', () => {
  assert.equal(screen.dutyText({ flag: 'ADVALOREM', rate: 7.5 }), '7.5%');
  assert.equal(screen.dutyText({ flag: 'SPECIFIC', rate: 0, amount: 35, uqc: 'kgs' }), 'Rs 35 / KGS');
  assert.equal(
    screen.dutyText({ flag: 'HIGHER', rate: '20.00', amount: '115.00', uqc: 'KGS' }),
    '20% or Rs 115 / KGS (higher)',
  );
  assert.equal(screen.dutyText({ flag: 'LOWER', rate: 10, amount: 50, uqc: 'PCS' }), '10% or Rs 50 / PCS (lower)');
  assert.equal(screen.dutyText({ flag: 'SUM', rate: 10, amount: 50, uqc: 'PCS' }), '10% + Rs 50 / PCS');
  assert.equal(screen.dutyText({ flag: 'DIFFERENCE', rate: 10, amount: 50, uqc: 'PCS' }), '10% less Rs 50 / PCS');
  assert.equal(screen.dutyText({ flag: 'ADVALOREM', rate: 0 }), '0%');
  assert.equal(screen.dutyText({ flag: 'BLANK', rate: null }), '-');
});
