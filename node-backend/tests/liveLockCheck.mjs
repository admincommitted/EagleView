// Does the lock of the job save work on the database EagleView is connected to?
//
// A save reads its job WITH (UPDLOCK), so that a second save of the SAME job arriving in the same moment waits for
// the first one and is then checked against what it saved. Whether the server really makes the second one wait can
// only be seen on the server itself, with two connections. This script looks, for import and for export jobs:
//   1. connection A opens a transaction, reads one old job WITH (UPDLOCK) and holds it for a second and a half;
//   2. connection B reads the same job WITH (UPDLOCK)    -> it must WAIT until A lets go;
//   3. connection C reads another job WITH (UPDLOCK)     -> it must NOT wait (one row is locked, not the table);
//   4. a plain read of the locked job (a job list, opening it) -> must NOT wait either.
//
// NOTHING is written: only reads are sent, every transaction is rolled back, and every statement that is not a read
// is stopped here before it goes to the server. For that second and a half the oldest job of each side is locked: a
// save of exactly that job in that moment waits that long, nothing else is held up.
//
//   cd node-backend
//   node tests/liveLockCheck.mjs
//
// The result is printed and kept in logs/live-lock-check.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TableHints } from 'sequelize';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = new URL('../src/', import.meta.url);
const load = (file) => import(new URL(file, SRC).href);

const HOLD_MS = 1500;
// a read that comes back within this time did not wait for a lock; one that waited took most of HOLD_MS
const NO_WAIT_MS = 500;
const WAITED_MS = HOLD_MS * 0.6;
const GIVE_UP_MS = 30000;

const report = { startedAt: new Date().toISOString(), holdMs: HOLD_MS, stoppedWrites: [] };
const short = (text, length = 160) =>
  String(text === undefined || text === null ? '' : text)
    .replace(/\s+/g, ' ')
    .slice(0, length);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));

// ---- nothing but reads ----
const READ_START =
  /^\s*(SELECT\b|WITH\b|BEGIN\s+(DEFERRED\s+)?TRANSACTION|COMMIT(\s+TRANSACTION)?\s*;?\s*$|ROLLBACK(\s+TRANSACTION)?\s*;?\s*$)/i;
const WRITE_WORD =
  /\b(INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP|TRUNCATE|EXEC|EXECUTE|INTO|GRANT|DENY|REVOKE|BACKUP|RESTORE|DBCC|SHUTDOWN|KILL|WAITFOR)\b/i;
// what is typed between quotes or brackets is a value or a name, not a command
const commandsOnly = (sql) =>
  sql
    .replace(/N?'(?:[^']|'')*'/g, "''")
    .replace(/\[[^\]]*\]/g, '[]')
    .replace(/"[^"]*"/g, '""');

function allowOnlyReads(sequelize) {
  const send = sequelize.query;
  sequelize.query = function readsOnly(sql, options) {
    const text = String(typeof sql === 'string' ? sql : (sql && sql.query) || '');
    const commands = commandsOnly(text);
    if (!READ_START.test(commands) || WRITE_WORD.test(commands)) {
      const error = new Error(`read-only check: stopped "${short(text, 100)}"`);
      error.stoppedWrite = true;
      report.stoppedWrites.push(short(text, 100));
      return Promise.reject(error);
    }
    return send.call(this, sql, options);
  };
}

async function writesAreStopped(sequelize, ImportJob) {
  const stopped = async (attempt) => {
    try {
      await attempt();
      return false;
    } catch (error) {
      return error.stoppedWrite === true;
    }
  };
  // neither would change a row even if it got through: the table does not exist, and no job has id -1
  const rawStopped = await stopped(() =>
    sequelize.query('UPDATE ReadOnlyCheck_NoSuchTable SET nothing = 1 WHERE 1 = 0'),
  );
  const modelStopped = await stopped(() => ImportJob.update({ jobNo: 'READ-ONLY-CHECK' }, { where: { id: -1 } }));
  report.stoppedWrites.length = 0;
  return rawStopped && modelStopped;
}

// ---- start ----
console.log('EagleView job lock check - nothing is written to the database.\n');
const { sequelize } = await load('config/database.js');
allowOnlyReads(sequelize);
const { ImportJob, ExportJob } = await load('models/index.js');
if (!(await writesAreStopped(sequelize, ImportJob))) {
  console.log('The write stop did not work - nothing was run. Tell this to whoever gave you the script.');
  process.exit(2);
}

try {
  await sequelize.authenticate();
} catch (error) {
  console.log('Cannot connect to the database:', short(error.message, 200));
  process.exit(1);
}

// how long a piece of work takes; "gave up" when it has not come back after GIVE_UP_MS
async function timed(work) {
  const started = Date.now();
  const outcome = await Promise.race([
    Promise.resolve()
      .then(work)
      .then(
        () => 'done',
        (error) => `failed: ${short(error.original?.message || error.message, 200)}`,
      ),
    sleep(GIVE_UP_MS).then(() => 'gave up'),
  ]);
  return { ms: Date.now() - started, outcome };
}

