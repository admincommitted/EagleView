// One-time repair after scripts/copySqliteToMssql.js. Some tables are made by the app only when a screen first uses
// them (sales hub, number series, BE amendments, duty lists). They did not exist yet when the data was copied, so the
// copy script made them from the SQLite columns - without the app's column sizes, UNIQUE keys, defaults and indexes
// (e.g. "Column 'code' in table 'SalesPersons' is of a type that is invalid for use as a key column in an index").
// This script rebuilds each of them the app's way and puts the same rows back:
//   1. renames the table to <name>__copied
//   2. lets the app create the table (its own CREATE TABLE / indexes)
//   3. copies every row back (same ids); a column the app does not know is added as NVARCHAR(MAX), nothing is lost
//   4. same row count -> drops <name>__copied; otherwise puts the old table back and says why
// Stop the backend first. Run:  node scripts/rebuildCopiedTables.js
import { QueryTypes } from 'sequelize';
import { sequelize } from '../src/config/database.js';
import { ensure as ensureSalesTables } from '../src/utils/common/salesHub.js';
import { ensure as ensureNumberSeries } from '../src/utils/common/numberSeries.js';
import { ensure as ensureBeAmendments } from '../src/utils/customs/beAmendment.js';
import { listCounts as ensureDutyListTables } from '../src/modules/master/duty-list/dutyList.service.js';

const TABLES = [
  'SalesPersons', 'SalesCustomers', 'SalesContacts', 'SalesLanes', 'SalesAssignments', 'SalesCustomerLedgers', 'SalesLookups',
  'NumberSeries', 'BeAmendments', 'CvdDutyRates', 'ExportCessRates', 'TariffValueRates',
];
const OLD_SUFFIX = '__copied';
const TEXT_TYPES = new Set(['nvarchar', 'varchar', 'nchar', 'char']);

const quote = (name) => '[' + String(name).replace(/]/g, ']]') + ']';
const select = (sql, replacements = []) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
const run = (sql) => sequelize.query(sql);
const exists = async (table) => (await select("SELECT OBJECT_ID(?, 'U') AS id", [table]))[0].id != null;
const countOf = async (table) => Number((await select(`SELECT COUNT_BIG(*) AS n FROM ${quote(table)}`))[0].n);

async function columnsOf(table) {
  return select(
    `SELECT c.name, t.name AS type, c.max_length AS maxLength, c.precision, c.scale, c.is_identity AS isIdentity
     FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id WHERE c.object_id = OBJECT_ID(?, 'U') ORDER BY c.column_id`,
    [table],
  );
}

function typeText(column) {
  if (['nvarchar', 'nchar'].includes(column.type)) return `${column.type}(${column.maxLength === -1 ? 'max' : column.maxLength / 2})`;
  if (['varchar', 'char', 'varbinary'].includes(column.type)) return `${column.type}(${column.maxLength === -1 ? 'max' : column.maxLength})`;
  if (['decimal', 'numeric'].includes(column.type)) return `${column.type}(${column.precision},${column.scale})`;
  if (['datetime2', 'datetimeoffset', 'time'].includes(column.type)) return `${column.type}(${column.scale})`;
  return column.type;
}

// a text value longer than the app's column would be cut: such a table is not rebuilt
async function tooLongColumns(oldTable, newColumns) {
  const problems = [];
  for (const column of newColumns) {
    if (!TEXT_TYPES.has(column.type) || column.maxLength === -1) continue;
    const size = ['nvarchar', 'nchar'].includes(column.type) ? column.maxLength / 2 : column.maxLength;
    const [row] = await select(`SELECT MAX(LEN(CAST(${quote(column.name)} AS NVARCHAR(MAX)))) AS longest FROM ${quote(oldTable)}`).catch(() => [{}]);
    if (row && row.longest > size) problems.push(`${column.name}: values up to ${row.longest} characters, the app's column holds ${size}`);
  }
  return problems;
}

async function copyRows(oldTable, table) {
  const oldColumns = await columnsOf(oldTable);
  let newColumns = await columnsOf(table);
  const newNames = new Set(newColumns.map((column) => column.name.toLowerCase()));
  for (const column of oldColumns) {
    if (!newNames.has(column.name.toLowerCase())) await run(`ALTER TABLE ${quote(table)} ADD ${quote(column.name)} NVARCHAR(MAX) NULL`);
  }
  newColumns = await columnsOf(table);
  const shared = newColumns.filter((column) => oldColumns.some((old) => old.name.toLowerCase() === column.name.toLowerCase()));
  const names = shared.map((column) => quote(column.name)).join(', ');
  const values = shared
    .map((column) => (column.isIdentity ? quote(column.name) : `TRY_CONVERT(${typeText(column)}, ${quote(column.name)})`))
    .join(', ');
  const hasIdentity = shared.some((column) => column.isIdentity);
  await run(
    `${hasIdentity ? `SET IDENTITY_INSERT ${quote(table)} ON; ` : ''}INSERT INTO ${quote(table)} (${names}) SELECT ${values} FROM ${quote(oldTable)};${hasIdentity ? ` SET IDENTITY_INSERT ${quote(table)} OFF;` : ''}`,
  );
}

async function main() {
  const [{ dbName }] = await select('SELECT DB_NAME() AS dbName');
  console.log(`Rebuilding the copied app tables in ${sequelize.config.host} / ${dbName}`);
  const todo = [];
  for (const table of TABLES) {
    if (!(await exists(table))) {
      console.log(`  -       ${table}: not in this database (the app makes it on first use)`);
      continue;
    }
    if (await exists(table + OLD_SUFFIX)) throw new Error(`${table + OLD_SUFFIX} already exists - an earlier run stopped half way; look at it first`);
    await run(`EXEC sp_rename '${table}', '${table + OLD_SUFFIX}'`);
    todo.push(table);
  }
  try {
    await ensureSalesTables();
    await ensureNumberSeries();
    await ensureBeAmendments();
    await ensureDutyListTables();
  } catch (error) {
    console.error('The app could not create its tables:', error.original?.message || error.message);
    for (const table of todo) {
      if (await exists(table)) await run(`DROP TABLE ${quote(table)}`);
      await run(`EXEC sp_rename '${table + OLD_SUFFIX}', '${table}'`);
    }
    throw new Error('nothing changed - every table is as it was');
  }

  let bad = 0;
  for (const table of todo) {
    const oldTable = table + OLD_SUFFIX;
    const restoreOld = async (reason) => {
      bad += 1;
      await run(`DROP TABLE ${quote(table)}`);
      await run(`EXEC sp_rename '${oldTable}', '${table}'`);
      console.log(`  KEPT    ${table}: ${reason} - the table is left as it was`);
    };
    try {
      const problems = await tooLongColumns(oldTable, await columnsOf(table));
      if (problems.length) {
        await restoreOld(problems.join('; '));
        continue;
      }
      await run(`DELETE FROM ${quote(table)}`); // rows the app seeded just now; the copied rows include them
      await copyRows(oldTable, table);
      const [before, after] = [await countOf(oldTable), await countOf(table)];
      if (before !== after) {
        await restoreOld(`${after} rows copied of ${before}`);
        continue;
      }
      await run(`DROP TABLE ${quote(oldTable)}`);
      console.log(`  OK      ${table}: rebuilt the app's way, ${after} rows`);
    } catch (error) {
      await restoreOld(error.original?.message || error.message);
    }
  }
  console.log(bad ? `${bad} table(s) kept as they were - see above.` : 'All done. Start the backend again.');
  await sequelize.close();
}

main().catch(async (error) => {
  console.error('Stopped:', error.message);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
