// The daily log: what is counted of each API call, and the text of the day's file (src/utils/daily-log).
// Run: node --test tests/dailyLog.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { asyncHandler } from '../src/core/http/asyncHandler.js';
import { errorHandler } from '../src/middlewares/errorHandler.middleware.js';
import { countRequests } from '../src/middlewares/requestStats.middleware.js';
import { scrubInternalErrors } from '../src/middlewares/security.middleware.js';
import { dayReport } from '../src/utils/daily-log/dayReport.js';
import { continueDay, emptyDay, noteRequest, todayStats, whenDayEnds } from '../src/utils/daily-log/dayStats.js';

const at = (text) => new Date(`2026-12-31T${text}:00`);
const call = (values) => ({ route: 'GET /api/jobs', milliseconds: 40, status: 200, isCancelled: false, ...values });

function startAt(day) {
  whenDayEnds(() => {});
  continueDay(emptyDay(day));
}

test('calls, slow calls, users and errors are counted by route', () => {
  startAt('2026-12-31');
  noteRequest(call({ userId: 1 }), at('10:00'));
  noteRequest(call({ userId: 1, milliseconds: 2500 }), at('10:05'));
  noteRequest(call({ userId: 2, status: 500, errorText: 'Invalid\n column' }), at('11:00'));
  noteRequest(call({ isCancelled: true }), at('11:01'));
  const stats = todayStats(at('11:02'));
  assert.equal(stats.requests, 4);
  assert.deepEqual(stats.routes['GET /api/jobs'], { calls: 4, totalMs: 2620, maxMs: 2500, slow: 1 });
  assert.deepEqual(stats.userIds, [1, 2]);
  assert.equal(stats.cancelled, 1);
  assert.equal(stats.hours[10], 2);
  assert.deepEqual(stats.failures['500 GET /api/jobs'], {
    status: 500,
    route: 'GET /api/jobs',
    count: 1,
    lastTime: '11:00',
    text: 'Invalid column',
  });
});

test('the slowest calls are kept, slowest first, and not more than fifteen', () => {
  startAt('2026-12-31');
  for (let number = 1; number <= 30; number += 1) noteRequest(call({ milliseconds: 1000 + number }), at('12:00'));
  const { slowest } = todayStats(at('12:00'));
  assert.equal(slowest.length, 15);
  assert.equal(slowest[0].milliseconds, 1030);
  assert.equal(slowest[14].milliseconds, 1016);
});

test('a new day hands the finished one over and begins at zero', () => {
  startAt('2026-12-30');
  let finished;
  whenDayEnds((stats) => {
    finished = stats;
  });
  todayStats(new Date('2026-12-30T23:00:00')).requests = 7;
  noteRequest(call(), at('00:01'));
  assert.equal(finished.day, '2026-12-30');
  assert.equal(finished.requests, 7);
  assert.equal(todayStats(at('00:02')).requests, 1);
});

test('the report can be written for an empty day', () => {
  assert.match(
    dayReport(emptyDay('2026-12-31'), '09:00'),
    /EAGLEVIEW DAILY LOG {3}2026-12-31[\s\S]*SERVER ERRORS\n-+\n {2}none/,
  );
});

test('a route is named by its pattern: no job number, name or search text reaches the log', async () => {
  const today = new Date();
  startAt(
    [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((part) => String(part).padStart(2, '0')).join('-'),
  );
  const router = express.Router();
  router.get('/', (req, res) => res.json({}));
  router.get('/:jobNo/items', async (req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    res.json({});
  });
  router.get(
    '/:jobNo/broken',
    asyncHandler(async () => {
      throw new Error('Invalid column name');
    }),
  );
  const app = express();
  app.use('/api', countRequests);
  app.use('/api', scrubInternalErrors);
  app.use('/api/jobs', router);
  app.use('/api', (req, res) => res.status(404).json({}));
  app.use(errorHandler);
  const server = await new Promise((resolve) => {
    const started = app.listen(0, () => resolve(started));
  });
  const root = `http://127.0.0.1:${server.address().port}/api`;
  const silenced = console.error;
  console.error = () => {};
  try {
    for (const path of ['/jobs?search=Sharma', '/jobs/EXP-77/items', '/jobs/EXP-77/broken', '/nothing/Sharma/77'])
      await (await fetch(root + path)).text();
    await new Promise((resolve) => setTimeout(resolve, 50));
  } finally {
    console.error = silenced;
    server.close();
  }
  const stats = todayStats();
  assert.deepEqual(Object.keys(stats.routes).sort(), [
    'GET /api/jobs',
    'GET /api/jobs/:jobNo/broken',
    'GET /api/jobs/:jobNo/items',
    'GET /api/nothing/...',
  ]);
  assert.equal(stats.failures['500 GET /api/jobs/:jobNo/broken'].text, 'Invalid column name');
  assert.doesNotMatch(dayReport(stats, '10:00'), /Sharma|EXP-77/);
});
