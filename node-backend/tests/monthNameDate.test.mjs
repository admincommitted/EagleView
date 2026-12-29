// Dates written with the month's name in an uploaded sheet. SheetJS 0.20 hands such a cell of a CSV file over as the
// text that was typed (the older one turned it into a day number), so the date readers take that text themselves.
// Run: node --test tests/monthNameDate.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { monthNameDate } from '../../frontend/src/utils/monthNameDate.js';

test('the usual ways of writing a date with the month name', () => {
  for (const typed of [
    '26-Dec-2026',
    '26-DEC-2026',
    '26 Dec 2026',
    '26/Dec/2026',
    '26.Dec.2026',
    '26-Dec-26',
    '26 December 2026',
    'Dec 26, 2026',
    'December 26 2026',
    '26-Dec-2026 10:30',
    '  26-Dec-2026  ',
  ]) {
    assert.equal(monthNameDate(typed), '2026-12-26', typed);
  }
  assert.equal(monthNameDate('1-Jan-2027'), '2027-01-01');
  assert.equal(monthNameDate('05 Sept 2026'), '2026-09-05');
  assert.equal(monthNameDate('31-Mar-27'), '2027-03-31');
});

test('what is not such a date stays out', () => {
  for (const typed of [
    '',
    null,
    undefined,
    '26/12/2026',
    '2026-12-26',
    '46382',
    46382,
    'MAR 2026',
    'Jan-27',
    '26-Xyz-2026',
    '26 Marble 2026',
    '32-Dec-2026',
    '0-Dec-2026',
    '5 KGS',
    'LADIES BLOUSE 100% COTTON',
  ]) {
    assert.equal(monthNameDate(typed), '', String(typed));
  }
});
