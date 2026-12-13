// A read-only look at how much text every box can really keep in the database EagleView is connected to.
//
// The model files give most short text boxes 255 characters, but that is not the whole story: the database was copied
// from SQLite on 30-Nov-2026 and many columns were made wider then, while tables made later follow the model files
// to the letter. MS SQL refuses a save whose text is longer than its column, so only the database can say what fits.
// This script asks it:
//   - every text column of every table: the room it really has, next to what the model file says;
//   - tables and columns the models have but the database does not have yet (the backend makes them when it starts);
//   - for the columns with a limit: the longest text stored today, so a column that is full or nearly full shows up;
//   - the list columns of the export job (Containers, PackingDetails), which must have no limit at all.
//
// NOTHING is written. Every statement that is not a plain read is stopped here, before it is sent to the server,
// and the script refuses to go on if that stop does not work. The measuring reads never wait for, or hold up, a save.
//
//   cd node-backend
//   node tests/liveColumnCheck.mjs          (tables above 300000 rows are not measured;
//                                            "node tests/liveColumnCheck.mjs 5000000" measures those too)
//
// The result is printed and kept in logs/live-column-check.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = new URL('../src/', import.meta.url);
const load = (file) => import(new URL(file, SRC).href);

const DEFAULT_ROW_CAP = 300000;
const ROW_CAP = Math.max(parseInt(process.argv[2], 10) || DEFAULT_ROW_CAP, 1);
const COLUMNS_PER_QUERY = 60;
const NO_LIMIT = -1;
const MODEL_DEFAULT_LENGTH = 255; // DataTypes.STRING without a length
// A short column is usually a code of a fixed length (PAN 10, GSTIN 15, port 6): being full is how it should be.
// From this size on a column holds words somebody typed, and a text that reaches the end deserves a look.
const FREE_TEXT_FROM = 100;
const NEARLY_FULL = 0.8;
const SHOWN = 25;
const PROGRESS_EVERY = 25;
// the columns that keep a whole list as one JSON text: [model name, column]
const LIST_COLUMNS = [
  ['ExportJob', 'Containers'],
  ['ExportJob', 'PackingDetails'],
];

const report = { startedAt: new Date().toISOString(), rowCap: ROW_CAP, stoppedWrites: [] };
const short = (text, length = 160) =>
  String(text === undefined || text === null ? '' : text)
    .replace(/\s+/g, ' ')
    .slice(0, length);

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

// ---- sizes ----
const quoteName = (name) => '[' + String(name).replace(/]/g, ']]') + ']';
const sizeText = (room) => (room === NO_LIMIT ? 'no limit' : `${room} characters`);
// sys.columns counts bytes: two for every character of an N type
const BYTES_PER_CHARACTER = { nvarchar: 2, nchar: 2, varchar: 1, char: 1 };
const OLD_UNLIMITED_TYPES = ['ntext', 'text', 'xml'];
const MEASURED_TYPES = ['nvarchar', 'varchar'];

/** The characters a database column takes: a number, NO_LIMIT, or null when it is not a text column. */
function roomOfColumn(column) {
  if (OLD_UNLIMITED_TYPES.includes(column.typeName)) return NO_LIMIT;
  const bytesPerCharacter = BYTES_PER_CHARACTER[column.typeName];
  if (!bytesPerCharacter) return null;
  return Number(column.maxLength) === NO_LIMIT ? NO_LIMIT : Number(column.maxLength) / bytesPerCharacter;
}

const typeKeyOf = (attribute) =>
  attribute.type && (attribute.type.key || (attribute.type.constructor && attribute.type.constructor.key));

/** The characters a model file gives a column: a number, NO_LIMIT, or null when the model does not call it text. */
function roomOfAttribute(attribute) {
  const kind = typeKeyOf(attribute);
  if (kind === 'TEXT') return NO_LIMIT;
  if (kind !== 'STRING' && kind !== 'CHAR') return null;
  const type = attribute.type;
  return (type.options && type.options.length) || type._length || MODEL_DEFAULT_LENGTH;
}

const hasLessRoom = (room, wanted) => room !== NO_LIMIT && (wanted === NO_LIMIT || room < wanted);
const tableNameOf = (model) => {
  const name = model.getTableName();
  return typeof name === 'string' ? name : name.tableName;
};

function sizeGroupOf(room) {
  if (room === NO_LIMIT) return 'noLimit';
  if (room >= 4000) return 'from4000';
  if (room > 255) return 'from256to3999';
  if (room === 255) return 'exactly255';
  if (room >= FREE_TEXT_FROM) return 'from100to254';
  return 'under100';
}

