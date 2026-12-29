// The database keeps one job per job number within a financial year (utils/customs/jobYearRule.js). These checks need
// no database: a small stand-in answers the SQL the rule sends - the two job tables, their columns, rows and index.
//   node --test tests/jobYearRule.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../src/config/database.js';
import { ExportJob, ImportJob } from '../src/models/index.js';
import { registerDbColumns } from '../src/utils/db/dynamicColumns.js';
import {
  financialYearOf,
  forgetJobYearRule,
  isJobNoClash,
  jobNoClashMessage,
  prepareJobYearRule,
  stampJobYear,
} from '../src/utils/customs/jobYearRule.js';

// ---- the stand-in database -------------------------------------------------------------------------------------
let db;
const freshDb = (importJobs = [], exportJobs = []) => {
  db = {
    ImportJobs: { hasYear: false, index: null, rows: importJobs.map((row) => ({ jobYear: null, ...row })) },
    ExportJobs: { hasYear: false, index: null, rows: exportJobs.map((row) => ({ jobYear: null, ...row })) },
    sent: [],
    brokenUpdates: false,
  };
  forgetJobYearRule();
};
const tableIn = (sql) =>
  db[/\[(ImportJobs|ExportJobs)\]/.exec(sql)?.[1] || /N'(ImportJobs|ExportJobs)'/.exec(sql)?.[1]];
const clashOf = (table, name) => {
  const seen = new Set();
  for (const row of table.rows) {
    if (row.jobNo === null || row.jobYear === null) continue;
    const key = row.jobNo + '|' + row.jobYear;
    if (seen.has(key))
      return Object.assign(new Error('Validation error'), {
        original: {
          message: `Cannot insert duplicate key row in object 'dbo.${name}' with unique index 'uq_${name}_jobNo_jobYear'.`,
        },
      });
    seen.add(key);
  }
  return null;
};
const setYears = (table, name, ids, year, onlyEmpty) => {
  const before = table.rows.map((row) => row.jobYear);
  for (const row of table.rows) if (ids.includes(row.id) && (!onlyEmpty || row.jobYear === null)) row.jobYear = year;
  const clash = table.index && clashOf(table, name);
  if (clash) {
    table.rows.forEach((row, index) => (row.jobYear = before[index]));
    throw clash;
  }
};

sequelize.query = async (sql, options = {}) => {
  db.sent.push(sql);
  const values = options.replacements || [];
  if (sql.includes('sys.columns')) {
    const table = db[values[0]];
    return table
      ? ['id', 'jobNo', 'jobDate', 'createdAt', ...(table.hasYear ? ['jobYear'] : [])].map((name) => ({ name }))
      : [];
  }
  const table = tableIn(sql);
  const name = Object.keys(db).find((key) => db[key] === table);
  if (sql.includes('ALTER TABLE')) return void (table.hasYear = true);
  if (sql.includes('CREATE UNIQUE INDEX')) {
    if (clashOf(table, name)) throw new Error('duplicate key was found');
    return void (table.index = /INDEX \[([^\]]+)\]/.exec(sql)[1] + ' ' + /WHERE (.+)$/.exec(sql)[1]);
  }
  if (/^SELECT id, jobDate, createdAt/.test(sql))
    return table.rows.filter((row) => row.jobYear === null).map((row) => ({ ...row }));
  if (sql.includes('HAVING count(*) > 1')) {
    const counts = new Map();
    for (const row of table.rows) {
      if (row.jobNo === null || row.jobYear === null) continue;
      const key = row.jobNo + '|' + row.jobYear;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts]
      .filter(([, jobs]) => jobs > 1)
      .map(([key, jobs]) => ({ jobNo: key.split('|')[0], jobYear: Number(key.split('|')[1]), jobs }));
  }
  if (sql.startsWith('UPDATE')) {
    if (db.brokenUpdates) throw new Error('connection lost');
    if (sql.includes('WHERE id IN (?)')) return setYears(table, name, values[1], values[0], true);
    return setYears(table, name, [values[1]], values[0], false);
  }
  throw new Error('the stand-in does not know this SQL: ' + sql);
};

