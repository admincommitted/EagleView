// The rule the database itself keeps: within one financial year (April - March) a job number is on one job only.
//
// Job numbers come from a locked counter (utils/common/jobSequence.js), which already keeps two people from getting
// the same number. This is the second line behind it, for what the counter cannot see: a number that came with a
// file, two counters that render the same number, anything written past the save. iCAFFE numbers start again every
// year, so the rule is per year - the same number may come back in another year.
//
// How it is kept:
//   - ImportJobs and ExportJobs carry a jobYear column: the year the job's financial year starts in (2026 for
//     April 2026 - March 2027), taken from the job date. The server keeps it; the screens never see it.
//   - a unique index on (jobNo, jobYear) refuses a second job with the same number in the same year.
//   - every save stamps jobYear inside its own transaction, so a clash undoes the whole save.
// A job without a usable date counts in the year it was made. A job written past the save (an amendment copy) has an
// empty jobYear until the next start fills it, and is outside the rule till then.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';
import { ExportJob, ImportJob } from '../../models/index.js';
import { addColumnIfMissing, columnNames, createIndexIfMissing, quoteName } from '../db/sqlServer.js';

export const JOB_YEAR_COLUMN = 'jobYear';

const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const APRIL = 4;
const IDS_PER_UPDATE = 500;
const CLASHES_SHOWN = 10;

// the tables the rule is kept on; a table joins `ready` once its jobYear column is known to be there
const ready = new Set();

const tableOf = (model) => {
  const tableName = model.getTableName();
  return typeof tableName === 'string' ? tableName : tableName.tableName;
};
const indexNameOf = (table) => `uq_${table}_jobNo_${JOB_YEAR_COLUMN}`;

const startYear = (year, month) => (year && month >= 1 && month <= 12 ? (month >= APRIL ? year : year - 1) : null);

// a moment in time is read as the day it is in India: 31 March 20:00 UTC is already 1 April here
function startYearOfMoment(date) {
  if (Number.isNaN(date.getTime())) return null;
  const inIndia = new Date(date.getTime() + INDIA_OFFSET_MS);
  return startYear(inIndia.getUTCFullYear(), inIndia.getUTCMonth() + 1);
}

/**
 * The year a job's financial year starts in, from its job date: 2026 for anything from 1 April 2026 to 31 March 2027.
 * Takes what the two job tables hold - a Date, "2026-12-26", "26-12-2026", "26/12/2026", "20261226", and the
 * "2026-12-26 00:00:00.0000000 +00:00" a raw read gives. null when it is not a date.
 */
export function financialYearOf(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return startYearOfMoment(value);
  const text = String(value).trim();
  // a date with a clock time and a zone is a moment; everything else is a plain day
  const moment = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})$/i.exec(
    text,
  );
  if (moment) {
    const [, year, month, day, hour, minute, second, zone] = moment;
    const zoneText = /^z$/i.test(zone) ? 'Z' : zone.replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2');
    return startYearOfMoment(new Date(`${year}-${month}-${day}T${hour}:${minute}:${second || '00'}${zoneText}`));
  }
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (parts) return startYear(Number(parts[1]), Number(parts[2]));
  parts = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(text);
  if (parts) return startYear(Number(parts[3]), Number(parts[2]));
  parts = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  return parts ? startYear(Number(parts[1]), Number(parts[2])) : null;
}

const errorText = (error) =>
  [
    error && error.message,
    error && error.original && error.original.message,
    error && error.parent && error.parent.message,
  ]
    .filter(Boolean)
    .join(' | ');

/** True for the database's refusal of a second job with the same number in the same financial year. */
export function isJobNoClash(error) {
  return /uq_\w+_jobNo_jobYear/i.test(errorText(error));
}

/** What the operator is told when the database refuses a job number. */
export function jobNoClashMessage(jobNo) {
  return (
    `${jobNo ? `Job no ${jobNo}` : 'This job no'} is already on another job of the same financial year, so this job ` +
    'was NOT saved. Save again: a new job gets the next free number. A job that brought its own number needs a ' +
    'different one.'
  );
}

/**
 * Stamps the saved job's financial year, inside the save's transaction. Called right after the job row is written;
 * the database refuses it when another job of that year has the same number. Any error is passed on, so the save
 * is undone as a whole - carrying on inside a transaction the database has already given up would save half a job.
 * The year is the job date's; a job without a usable date counts in the year it was made.
 * Does nothing until the jobYear column is there (prepareJobYearRule).
 */