async function step(name, work) {
  const started = Date.now();
  try {
    report[name] = await work();
  } catch (error) {
    report[name] = { stepFailed: `${error.name}: ${short(error.original?.message || error.message, 300)}` };
  }
  report[name].seconds = Math.round((Date.now() - started) / 100) / 10;
  const failed = report[name].stepFailed ? ' - FAILED: ' + report[name].stepFailed : '';
  console.log(`  ${name}: done in ${report[name].seconds} s${failed}`);
}

// ---- start ----
console.log('EagleView column size check - nothing is written to the database.\n');
const { sequelize } = await load('config/database.js');
allowOnlyReads(sequelize);
const models = await load('models/index.js');
if (!(await writesAreStopped(sequelize, models.ImportJob))) {
  console.log('The write stop did not work - nothing was run. Tell this to whoever gave you the script.');
  process.exit(2);
}

try {
  await sequelize.authenticate();
} catch (error) {
  console.log('Cannot connect to the database:', short(error.message, 200));
  process.exit(1);
}

const select = (sql) => sequelize.query(sql, { type: 'SELECT' });

await step('server', async () => {
  const [row] = await select(
    "SELECT DB_NAME() AS databaseName, CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(40)) AS version",
  );
  return row;
});

// every table of the database with its columns, as the server itself describes them
const tables = new Map();
await step('catalog', async () => {
  const columns = await select(
    `SELECT t.name AS tableName, c.name AS columnName, ty.name AS typeName, c.max_length AS maxLength,
       CASE WHEN EXISTS (SELECT 1 FROM sys.index_columns ic WHERE ic.object_id = c.object_id
         AND ic.column_id = c.column_id AND ic.is_included_column = 0) THEN 1 ELSE 0 END AS inIndex
     FROM sys.tables t
     JOIN sys.columns c ON c.object_id = t.object_id
     JOIN sys.types ty ON ty.user_type_id = c.user_type_id
     WHERE t.is_ms_shipped = 0
     ORDER BY t.name, c.column_id`,
  );
  const rowCounts = await select(
    `SELECT t.name AS tableName, SUM(p.rows) AS rowsInTable
     FROM sys.tables t JOIN sys.partitions p ON p.object_id = t.object_id AND p.index_id IN (0, 1)
     WHERE t.is_ms_shipped = 0
     GROUP BY t.name`,
  );
  for (const column of columns) {
    const key = column.tableName.toLowerCase();
    if (!tables.has(key)) tables.set(key, { name: column.tableName, rows: 0, columns: new Map() });
    const room = roomOfColumn(column);
    tables.get(key).columns.set(column.columnName.toLowerCase(), {
      name: column.columnName,
      typeName: column.typeName,
      room,
      inIndex: Number(column.inIndex) === 1,
      measured: room !== null && room !== NO_LIMIT && MEASURED_TYPES.includes(column.typeName),
    });
  }
  for (const count of rowCounts) {
    const table = tables.get(count.tableName.toLowerCase());
    if (table) table.rows = Number(count.rowsInTable) || 0;
  }

  const sizes = { noLimit: 0, from4000: 0, from256to3999: 0, exactly255: 0, from100to254: 0, under100: 0 };
  let textColumns = 0;
  let allColumns = 0;
  let mostColumns = { table: '', columns: 0 };
  for (const table of tables.values()) {
    allColumns += table.columns.size;
    if (table.columns.size > mostColumns.columns) mostColumns = { table: table.name, columns: table.columns.size };
    for (const column of table.columns.values()) {
      if (column.room === null) continue;
      textColumns += 1;
      sizes[sizeGroupOf(column.room)] += 1;
    }
  }
  return { tables: tables.size, columns: allColumns, textColumns, textColumnsBySize: sizes, mostColumns };
});

if (report.catalog.stepFailed || !tables.size) {
  console.log(
    '\nThe list of tables and columns could not be read, so there is nothing to compare. Nothing was written.',
  );
  await sequelize.close().catch(() => {});
  process.exit(1);
}