// one read of a job WITH (UPDLOCK) in a transaction of its own, rolled back at once
async function lockedRead(Model, id) {
  const transaction = await sequelize.transaction();
  try {
    await Model.findByPk(id, { attributes: ['id'], transaction, tableHint: TableHints.UPDLOCK });
  } finally {
    await transaction.rollback().catch(() => {});
  }
}

async function lockCheck(Model, label) {
  const result = { table: Model.getTableName() };
  const oldest = await Model.findAll({ attributes: ['id', 'jobNo'], order: [['id', 'ASC']], limit: 2, raw: true });
  if (oldest.length < 2) return { ...result, skipped: `fewer than two ${label} jobs` };
  const [locked, other] = oldest;
  result.lockedJob = locked.jobNo || locked.id;
  result.otherJob = other.jobNo || other.id;

  // A holds the job for HOLD_MS whatever the other reads do: if one of them is held up by the lock (the very thing
  // looked for), waiting for it first would keep the job locked until it gave up
  const holder = await sequelize.transaction();
  let reads;
  try {
    await Model.findByPk(locked.id, { attributes: ['id'], transaction: holder, tableHint: TableHints.UPDLOCK });
    reads = [
      timed(() => lockedRead(Model, locked.id)),
      timed(() => lockedRead(Model, other.id)),
      timed(() => Model.findByPk(locked.id, { attributes: ['id', 'jobNo'], raw: true })),
    ];
    await sleep(HOLD_MS);
  } finally {
    await holder.rollback().catch(() => {});
  }
  [result.sameJobRead, result.otherJobRead, result.plainRead] = await Promise.all(reads);

  const done = (read) => read.outcome === 'done';
  result.secondSaveWaits = done(result.sameJobRead) && result.sameJobRead.ms >= WAITED_MS;
  result.otherJobsNotHeld = done(result.otherJobRead) && result.otherJobRead.ms < NO_WAIT_MS;
  result.readsNotHeld = done(result.plainRead) && result.plainRead.ms < NO_WAIT_MS;
  result.ok = result.secondSaveWaits && result.otherJobsNotHeld && result.readsNotHeld;
  return result;
}

for (const [name, Model, label] of [
  ['importJobs', ImportJob, 'import'],
  ['exportJobs', ExportJob, 'export'],
]) {
  const started = Date.now();
  try {
    report[name] = await lockCheck(Model, label);
  } catch (error) {
    report[name] = { stepFailed: `${error.name}: ${short(error.original?.message || error.message, 300)}` };
  }
  report[name].seconds = Math.round((Date.now() - started) / 100) / 10;
}

report.finishedAt = new Date().toISOString();
const logFolder = path.join(HERE, '..', 'logs');
fs.mkdirSync(logFolder, { recursive: true });
const reportFile = path.join(logFolder, 'live-lock-check.json');
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

// ---- what it says ----
const line = (label, value) => console.log(`  ${label.padEnd(52)} ${value}`);
const timeOf = (read) => (read ? `${read.ms} ms${read.outcome === 'done' ? '' : ' - ' + read.outcome}` : '?');
const verdict = (good, read, yes, no) => {
  if (good) return yes;
  return read && read.outcome !== 'done' ? `!! the read did not come back (${read.outcome})` : `!! ${no}`;
};
let allGood = true;
console.log('Result');
for (const [name, title] of [
  ['importJobs', 'Import jobs'],
  ['exportJobs', 'Export jobs'],
]) {
  const result = report[name];
  console.log(`\n${title}`);
  if (result.stepFailed || result.skipped) {
    line('not checked', result.stepFailed || result.skipped);
    allGood = allGood && !result.stepFailed;
    continue;
  }
  allGood = allGood && result.ok;
  line('job held under the lock / the other job', `${result.lockedJob} / ${result.otherJob}`);
  line(
    `second locked read of the same job (${timeOf(result.sameJobRead)})`,
    verdict(
      result.secondSaveWaits,
      result.sameJobRead,
      'waited for the first - as it should',
      'did NOT wait: two saves of one job can cross',
    ),
  );
  line(
    `locked read of another job (${timeOf(result.otherJobRead)})`,
    verdict(
      result.otherJobsNotHeld,
      result.otherJobRead,
      'not held up - as it should',
      'WAITED: a save holds up the saves of other jobs',
    ),
  );
  line(
    `plain read of the locked job (${timeOf(result.plainRead)})`,
    verdict(
      result.readsNotHeld,
      result.plainRead,
      'not held up - as it should',
      'WAITED: a save holds up job lists and opening the job',
    ),
  );
}
console.log(
  allGood
    ? '\nThe lock behaves as the save code expects.'
    : '\nSomething is not as the save code expects - send the file below to whoever gave you the script.',
);
console.log(`\nKept in ${reportFile}\nNothing was written to the database.`);

await sequelize.close().catch(() => {});
process.exit(allGood ? 0 : 3);
