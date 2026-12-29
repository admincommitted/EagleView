// Job numbers run the way iCAFFE's do (utils/common/jobSequence.js): one counter for all Import jobs of a branch and
// one for all Export jobs, each starting again at 1 with every financial year, the year being part of the number.
// These checks need no database: the tables the counter reads are kept here in memory.
//   node --test tests/jobSequence.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Op } from 'sequelize';
import { sequelize } from '../src/config/database.js';
import { CompanyBranch, ExportJob, FinancialYear, ImportJob, JobSequence } from '../src/models/index.js';
import * as jobSequence from '../src/utils/common/jobSequence.js';
import { jobSequenceStatus, saveJobSequences } from '../src/modules/master/job-sequence/jobSequence.service.js';

// ---- the tables, in memory -------------------------------------------------------------------------------------
const YEARS = [
  { id: 5, code: '25-26', startDate: '2025-04-01', endDate: '2026-03-31' },
  { id: 1, code: '26-27', startDate: '2026-04-01', endDate: '2027-03-31' },
  { id: 9, code: '27-28', startDate: '2027-04-01', endDate: '2028-03-31' },
];
const BRANCHES = [
  { id: 3, branchCode: 'DEL', isDefault: true },
  { id: 4, branchCode: 'MUM', isDefault: false },
];
let counters;
let jobNumbers;
let nextCounterId;
let createFailsOnce;

const fresh = () => {
  counters = [];
  jobNumbers = new Set();
  nextCounterId = 1;
  createFailsOnce = false;
};
const counterRow = (values) => {
  const row = { id: nextCounterId++, financialYearId: null, ...values };
  row.update = async (changes) => Object.assign(row, changes);
  counters.push(row);
  return row;
};
const matches = (row, where = {}) =>
  Object.entries(where).every(([key, wanted]) =>
    wanted && typeof wanted === 'object' ? row[key] === null || row[key] === undefined : row[key] === wanted,
  );
const ordered = (rows, order) => {
  const [[key, direction]] = order || [['id', 'ASC']];
  return rows.slice().sort((a, b) => (direction === 'DESC' ? (a[key] < b[key] ? 1 : -1) : a[key] > b[key] ? 1 : -1));
};

JobSequence.findOne = async ({ where, order } = {}) =>
  ordered(
    counters.filter((row) => matches(row, where)),
    order,
  )[0] || null;
JobSequence.findByPk = async (id) => counters.find((row) => row.id === id) || null;
JobSequence.findAll = async () => counters.slice();
JobSequence.create = async (values) => {
  if (createFailsOnce) {
    // another save made this year's counter in the same moment
    createFailsOnce = false;
    counterRow({ ...values, prefix: 'OTHER/{FY}/' });
    throw new Error('Cannot insert duplicate key row in object dbo.JobSequences');
  }
  return counterRow(values);
};
FinancialYear.findByPk = async (id) => YEARS.find((year) => year.id === Number(id)) || null;
FinancialYear.findOne = async ({ where, order } = {}) => {
  const day = where && where.startDate && where.startDate[Op.lte];
  const rows = day ? YEARS.filter((year) => year.startDate <= day && year.endDate >= day) : YEARS;
  return ordered(rows, order)[0] || null;
};
CompanyBranch.findByPk = async (id) => BRANCHES.find((branch) => branch.id === Number(id)) || null;
CompanyBranch.findOne = async ({ where } = {}) =>
  BRANCHES.find((branch) => !where || branch.isDefault === where.isDefault) || null;
// a job no is looked up as plain text; the settings screen's "last job with this prefix" search finds nothing here
const jobUnder =
  (side) =>
  async ({ where }) =>
    typeof where.jobNo === 'string' && jobNumbers.has(side + where.jobNo) ? { id: 1 } : null;
ImportJob.findOne = jobUnder('I:');
ExportJob.findOne = jobUnder('E:');
sequelize.transaction = async (work) => work({});

// a job is saved: the number is taken and the job then exists under it
async function newJob(side, { shipmentMode = 'AIR', branchId = 3, financialYearId, jobDate } = {}) {
  const series = await jobSequence.seriesOf({ branchId, shipmentMode, side, financialYearId, jobDate });
  const jobNo = await jobSequence.take(series, {});
  jobNumbers.add((side === 'EXPORT' ? 'E:' : 'I:') + jobNo);
  return jobNo;
}

// ---- the checks ------------------------------------------------------------------------------------------------
test('all Export jobs of a branch share one running number; Import has its own', async () => {
  fresh();
  assert.equal(await newJob('EXPORT', { shipmentMode: 'AIR', financialYearId: 1 }), 'DEL/EXP/26-27/1');
  assert.equal(await newJob('EXPORT', { shipmentMode: 'SEA', financialYearId: 1 }), 'DEL/EXP/26-27/2');
  assert.equal(await newJob('EXPORT', { shipmentMode: 'LAND', financialYearId: 1 }), 'DEL/EXP/26-27/3');
  assert.equal(await newJob('IMPORT', { shipmentMode: 'SEA', financialYearId: 1 }), 'DEL/IMP/26-27/1');
  assert.equal(await newJob('IMPORT', { shipmentMode: 'AIR', financialYearId: 1 }), 'DEL/IMP/26-27/2');
  // another branch counts for itself
  assert.equal(await newJob('EXPORT', { branchId: 4, financialYearId: 1 }), 'MUM/EXP/26-27/1');
  assert.equal(counters.length, 3);
});

