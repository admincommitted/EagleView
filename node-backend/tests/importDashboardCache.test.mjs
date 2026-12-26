// The import dashboard's figures take about 2 seconds to read on the live database, so the server keeps them for a
// short while. These checks need no database (the SELECTs are answered here).
//   node --test tests/importDashboardCache.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { sequelize } from '../src/config/database.js';
import { importLiveTracking } from '../src/modules/customs/import-dashboard/importDashboard.service.js';
import { clearImportTrackingOnWrite } from '../src/modules/customs/import-dashboard/importDashboard.controller.js';

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

const jobs = [
  { id: 1, jobNo: 'NDL/AI/1', status: 'DRAFT', createdAt: '2026-12-01 10:00:00', updatedAt: '2026-12-01 10:00:00' },
];
let reads = 0;
let jobRead = Promise.resolve();

sequelize.query = async (sql) => {
  if (sql.includes('sys.columns')) return ['id', 'jobNo', 'status', 'createdAt', 'updatedAt'].map((name) => ({ name }));
  if (sql.includes('count(*)')) return [{ n: jobs.length }];
  if (sql.startsWith('SELECT TOP')) {
    reads += 1;
    await jobRead;
    return jobs.map((job) => ({ ...job }));
  }
  return [];
};

const backgroundWork = () => new Promise((resolve) => setTimeout(resolve, 50));
const answered = (method) => {
  const res = new EventEmitter();
  clearImportTrackingOnWrite({ method }, res, () => {});
  res.emit('finish');
};

test('the figures are kept: fresh ones as they are, older ones while new ones are read', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });

  const first = await importLiveTracking();
  assert.equal(first.summary.total, 1);
  assert.equal(reads, 1);

  // inside 30 seconds: the same figures, nothing read
  t.mock.timers.tick(20 * SECOND_MS);
  assert.equal(await importLiveTracking(), first);
  assert.equal(reads, 1);

  // two minutes old: given at once, and read again for the next call
  jobs.push({
    id: 2,
    jobNo: 'NDL/AI/2',
    status: 'DRAFT',
    createdAt: '2026-12-02 10:00:00',
    updatedAt: '2026-12-02 10:00:00',
  });
  let letReadThrough;
  jobRead = new Promise((resolve) => (letReadThrough = resolve));
  t.mock.timers.tick(2 * MINUTE_MS);
  assert.equal(await importLiveTracking(), first, 'nobody waits');
  assert.equal(await importLiveTracking(), first);
  assert.equal(reads, 2, 'one read is shared');
  letReadThrough();
  await backgroundWork();
  assert.equal((await importLiveTracking()).summary.total, 2);
  assert.equal(reads, 2);

  // after a long gap the caller waits for today's figures
  jobRead = Promise.resolve();
  t.mock.timers.tick(6 * MINUTE_MS);
  await importLiveTracking();
  assert.equal(reads, 3);
});

test('a saved import job shows in the very next figures; a GET changes nothing', async () => {
  await importLiveTracking();
  const before = reads;

  answered('GET');
  await importLiveTracking();
  assert.equal(reads, before);

  jobs.push({
    id: 3,
    jobNo: 'NDL/AI/3',
    status: 'DRAFT',
    createdAt: '2026-12-03 10:00:00',
    updatedAt: '2026-12-03 10:00:00',
  });
  answered('POST');
  assert.equal((await importLiveTracking()).summary.total, 3);
  assert.equal(reads, before + 1);
});
