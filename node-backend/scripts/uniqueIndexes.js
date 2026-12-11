// Makes the database itself refuse a second job with the same Job No, and a second user with the same User ID.
// EagleView checks both before saving, but two saves at the same moment can pass that check together; a unique index
// cannot be passed. Take a database backup first (BACKUP_EDI_DB.bat) and run it while nobody is saving jobs.
//
//   node scripts/uniqueIndexes.js           -> only checks: lists the repeated values, changes nothing
//   node scripts/uniqueIndexes.js --apply   -> adds each index whose table has no repeated value
//   node scripts/uniqueIndexes.js --remove  -> the way back: drops the indexes this script added
//
// "DRAFT", empty and missing Job Nos / User IDs may repeat (the indexes leave them out). A table that has repeated
// values is left alone and the values are listed: correct them in EagleView, then run it again.
//
// Note: these are "filtered" indexes. Programs that write to these tables must connect with QUOTED_IDENTIFIER ON -
// EagleView does. An own sqlcmd script that changes ImportJobs / ExportJobs / Users needs "sqlcmd -I".
import { QueryTypes } from 'sequelize';
import { sequelize } from '../src/config/database.js';

const apply = process.argv.includes('--apply');
const remove = process.argv.includes('--remove');
const VALUES_SHOWN = 25;

const TARGETS = [
  { table: 'ImportJobs', column: 'jobNo', index: 'UX_ImportJobs_jobNo', skip: "<> 'DRAFT'" },
  { table: 'ExportJobs', column: 'jobNo', index: 'UX_ExportJobs_jobNo', skip: "<> 'DRAFT'" },
  { table: 'Users', column: 'username', index: 'UX_Users_username', skip: null },
];

const filterOf = ({ column, skip }) =>
  `[${column}] IS NOT NULL AND [${column}] <> ''${skip ? ` AND [${column}] ${skip}` : ''}`;

const select = (sql, replacements) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements, __noScope: true });

async function indexExists(target) {
  const rows = await select('SELECT 1 AS found FROM sys.indexes WHERE name = ? AND object_id = OBJECT_ID(?)', [
    target.index,
    target.table,
  ]);
  return rows.length > 0;
}

/** null when the column can carry an index, else why not. */
async function columnProblem(target) {
  const [column] = await select(
    'SELECT DATA_TYPE AS dataType, CHARACTER_MAXIMUM_LENGTH AS maxLength FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = ? AND COLUMN_NAME = ?',
    [target.table, target.column],
  );
  if (!column) return 'the column does not exist';
  if (column.maxLength === -1 || /text/i.test(column.dataType)) return `its type ${column.dataType}(MAX) cannot be indexed`;
  if (column.maxLength > 450) return `its type ${column.dataType}(${column.maxLength}) is too long for an index (450 at most)`;
  return null;
}

async function checkTarget(target) {
  const name = `${target.table}.${target.column}`;
  if (remove) {
    if (!(await indexExists(target))) return console.log(`${name}: no index of this script`);
    await sequelize.query(`DROP INDEX [${target.index}] ON [${target.table}]`, { __noScope: true });
    return console.log(`${name}: index ${target.index} removed`);
  }
  if (await indexExists(target)) return console.log(`${name}: already unique (index ${target.index})`);
  const problem = await columnProblem(target);
  if (problem) return console.log(`${name}: NOT possible - ${problem}`);
  const repeated = await select(
    `SELECT TOP ${VALUES_SHOWN} [${target.column}] AS value, COUNT(*) AS times, MIN(id) AS firstId, MAX(id) AS lastId
       FROM [${target.table}] WHERE ${filterOf(target)} GROUP BY [${target.column}] HAVING COUNT(*) > 1 ORDER BY COUNT(*) DESC`,
  );
  if (repeated.length) {
    console.log(`${name}: ${repeated.length}${repeated.length === VALUES_SHOWN ? '+' : ''} repeated value(s) - index NOT added:`);
    for (const row of repeated) console.log(`    "${row.value}"  x${row.times}  (ids ${row.firstId} ... ${row.lastId})`);
    return null;
  }
  if (!apply) return console.log(`${name}: no repeated value - ready (run with --apply to add the index)`);
  await sequelize.query(
    `CREATE UNIQUE NONCLUSTERED INDEX [${target.index}] ON [${target.table}] ([${target.column}]) WHERE ${filterOf(target)}`,
    { __noScope: true },
  );
  return console.log(`${name}: unique index ${target.index} ADDED`);
}

async function run() {
  for (const target of TARGETS) {
    try {
      await checkTarget(target);
    } catch (error) {
      const inner = error.original?.errors?.map((item) => item.message).join(' | ');
      console.log(`${target.table}.${target.column}: FAILED - ${inner || error.original?.message || error.message}`);
      process.exitCode = 1;
    }
  }
}

run().finally(() => sequelize.close());