const quiet = { log() {}, warn() {} };
const said = () => {
  const lines = [];
  return { lines, log: (...words) => lines.push(words.join(' ')), warn: (...words) => lines.push(words.join(' ')) };
};
const yearsOf = (name) => Object.fromEntries(db[name].rows.map((row) => [row.id, row.jobYear]));

// ---- the checks ------------------------------------------------------------------------------------------------
test('the financial year of a job date starts in April', () => {
  const cases = [
    ['2026-04-01', 2026],
    ['2027-03-31', 2026],
    ['2027-04-01', 2027],
    ['31-03-2026', 2025],
    ['01/04/2026', 2026],
    ['20261226', 2026],
    ['2026-12-26 00:00:00.0000000 +00:00', 2026],
    // 31 March, 8 pm in London is already 1 April in India
    ['2027-03-31 20:00:00.0000000 +00:00', 2027],
    ['2027-03-31T18:29:00Z', 2026],
    [new Date('2027-03-31T18:30:00Z'), 2027],
    [new Date('2026-12-26'), 2026],
    ['', null],
    [null, null],
    ['not a date', null],
    ['2026-13-01', null],
    [new Date('nonsense'), null],
  ];
  for (const [value, year] of cases) assert.equal(financialYearOf(value), year, String(value));
});

test('the first start adds the column, notes the year on every job and puts the rule on', async () => {
  freshDb(
    [
      { id: 1, jobNo: '8567', jobDate: '2026-04-01', createdAt: '2026-04-01 05:00:00.0000000 +00:00' },
      { id: 2, jobNo: 'NDL/AI/200008', jobDate: '08-12-2026', createdAt: '2026-12-08 05:00:00.0000000 +00:00' },
      // no job date: the day it was made is used
      { id: 3, jobNo: 'NDL/AI/200009', jobDate: '', createdAt: '2027-02-10 05:00:00.0000000 +00:00' },
      { id: 4, jobNo: 'AMD/DEL/AI/1', jobDate: null, createdAt: null },
    ],
    [
      {
        id: 1,
        jobNo: 'NDL/AE/15',
        jobDate: '2026-12-26 00:00:00.0000000 +00:00',
        createdAt: '2026-12-26 04:00:00.0000000 +00:00',
      },
    ],
  );
  const log = said();
  await prepareJobYearRule({ log });

  assert.deepEqual(yearsOf('ImportJobs'), { 1: 2026, 2: 2026, 3: 2026, 4: null });
  assert.deepEqual(yearsOf('ExportJobs'), { 1: 2026 });
  assert.equal(db.ImportJobs.index, 'uq_ImportJobs_jobNo_jobYear [jobNo] IS NOT NULL AND [jobYear] IS NOT NULL');
  assert.equal(db.ExportJobs.index, 'uq_ExportJobs_jobNo_jobYear [jobNo] IS NOT NULL AND [jobYear] IS NOT NULL');
  assert.ok(
    log.lines.some((line) => line.includes('ImportJobs: financial year noted on 3 job(s)')),
    log.lines.join('\n'),
  );
});

test('a later start finds everything in place and changes nothing', async () => {
  const before = JSON.stringify(db.ImportJobs.rows);
  db.sent.length = 0;
  await prepareJobYearRule({ log: quiet });
  assert.equal(JSON.stringify(db.ImportJobs.rows), before);
  assert.ok(!db.sent.some((sql) => sql.startsWith('UPDATE')));
});

