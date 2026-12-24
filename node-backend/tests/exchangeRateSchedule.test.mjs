// The daily reading of the CBIC exchange rates: when it is due, and what may be typed as a time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanTimes, isDue, lastSlot, nextSlot, timesProblem } from '../src/utils/customs/exchangeRateSchedule.js';

const TIMES = ['07:00', '19:00'];
const india = (text) => Date.parse(`${text}:00+05:30`);
const due = (now, okAt, triedAt) =>
  isDue({
    times: TIMES,
    now: india(now),
    okAt: okAt && new Date(india(okAt)).toISOString(),
    triedAt: triedAt && new Date(india(triedAt)).toISOString(),
  });

test('the times are Indian time, also around midnight', () => {
  assert.equal(lastSlot(TIMES, india('2026-12-23T07:00')), india('2026-12-23T07:00'));
  assert.equal(lastSlot(TIMES, india('2026-12-23T00:10')), india('2026-12-22T19:00'));
  assert.equal(nextSlot(TIMES, india('2026-12-23T07:00')), india('2026-12-23T19:00'));
  assert.equal(nextSlot(TIMES, india('2026-12-31T23:59')), india('2027-01-01T07:00'));
});

test('read once at each time, made up after the server was off, tried again after a failure', () => {
  assert.equal(due('2026-12-23T06:59', '2026-12-22T19:01', '2026-12-22T19:01'), false);
  assert.equal(due('2026-12-23T07:02', '2026-12-22T19:01', '2026-12-22T19:01'), true);
  assert.equal(due('2026-12-23T07:10', '2026-12-23T07:02', '2026-12-23T07:02'), false);
  // the server was off for days
  assert.equal(due('2026-12-23T14:00', '2026-12-12T19:00', '2026-12-12T19:00'), true);
  assert.equal(due('2026-12-23T14:00', null, null), true);
  // failed at 07:02: not at 07:20, again from 07:32
  assert.equal(due('2026-12-23T07:20', '2026-12-22T19:01', '2026-12-23T07:02'), false);
  assert.equal(due('2026-12-23T07:32', '2026-12-22T19:01', '2026-12-23T07:02'), true);
  // a failure before the time does not hold up the reading at the time
  assert.equal(due('2026-12-23T07:00', '2026-12-22T07:01', '2026-12-23T06:50'), true);
});

test('wrong times are refused, right ones are sorted and kept once', () => {
  assert.deepEqual(cleanTimes(['19:00', '07:00', '19:00', '25:00', '']), TIMES);
  assert.equal(timesProblem(TIMES), '');
  assert.match(timesProblem([]), /at least one/);
  assert.match(timesProblem(['07:00', '']), /blank/);
  assert.match(timesProblem(['24:00']), /24:00/);
  assert.match(timesProblem(['01:00', '02:00', '03:00', '04:00', '05:00']), /At most 4/);
});
