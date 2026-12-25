// A date typed into a date box (frontend/src/utils/typedDate.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { dateFromText, isSensibleYear, typedDateText, withFullYear } from '../../frontend/src/utils/typedDate.js';

test('digits alone get their dashes as they are typed', () => {
  const shown = ['2', '20', '201', '2012', '20122', '201220', '2012202', '20122026'].map(typedDateText);
  assert.deepEqual(shown, ['2', '20', '20-1', '20-12', '20-12-2', '20-12-20', '20-12-202', '20-12-2026']);
  assert.equal(typedDateText('201220261'), '20-12-2026'); // no more than a date
});

test('a date already with dashes stays as it is, and can be shortened again', () => {
  assert.equal(typedDateText('20-12-2026'), '20-12-2026');
  assert.equal(typedDateText('20-12-202'), '20-12-202');
  assert.equal(typedDateText('20-1'), '20-1');
  assert.equal(typedDateText('20-'), '20');
  assert.equal(typedDateText(''), '');
  assert.equal(typedDateText(undefined), '');
});

test('any separator is taken, and a one-digit day or month gets its 0', () => {
  assert.equal(typedDateText('20/12/2026'), '20-12-2026');
  assert.equal(typedDateText('20.12.2026'), '20-12-2026');
  assert.equal(typedDateText('5/1/2026'), '05-01-2026');
  assert.equal(typedDateText('5/'), '05');
  assert.equal(typedDateText('05/1/'), '05-01');
  assert.equal(typedDateText('5 1 26'), '05-01-26');
  assert.equal(typedDateText('ab20x'), '20');
});

test('a two-digit year gets its century when the box is left', () => {
  assert.equal(withFullYear('20-12-26'), '20-12-2026');
  assert.equal(withFullYear('20-12-2026'), '20-12-2026');
  assert.equal(withFullYear('20-12'), '20-12');
  assert.equal(withFullYear(''), '');
});

test('a full text gives its date, and only a date of the calendar', () => {
  const date = dateFromText('05-01-2026');
  assert.deepEqual([date.getFullYear(), date.getMonth() + 1, date.getDate()], [2026, 1, 5]);
  assert.equal(dateFromText('31-02-2026'), null);
  assert.equal(dateFromText('40-13-2026'), null);
  assert.equal(dateFromText('05-01-26'), null);
  assert.equal(dateFromText('05-01-0026'), null);
  assert.equal(dateFromText(''), null);
});

test('a year still being typed is not a date yet', () => {
  assert.equal(isSensibleYear(2), false);
  assert.equal(isSensibleYear(202), false);
  assert.equal(isSensibleYear(2026), true);
  assert.equal(isSensibleYear(1999), true);
});
