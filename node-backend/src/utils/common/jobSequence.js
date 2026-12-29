// Job number generation (Settings > Sequence Config) - the way iCAFFE numbers its jobs.
//
// One counter per branch + side + financial year: all Export jobs of a branch (Air, Sea and Land together) share one
// running number, all Import jobs another, and on 1 April each starts again. A year's counter is made when its first
// job is saved: it keeps the prefix of the year before and starts at 1. "startNumber" is the NEXT number to give - set
// it in Settings to carry on from another software (iCAFFE's "Starting Job No") - and moves on by one with every job.
//
// The job no is prefix + number, e.g. DEL/EXP/26-27/33197. The year is part of the number on purpose: accounts,
// freight, reports and the e-Sanchit folders know a job by its number alone, so a bare 33197 that came back every
// April (and in both Import and Export) would be picked up by the wrong job. A number that is already a job no is
// always skipped, so a start number set back to an old value never gives a duplicate.
//
// The year of a job is the one picked at the top of the screen (as iCAFFE's login year); without it, the year its job
// date falls in.
//
// Prefix tokens: {BR} branch code, {FY} financial year code (e.g. 26-27), {YY} the year the FY starts (26).
import { ConnectionError, TableHints, TimeoutError } from 'sequelize';
import { Op } from '../../config/database.js';
import { CompanyBranch, ExportJob, FinancialYear, ImportJob, JobSequence } from '../../models/index.js';

// the counters of a branch; the rows saved per transport (AIR IMPORT ...) before this are left in the table, unused
const MODES = ['IMPORT', 'EXPORT'];
const SHORT = { IMPORT: 'IMP', EXPORT: 'EXP' };
const FIRST_JOB_NUMBER = 1;
const FALLBACK_BRANCH_CODE = 'DEL';
const MAX_TAKEN_NUMBERS_SKIPPED = 5000;
const APRIL_MONTH_INDEX = 3;
const INDIA_TIME_ZONE = 'Asia/Kolkata';

const defaultPrefix = (jobMode) => `{BR}/${SHORT[jobMode] || 'JOB'}/{FY}/`;

/** IMPORT or EXPORT: the counter a job belongs to, whatever it travels by. */
function modeOf(shipmentMode, side) {
  return String(side || '').toUpperCase() === 'EXPORT' ? 'EXPORT' : 'IMPORT';
}

const cleanBranchCode = (branchCode) => branchCode && String(branchCode).trim().toUpperCase();

// A database that cannot be reached (no free connection, a timeout) is not "no branch table": the caller must hear of
// it. Swallowed, a job saved on a busy day was numbered under the fallback branch instead of its own.
const isUnreachable = (error) => error instanceof ConnectionError || error instanceof TimeoutError;

// the branch picked at the top of the screen (branchId) wins: the export form keeps a fixed branchCode 'DEL'
async function branchCodeOf(payload = {}) {
  try {
    const branch = payload.branchId ? await CompanyBranch.findByPk(payload.branchId) : null;
    if (branch) return branch.branchCode;
    if (payload.branchCode && String(payload.branchCode).trim()) return String(payload.branchCode).trim().toUpperCase();
    const defaultBranch =
      (await CompanyBranch.findOne({ where: { isDefault: true } })) ||
      (await CompanyBranch.findOne({ order: [['id', 'ASC']] }));
    if (defaultBranch) return defaultBranch.branchCode;
  } catch (error) {
    if (isUnreachable(error)) throw error;
    /* no branch table */
  }
  return cleanBranchCode(payload.branchCode) || FALLBACK_BRANCH_CODE;
}

async function fyOf(financialYearId) {
  if (!financialYearId) return null;
  try {
    return await FinancialYear.findByPk(financialYearId);
  } catch (error) {
    if (isUnreachable(error)) throw error;
    return null;
  }
}