// what the model files say, held against the database
await step('models', async () => {
  const result = {
    modelTables: 0,
    textColumns: 0,
    sameRoom: 0,
    moreRoom: 0,
    lessRoom: [],
    notTextInDatabase: [],
    tablesNotInDatabase: [],
    columnsNotInDatabase: [],
  };
  const seenTables = new Set();
  for (const model of Object.values(sequelize.models)) {
    const tableName = tableNameOf(model);
    if (seenTables.has(tableName.toLowerCase())) continue;
    seenTables.add(tableName.toLowerCase());
    result.modelTables += 1;
    const table = tables.get(tableName.toLowerCase());
    if (!table) {
      result.tablesNotInDatabase.push(tableName);
      continue;
    }
    for (const [name, attribute] of Object.entries(model.rawAttributes)) {
      if (typeKeyOf(attribute) === 'VIRTUAL') continue;
      const field = attribute.field || name;
      const column = table.columns.get(String(field).toLowerCase());
      if (!column) {
        result.columnsNotInDatabase.push(`${tableName}.${field}`);
        continue;
      }
      const wanted = roomOfAttribute(attribute);
      if (wanted === null) continue;
      result.textColumns += 1;
      column.model = wanted;
      if (column.room === null) {
        result.notTextInDatabase.push({
          column: `${tableName}.${field}`,
          model: sizeText(wanted),
          database: column.typeName,
        });
      } else if (hasLessRoom(column.room, wanted)) {
        result.lessRoom.push({
          column: `${tableName}.${field}`,
          model: sizeText(wanted),
          database: sizeText(column.room),
          inIndex: column.inIndex,
        });
      } else if (column.room === wanted) {
        result.sameRoom += 1;
      } else {
        result.moreRoom += 1;
      }
    }
  }
  return result;
});

// the longest text each limited column holds today
await step('longestStored', async () => {
  const result = {
    tablesMeasured: 0,
    emptyTables: 0,
    tooLargeTables: [],
    couldNotMeasure: [],
    columnsMeasured: 0,
    freeTextFull: [],
    freeTextNearlyFull: [],
    shortColumnsFull: 0,
    columns: [],
  };
  const toMeasure = [...tables.values()].filter((table) =>
    [...table.columns.values()].some((column) => column.measured),
  );
  let done = 0;
  for (const table of toMeasure) {
    done += 1;
    if (done % PROGRESS_EVERY === 0) console.log(`    ... ${done} of ${toMeasure.length} tables`);
    if (table.rows === 0) {
      result.emptyTables += 1;
      continue;
    }
    if (table.rows > ROW_CAP) {
      result.tooLargeTables.push({ table: table.name, rows: table.rows });
      continue;
    }
    const columns = [...table.columns.values()].filter((column) => column.measured);
    try {
      for (let start = 0; start < columns.length; start += COLUMNS_PER_QUERY) {
        const chunk = columns.slice(start, start + COLUMNS_PER_QUERY);
        const picks = chunk.map((column, index) => `MAX(LEN(${quoteName(column.name)})) AS m${index}`).join(', ');
        // NOLOCK: a length is all that is wanted, so the read neither waits for a save nor makes one wait
        const [row] = await select(`SELECT ${picks} FROM ${quoteName(table.name)} WITH (NOLOCK)`);
        chunk.forEach((column, index) => {
          column.longest = Number((row || {})[`m${index}`]) || 0;
        });
      }
    } catch (error) {
      result.couldNotMeasure.push({ table: table.name, error: short(error.original?.message || error.message, 200) });
      continue;
    }
    result.tablesMeasured += 1;
    for (const column of columns) {
      result.columnsMeasured += 1;
      const entry = { column: `${table.name}.${column.name}`, room: column.room, longest: column.longest };
      if (column.model !== undefined) entry.model = column.model === NO_LIMIT ? 'no limit' : column.model;
      if (column.inIndex) entry.inIndex = true;
      result.columns.push(entry);
      const isFull = column.longest >= column.room;
      if (column.room < FREE_TEXT_FROM) {
        if (isFull) result.shortColumnsFull += 1;
      } else if (isFull) {
        result.freeTextFull.push(entry);
      } else if (column.longest >= column.room * NEARLY_FULL) {
        result.freeTextNearlyFull.push(entry);
      }
    }
  }
  const fullestFirst = (one, other) => other.longest / other.room - one.longest / one.room;
  result.freeTextFull.sort(fullestFirst);
  result.freeTextNearlyFull.sort(fullestFirst);
  return result;
});

// the list columns: they must take a list of any length
await step('listColumns', async () => {
  const result = { columns: [] };
  for (const [modelName, columnName] of LIST_COLUMNS) {
    const model = sequelize.models[modelName];
    const table = model && tables.get(tableNameOf(model).toLowerCase());
    const column = table && table.columns.get(columnName.toLowerCase());
    if (!column) {
      result.columns.push({ column: `${modelName}.${columnName}`, room: 'not in the database' });
      continue;
    }
    const entry = {
      column: `${table.name}.${column.name}`,
      room: sizeText(column.room),
      hasLimit: column.room !== NO_LIMIT,
    };
    if (table.rows > 0 && table.rows <= ROW_CAP) {
      const [row] = await select(
        `SELECT MAX(LEN(${quoteName(column.name)})) AS longest FROM ${quoteName(table.name)} WITH (NOLOCK)`,
      );
      entry.longestToday = Number((row || {}).longest) || 0;
    }
    result.columns.push(entry);
  }
  return result;
});