test('a new financial year starts again at 1 and keeps the prefix of the year before', async () => {
  fresh();
  counterRow({ branchCode: 'DEL', jobMode: 'EXPORT', financialYearId: 1, prefix: 'NDL/EXP/{FY}/', startNumber: 33197 });
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'NDL/EXP/26-27/33197');
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'NDL/EXP/26-27/33198');
  assert.equal(await newJob('EXPORT', { financialYearId: 9 }), 'NDL/EXP/27-28/1');
  assert.equal(await newJob('EXPORT', { financialYearId: 9 }), 'NDL/EXP/27-28/2');
  // the old year still counts on from where it was
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'NDL/EXP/26-27/33199');
});

test('the year is the one picked on the screen; without it, the year of the job date', async () => {
  fresh();
  assert.equal(await newJob('IMPORT', { jobDate: '31-03-2027' }), 'DEL/IMP/26-27/1');
  assert.equal(await newJob('IMPORT', { jobDate: '2027-04-01' }), 'DEL/IMP/27-28/1');
  assert.equal(await newJob('IMPORT', { jobDate: '02/04/2027' }), 'DEL/IMP/27-28/2');
  // the year picked at the top wins over the date, as the login year does in iCAFFE
  assert.equal(await newJob('IMPORT', { financialYearId: 1, jobDate: '2027-04-05' }), 'DEL/IMP/26-27/2');
  // a day the master has no year for yet: the newest year goes on
  assert.equal(await newJob('IMPORT', { jobDate: '2028-04-02' }), 'DEL/IMP/27-28/3');
});

test('a number that is already a job no is skipped', async () => {
  fresh();
  jobNumbers.add('E:DEL/EXP/26-27/1').add('I:DEL/EXP/26-27/2');
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'DEL/EXP/26-27/3');
});

test('looking at the next number changes nothing, also for a year that has no counter yet', async () => {
  fresh();
  const next = await jobSequence.peek({ branchId: 3, shipmentMode: 'SEA', side: 'EXPORT', financialYearId: 9 });
  assert.equal(next.nextJobNo, 'DEL/EXP/27-28/1');
  assert.equal(next.configured, false);
  assert.equal(counters.length, 0);
  await newJob('EXPORT', { financialYearId: 9 });
  assert.equal(
    (await jobSequence.peek({ branchId: 3, side: 'EXPORT', financialYearId: 9 })).nextJobNo,
    'DEL/EXP/27-28/2',
  );
  assert.equal(
    (await jobSequence.peek({ branchId: 3, side: 'EXPORT', financialYearId: 9 })).nextJobNo,
    'DEL/EXP/27-28/2',
  );
});

test('two first jobs of a year saved in the same moment end up on the same counter', async () => {
  fresh();
  createFailsOnce = true;
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'OTHER/26-27/1');
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'OTHER/26-27/2');
  assert.equal(counters.length, 1);
});

test('Settings > Sequence Config shows and saves the two counters of the year', async () => {
  fresh();
  const before = await jobSequenceStatus({ branchCode: 'DEL', financialYearId: 1 });
  assert.equal(before.fyCode, '26-27');
  assert.deepEqual(
    before.data.map((mode) => [mode.jobMode, mode.configured, mode.nextJobNo]),
    [
      ['IMPORT', false, 'DEL/IMP/26-27/1'],
      ['EXPORT', false, 'DEL/EXP/26-27/1'],
    ],
  );

  // carrying on from iCAFFE: its next job number goes in as the start number
  await saveJobSequences(
    [
      { branchCode: 'DEL', jobMode: 'EXPORT', prefix: 'DEL/EXP/{FY}/', startNumber: 33197 },
      { branchCode: 'DEL', jobMode: 'IMPORT', prefix: 'DEL/IMP/{FY}/', startNumber: 8568 },
    ],
    1,
  );
  assert.equal(await newJob('EXPORT', { financialYearId: 1 }), 'DEL/EXP/26-27/33197');
  assert.equal(await newJob('IMPORT', { financialYearId: 1 }), 'DEL/IMP/26-27/8568');
  const after = await jobSequenceStatus({ branchCode: 'DEL', financialYearId: 1 });
  assert.deepEqual(
    after.data.map((mode) => [mode.jobMode, mode.configured, mode.nextJobNo]),
    [
      ['IMPORT', true, 'DEL/IMP/26-27/8569'],
      ['EXPORT', true, 'DEL/EXP/26-27/33198'],
    ],
  );

  // the year has to be in the prefix, the two counters need different prefixes, and the old per-transport rows are gone
  const refused = (rows, words) => assert.rejects(saveJobSequences(rows, 1), (error) => words.test(error.message));
  await refused([{ branchCode: 'DEL', jobMode: 'EXPORT', prefix: 'DEL/EXP/', startNumber: 1 }], /\{FY\} or \{YY\}/);
  await refused(
    [
      { branchCode: 'DEL', jobMode: 'EXPORT', prefix: 'DEL/{FY}/', startNumber: 1 },
      { branchCode: 'DEL', jobMode: 'IMPORT', prefix: 'DEL/{FY}/', startNumber: 1 },
    ],
    /same prefix/,
  );
  await refused(
    [{ branchCode: 'DEL', jobMode: 'AIR EXPORT', prefix: 'DEL/AE/{FY}/', startNumber: 1 }],
    /unknown job mode/,
  );
  // a start number whose job no is taken
  await refused(
    [{ branchCode: 'DEL', jobMode: 'EXPORT', prefix: 'DEL/EXP/{FY}/', startNumber: 33197 }],
    /already used/,
  );
});