test('the same number in two different years is fine; twice in one year keeps the rule off and says why', async () => {
  freshDb([
    { id: 1, jobNo: '8567', jobDate: '2026-06-01', createdAt: null },
    { id: 2, jobNo: '8567', jobDate: '2025-06-01', createdAt: null },
  ]);
  await prepareJobYearRule({ log: quiet });
  assert.ok(db.ImportJobs.index, 'two years: the rule is on');

  freshDb([
    { id: 1, jobNo: '8567', jobDate: '2026-06-01', createdAt: null },
    { id: 2, jobNo: '8567', jobDate: '2027-01-15', createdAt: null },
  ]);
  const log = said();
  await prepareJobYearRule({ log });
  assert.equal(db.ImportJobs.index, null);
  assert.ok(
    log.lines.some((line) => line.includes('NOT put on') && line.includes('8567 (2026) x2')),
    log.lines.join('\n'),
  );
});

test('a save notes the year; a second job with the number in that year is refused, in another year it is not', async () => {
  freshDb([{ id: 1, jobNo: 'NDL/AI/5', jobDate: '2026-06-01', createdAt: null }]);

  // before the start-up work has run a save does not touch the column at all
  await stampJobYear(ImportJob, { id: 1, jobDate: '2026-06-01' });
  assert.equal(db.sent.length, 0);

  await prepareJobYearRule({ log: quiet });

  db.ImportJobs.rows.push({ id: 2, jobNo: 'NDL/AI/5', jobDate: '2026-07-01', jobYear: null });
  await assert.rejects(stampJobYear(ImportJob, { id: 2, jobDate: '2026-07-01' }), (error) => isJobNoClash(error));
  assert.equal(yearsOf('ImportJobs')[2], null, 'the refused job is left as it was');

  // the same number a year later
  await stampJobYear(ImportJob, { id: 2, jobDate: '2027-07-01' });
  assert.equal(yearsOf('ImportJobs')[2], 2027);

  // a job without a job date counts in the year it was made
  await stampJobYear(ImportJob, { id: 2, jobDate: '', createdAt: new Date('2025-05-05T06:00:00Z') });
  assert.equal(yearsOf('ImportJobs')[2], 2025);

  // the export table has its own rule
  db.ExportJobs.rows.push({ id: 7, jobNo: 'NDL/AI/5', jobDate: new Date('2026-07-01'), jobYear: null });
  await stampJobYear(ExportJob, { id: 7, jobDate: new Date('2026-07-01') });
  assert.equal(yearsOf('ExportJobs')[7], 2026);
});

test('any trouble noting the year is passed on, so the save is undone as a whole', async () => {
  db.brokenUpdates = true;
  try {
    await assert.rejects(stampJobYear(ImportJob, { id: 1, jobDate: '2025-06-01' }), /connection lost/);
  } finally {
    db.brokenUpdates = false;
  }
});

test("only the rule's own refusal is read as a job number clash", () => {
  const clash = {
    message: 'Validation error',
    original: {
      message:
        "Cannot insert duplicate key row in object 'dbo.ExportJobs' with unique index 'uq_ExportJobs_jobNo_jobYear'. The duplicate key value is (NDL/AE/16, 2026).",
    },
  };
  assert.equal(isJobNoClash(clash), true);
  assert.equal(isJobNoClash({ message: "Violation of UNIQUE KEY constraint 'UQ_Parties_code'" }), false);
  assert.equal(isJobNoClash(new Error('timeout')), false);
  assert.equal(isJobNoClash(null), false);
  assert.match(
    jobNoClashMessage('NDL/AE/16'),
    /^Job no NDL\/AE\/16 is already on another job of the same financial year/,
  );
  assert.match(jobNoClashMessage(''), /^This job no is already/);
});

test("the jobYear column is the server's own: it is not loaded into a job model as a form field", async () => {
  const loaded = [];
  const Model = {
    rawAttributes: { id: {}, jobNo: {} },
    getTableName: () => 'ImportJobs',
    refreshAttributes: () => loaded.push('refreshed'),
    sequelize: {
      getQueryInterface: () => ({ describeTable: async () => ({ id: {}, jobNo: {}, jobYear: {}, someFormBox: {} }) }),
    },
  };
  assert.deepEqual(await registerDbColumns(Model), ['someFormBox']);
  assert.ok(!('jobYear' in Model.rawAttributes));
});