report.finishedAt = new Date().toISOString();
const logFolder = path.join(HERE, '..', 'logs');
fs.mkdirSync(logFolder, { recursive: true });
const reportFile = path.join(logFolder, 'live-column-check.json');
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

// ---- what it all says ----
const line = (label, value) => console.log(`  ${label.padEnd(50)} ${value}`);
const list = (title, entries, show) => {
  if (!entries || !entries.length) return;
  console.log(`\n${title}`);
  for (const entry of entries.slice(0, SHOWN)) console.log('   ' + show(entry));
  if (entries.length > SHOWN) console.log(`   ... and ${entries.length - SHOWN} more (all are in the file)`);
};
const count = (entries) => (entries ? entries.length : '?');

const server = report.server || {};
const catalog = report.catalog || {};
const held = report.models || {};
const longest = report.longestStored || {};
const lists = report.listColumns || {};
const sizes = catalog.textColumnsBySize || {};

console.log('\nResult');
line('Database', `${server.databaseName ?? '?'} (SQL Server ${server.version ?? '?'})`);
line('Tables in the database / in the model files', `${catalog.tables ?? '?'} / ${held.modelTables ?? '?'}`);
line(
  'Table with the most columns',
  `${catalog.mostColumns?.table ?? '?'} - ${catalog.mostColumns?.columns ?? '?'} (MS SQL allows 1024)`,
);
line('Text columns in the database', catalog.textColumns ?? '?');
line('  no limit', sizes.noLimit ?? '?');
line('  4000 characters or more', sizes.from4000 ?? '?');
line('  256 to 3999', sizes.from256to3999 ?? '?');
line('  255', sizes.exactly255 ?? '?');
line('  100 to 254', sizes.from100to254 ?? '?');
line('  under 100', sizes.under100 ?? '?');
line('Model tables the database does not have yet', count(held.tablesNotInDatabase));
line('Model columns the database does not have yet', count(held.columnsNotInDatabase));
line('Model text columns: same room as the model', held.sameRoom ?? '?');
line('Model text columns: more room than the model', held.moreRoom ?? '?');
line('Model text columns: LESS room than the model', count(held.lessRoom));
line('Tables measured for the longest stored text', longest.tablesMeasured ?? '?');
line('  empty tables', longest.emptyTables ?? '?');
line(`  left out, above ${ROW_CAP} rows`, count(longest.tooLargeTables));
line('  could not be measured', count(longest.couldNotMeasure));
line(`Columns of ${FREE_TEXT_FROM}+ characters that are full`, count(longest.freeTextFull));
line(`Columns of ${FREE_TEXT_FROM}+ characters ${NEARLY_FULL * 100}% full or more`, count(longest.freeTextNearlyFull));
line('Short code columns that are full (normal)', longest.shortColumnsFull ?? '?');
for (const entry of lists.columns || []) {
  line(
    `List column ${entry.column}`,
    `${entry.room}${entry.longestToday !== undefined ? `, longest today ${entry.longestToday}` : ''}`,
  );
}

list(
  'Tables the models have and the database does not (made when the backend starts):',
  held.tablesNotInDatabase,
  (name) => name,
);
list(
  'Columns the models have and the database does not (added when the backend starts):',
  held.columnsNotInDatabase,
  (name) => name,
);
list(
  'LESS room in the database than the model file says - a text the screen allows can be refused here:',
  held.lessRoom,
  (entry) =>
    `${entry.column}: model ${entry.model}, database ${entry.database}${entry.inIndex ? ' (in an index)' : ''}`,
);
list(
  'A stored text already fills the whole column - a longer one is refused:',
  longest.freeTextFull,
  (entry) => `${entry.column}: ${entry.longest} of ${entry.room}`,
);
list('Nearly full:', longest.freeTextNearlyFull, (entry) => `${entry.column}: ${entry.longest} of ${entry.room}`);
list('Not measured (too many rows):', longest.tooLargeTables, (entry) => `${entry.table}: ${entry.rows} rows`);
list('Could not be measured:', longest.couldNotMeasure, (entry) => `${entry.table}: ${entry.error}`);

const limitedLists = (lists.columns || []).filter((entry) => entry.hasLimit);
if (limitedLists.length) {
  const names = limitedLists.map((entry) => entry.column).join(', ');
  console.log(`\n!! Still with a length limit: ${names}`);
  console.log('   Start the backend once (START_EDI.bat): it takes the limit off. Then run this check again.');
}
console.log(`\nKept in ${reportFile}\nNothing was written to the database.`);

await sequelize.close().catch(() => {});
process.exit(0);
