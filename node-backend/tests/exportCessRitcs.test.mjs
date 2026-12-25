// Cess [Y/N] of a Shipping Bill item by its RITC, as iCAFFE sets it.
// Run: node --test tests/exportCessRitcs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cessFlagForRitc, cessRitcCount, isCessRitc } from '../../frontend/src/utils/exportCessRitcs.js';

test('the list is the one read from iCAFFE', () => {
  assert.equal(cessRitcCount(), 553);
  const source = fs.readFileSync(new URL('../../frontend/src/utils/exportCessRitcs.js', import.meta.url), 'utf8');
  const codes = source.match(/\b\d{8}\b/g);
  assert.equal(codes.length, 553);
  assert.equal(new Set(codes).size, 553, 'a RITC twice');
  // the same text iCAFFE's answers were joined into: its characters add up to this
  let checksum = 0;
  for (const letter of codes.join(',')) checksum = (checksum * 31 + letter.charCodeAt(0)) >>> 0;
  assert.equal(checksum, 903150935);
  const perChapter = {};
  for (const code of codes) perChapter[code.slice(0, 2)] = (perChapter[code.slice(0, 2)] || 0) + 1;
  assert.deepEqual(perChapter, {
    '05': 2,
    '08': 2,
    10: 5,
    17: 10,
    23: 37,
    26: 24,
    41: 50,
    43: 2,
    46: 2,
    52: 10,
    53: 5,
    56: 2,
    58: 2,
    59: 1,
    63: 11,
    72: 328,
    73: 59,
    85: 1,
  });
});

test('a cess RITC gets Y, any other complete RITC gets N', () => {
  assert.equal(cessFlagForRitc('52010011'), 'Y'); // raw cotton
  assert.equal(cessFlagForRitc('26011111'), 'Y'); // iron ore
  assert.equal(cessFlagForRitc('1006 3010'), 'Y'); // rice
  assert.equal(cessFlagForRitc(72083610), 'Y'); // hot rolled steel
  assert.equal(cessFlagForRitc('62064000'), 'N');
  assert.equal(cessFlagForRitc('85177990'), 'N');
  assert.equal(isCessRitc('52010011'), true);
  assert.equal(isCessRitc('62064000'), false);
});

test('nothing is said while the RITC is not complete', () => {
  assert.equal(cessFlagForRitc(''), '');
  assert.equal(cessFlagForRitc('5201'), '');
  assert.equal(cessFlagForRitc('5201001'), '');
  assert.equal(cessFlagForRitc(undefined), '');
  assert.equal(cessFlagForRitc('520100112'), '');
});