export async function stampJobYear(model, job, transaction) {
  const table = tableOf(model);
  if (!ready.has(table) || !job || !job.id) return;
  const year = financialYearOf(job.jobDate) ?? financialYearOf(job.createdAt) ?? financialYearOf(new Date());
  const column = quoteName(JOB_YEAR_COLUMN);
  await sequelize.query(
    `UPDATE ${quoteName(table)} SET ${column} = ? WHERE id = ? AND (${column} IS NULL OR ${column} <> ?)`,
    { replacements: [year, job.id, year], transaction, __noScope: true },
  );
}

const select = (sql, replacements = []) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, __noScope: true });

// fills jobYear on the jobs that have none yet (every job, the first time); returns how many were filled
async function fillMissingYears(table) {
  const column = quoteName(JOB_YEAR_COLUMN);
  const rows = await select(`SELECT id, jobDate, createdAt FROM ${quoteName(table)} WHERE ${column} IS NULL`);
  const idsByYear = new Map();
  for (const row of rows) {
    const year = financialYearOf(row.jobDate) ?? financialYearOf(row.createdAt);
    if (year === null) continue;
    if (!idsByYear.has(year)) idsByYear.set(year, []);
    idsByYear.get(year).push(Number(row.id));
  }
  let filled = 0;
  for (const [year, ids] of idsByYear) {
    for (let from = 0; from < ids.length; from += IDS_PER_UPDATE) {
      const batch = ids.slice(from, from + IDS_PER_UPDATE);
      try {
        await sequelize.query(`UPDATE ${quoteName(table)} SET ${column} = ? WHERE id IN (?) AND ${column} IS NULL`, {
          replacements: [year, batch],
          __noScope: true,
        });
        filled += batch.length;
      } catch (error) {
        console.warn(
          `[Job no rule] ${table}: ${batch.length} job(s) of ${year} kept without a year:`,
          errorText(error),
        );
      }
    }
  }
  return filled;
}

// job numbers that are on more than one job of the same year today; the rule cannot be put on while there are any
const clashesIn = (table) =>
  select(
    `SELECT TOP ${CLASHES_SHOWN} jobNo, ${quoteName(JOB_YEAR_COLUMN)} AS jobYear, count(*) AS jobs FROM ${quoteName(table)}
     WHERE jobNo IS NOT NULL AND ${quoteName(JOB_YEAR_COLUMN)} IS NOT NULL
     GROUP BY jobNo, ${quoteName(JOB_YEAR_COLUMN)} HAVING count(*) > 1`,
  );

async function prepareTable(table, log) {
  await addColumnIfMissing(table, JOB_YEAR_COLUMN, 'INT NULL');
  if (!(await columnNames(table)).has(JOB_YEAR_COLUMN)) {
    log.warn(`[Job no rule] ${table}: no ${JOB_YEAR_COLUMN} column - the rule is not kept on this table`);
    return;
  }
  ready.add(table);
  const filled = await fillMissingYears(table);
  if (filled) log.log(`[Job no rule] ${table}: financial year noted on ${filled} job(s)`);
  const clashes = await clashesIn(table);
  if (clashes.length) {
    const list = clashes.map((clash) => `${clash.jobNo} (${clash.jobYear}) x${clash.jobs}`).join(', ');
    log.warn(`[Job no rule] ${table}: NOT put on - these job numbers are on more than one job of a year: ${list}`);
    return;
  }
  const column = quoteName(JOB_YEAR_COLUMN);
  await createIndexIfMissing(indexNameOf(table), table, `[jobNo], ${column}`, {
    unique: true,
    where: `[jobNo] IS NOT NULL AND ${column} IS NOT NULL`,
  });
}

/**
 * Run once at every start, after the tables and their columns are in place: adds the jobYear column, fills it on the
 * jobs that have none, and puts the unique index on. Each step happens only when it is still missing. A table that
 * cannot be prepared is reported and left as it was - the server starts either way.
 */
export async function prepareJobYearRule({ log = console } = {}) {
  for (const model of [ImportJob, ExportJob]) {
    const table = tableOf(model);
    try {
      await prepareTable(table, log);
    } catch (error) {
      log.warn(`[Job no rule] ${table}:`, errorText(error));
    }
  }
}

/** For the checks: forgets which tables are ready. */
export function forgetJobYearRule() {
  ready.clear();
}