// "2026-12-26" of a job date ("2026-12-26", "26-12-2026", "26/12/2026", a Date); today's day in India without one
function dayOf(jobDate) {
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: INDIA_TIME_ZONE });
  if (jobDate instanceof Date)
    return Number.isNaN(jobDate.getTime())
      ? today()
      : jobDate.toLocaleDateString('en-CA', { timeZone: INDIA_TIME_ZONE });
  const text = String(jobDate || '').trim();
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (parts) return `${parts[1]}-${parts[2]}-${parts[3]}`;
  parts = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(text);
  if (parts) return `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
  return today();
}

/**
 * The financial year a new job is numbered in: the year picked at the top of the screen; without it the year the job
 * date (or today) falls in. When the master has no year for that day yet - the first days of April, before the new
 * year is made - the newest year goes on, as iCAFFE goes on in the year that is logged in.
 */
async function fyForJob({ financialYearId, jobDate } = {}) {
  const picked = await fyOf(financialYearId);
  if (picked) return picked;
  try {
    const day = dayOf(jobDate);
    const covering = await FinancialYear.findOne({
      where: { startDate: { [Op.lte]: day }, endDate: { [Op.gte]: day } },
      order: [['startDate', 'DESC']],
    });
    return covering || (await FinancialYear.findOne({ order: [['startDate', 'DESC']] }));
  } catch (error) {
    if (isUnreachable(error)) throw error;
    return null;
  }
}

// two-digit year the current financial year (April - March) starts in
function currentFyStartYear() {
  const now = new Date();
  return String(now.getFullYear() - (now.getMonth() < APRIL_MONTH_INDEX ? 1 : 0)).slice(2);
}

function render(prefix, number, ctx = {}) {
  const fy = ctx.fy;
  const fyStartYear = fy && fy.startDate ? String(fy.startDate).slice(2, 4) : currentFyStartYear();
  // without a year in the master the code is made from today, so a number never loses its year
  const fyCode = (fy && fy.code) || `${fyStartYear}-${String((Number(fyStartYear) + 1) % 100).padStart(2, '0')}`;
  const renderedPrefix = String(prefix || '')
    .replace(/\{BR\}/gi, ctx.branchCode || '')
    .replace(/\{FY\}/gi, fyCode)
    .replace(/\{YY\}/gi, fyStartYear);
  return `${renderedPrefix}${number}`;
}

/** The counter row of a branch + side for one financial year (null when that year has none yet). */
function findRow(branchCode, jobMode, financialYearId, opts = {}) {
  return JobSequence.findOne({
    where: { branchCode, jobMode, financialYearId: financialYearId || { [Op.is]: null } },
    order: [['id', 'ASC']],
    ...opts,
  });
}

/**
 * What a year's counter starts as when its first job comes: the prefix the branch used for this side the year before
 * (the newest counter of another year), else the default; the number starts at 1.
 */
async function newCounterOf(branchCode, jobMode, opts = {}) {
  const earlier = await JobSequence.findOne({ where: { branchCode, jobMode }, order: [['id', 'DESC']], ...opts });
  return { prefix: (earlier && earlier.prefix) || defaultPrefix(jobMode), startNumber: FIRST_JOB_NUMBER };
}

async function jobNoTaken(jobNo, transaction) {
  const importJob = await ImportJob.findOne({ where: { jobNo }, attributes: ['id'], transaction });
  if (importJob) return true;
  return !!(await ExportJob.findOne({ where: { jobNo }, attributes: ['id'], transaction }));
}

// first number from n that is not already a job no
async function firstFree(prefix, n, ctx, transaction) {
  let number = Number(n) > 0 ? Math.floor(Number(n)) : 1;
  for (
    let skipped = 0;
    skipped < MAX_TAKEN_NUMBERS_SKIPPED && (await jobNoTaken(render(prefix, number, ctx), transaction));
    skipped++
  ) {
    number++;
  }
  return number;
}

/** What the next job no will be (no change). `jobMode` is IMPORT / EXPORT; shipmentMode + side give it too. */
async function peek({ branchCode, branchId, shipmentMode, side, jobMode, financialYearId, jobDate } = {}) {
  const resolvedBranchCode = await branchCodeOf({ branchCode, branchId });
  const mode = MODES.includes(jobMode) ? jobMode : modeOf(shipmentMode, side || jobMode);
  const fy = await fyForJob({ financialYearId, jobDate });
  const row = await findRow(resolvedBranchCode, mode, fy && fy.id);
  const counter = row || (await newCounterOf(resolvedBranchCode, mode));
  const ctx = { branchCode: resolvedBranchCode, fy };
  const nextNumber = await firstFree(counter.prefix, counter.startNumber, ctx);
  return {
    branchCode: resolvedBranchCode,
    jobMode: mode,
    prefix: counter.prefix,
    configured: !!row,
    startNumber: counter.startNumber,
    nextNumber,
    nextJobNo: render(counter.prefix, nextNumber, ctx),
    fyCode: fy ? fy.code : null,
  };
}

// the year's counter, made when it is not there yet. Two first jobs of a year saved in the same moment both try to
// make it; the table lets only one in (unique branch + side + year), and the other finds that one.
async function counterIdOf(branchCode, jobMode, fy) {
  const financialYearId = fy ? fy.id : null;
  const row = await findRow(branchCode, jobMode, financialYearId);
  if (row) return row.id;
  try {
    const made = await JobSequence.create({
      branchCode,
      jobMode,
      financialYearId,
      ...(await newCounterOf(branchCode, jobMode)),
    });
    return made.id;
  } catch (error) {
    if (isUnreachable(error)) throw error;
    const madeByOther = await findRow(branchCode, jobMode, financialYearId);
    if (madeByOther) return madeByOther.id;
    throw error;
  }
}

/**
 * The counter a new job takes its number from: its branch, side (IMPORT / EXPORT) and financial year. A save asks for
 * this BEFORE it opens its transaction. These are plain lookups on a connection of their own; asked for while the
 * transaction is open they need a second connection while the first is held, and when many new jobs are saved in the
 * same moment every connection of the pool ends up waiting for another one. The year's counter is made here too.
 */
async function seriesOf({ branchCode, branchId, shipmentMode, side, financialYearId, jobDate } = {}) {
  const resolvedBranchCode = await branchCodeOf({ branchCode, branchId });
  const jobMode = modeOf(shipmentMode, side);
  const fy = await fyForJob({ financialYearId, jobDate });
  return {
    branchCode: resolvedBranchCode,
    jobMode,
    fy,
    financialYearId: fy ? fy.id : null,
    counterId: await counterIdOf(resolvedBranchCode, jobMode, fy),
  };
}

/** Gives the next job no of a series (from seriesOf) and moves the counter on, inside the job's save transaction. */
async function take(series, transaction) {
  if (!series || !series.jobMode || !series.branchCode || !series.counterId)
    throw new Error('jobSequence.take needs the series from seriesOf()');
  const { branchCode: resolvedBranchCode, fy, counterId } = series;
  // The counter row is read with an update lock (MS SQL: WITH (UPDLOCK)), held until the job's save commits: two jobs
  // saved at the same moment wait for each other, so they cannot both read the same next number.
  const row = await JobSequence.findByPk(counterId, transaction ? { transaction, tableHint: TableHints.UPDLOCK } : {});
  if (!row) throw new Error('The job number counter is gone (Settings > Sequence Config). Save again.');
  const ctx = { branchCode: resolvedBranchCode, fy };
  const number = await firstFree(row.prefix, row.startNumber, ctx, transaction);
  await row.update({ startNumber: number + 1 }, { transaction });
  return render(row.prefix, number, ctx);
}

export {
  MODES,
  SHORT,
  defaultPrefix,
  modeOf,
  branchCodeOf,
  fyOf,
  fyForJob,
  render,
  findRow,
  jobNoTaken,
  firstFree,
  peek,
  seriesOf,
  take,
};
