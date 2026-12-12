// One-time copy of the old SQLite database (database.sqlite) into the MS SQL database of node-backend/.env.
//
// Before running: start the backend once on the (empty) MS SQL database, so that it creates every table with the
// right types (Sequelize models + the tables the modules create themselves), then stop it.
//
//   node scripts/copySqliteToMssql.js                 -> copy every table (a table that already has rows is skipped)
//   node scripts/copySqliteToMssql.js --replace       -> empty the MS SQL table first, then copy (re-run after a test)
//   node scripts/copySqliteToMssql.js --tables=Users,Vouchers   -> only these tables
//   node scripts/copySqliteToMssql.js --sqlite=D:\path\database.sqlite   -> another SQLite file
//
// What it does, per table:
//   - a table that MS SQL does not have (old backups etc.) is created from the SQLite columns
//   - a column that MS SQL does not have (screen-added form fields) is added
//   - a text column too short for the longest SQLite value is widened; an INT column too small becomes BIGINT
//   - rows are copied with their own id (IDENTITY_INSERT), so every link between tables stays the same
//   - every value is converted to the column type; a date / number that cannot be read becomes NULL and is counted
//   - rows MS SQL refuses are written to logs/sqlite_copy_rejects/<table>.jsonl (nothing is dropped silently)
//   - at the end the row counts of both databases are compared; the report goes to logs/sqlite_copy_report.txt
// The SQLite file is opened READ-ONLY: it is never changed.
//
// The copy was done on 30-Nov-2026 and the backend no longer installs the sqlite3 package (it is not needed to run
// EagleView). To run this script again, install it for that once:   npm install sqlite3 --no-save
import fs from 'node:fs';
import path from 'node:path';
import sqlite3 from 'sqlite3';
import { QueryTypes } from 'sequelize';
import { BACKEND_ROOT, LOGS_DIR } from '../src/config/env.js';
import { sequelize } from '../src/config/database.js';
import { allowManyNullsInUniques } from '../src/utils/db/sqlServer.js';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const SQLITE_FILE = args.sqlite || path.join(BACKEND_ROOT, 'database.sqlite');
const REPLACE = Boolean(args.replace);
const ONLY_TABLES = args.tables ? new Set(String(args.tables).split(',').map((name) => name.trim())) : null;
const REJECTS_DIR = path.join(LOGS_DIR, 'sqlite_copy_rejects');
const REPORT_FILE = path.join(LOGS_DIR, 'sqlite_copy_report.txt');
const CELLS_PER_BATCH = 60000;
const INT_MAX = 2147483647;

const report = [];
const say = (line) => {
  console.log(line);
  report.push(line);
};

// ---------- SQLite (read only) ----------
function openSqlite(file) {
  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(file, sqlite3.OPEN_READONLY, (error) => (error ? reject(error) : resolve(db)));
  });
}
const sqliteAll = (db, sql, params = []) =>
  new Promise((resolve, reject) => db.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows))));
const sqliteQuote = (name) => '"' + String(name).replace(/"/g, '""') + '"';

// ---------- MS SQL ----------
const msQuote = (name) => '[' + String(name).replace(/]/g, ']]') + ']';
const msText = (text) => "N'" + String(text).replace(/'/g, "''") + "'";
const msSelect = (sql, replacements = []) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
const msRun = (sql) => sequelize.query(sql);

async function msColumns(table) {
  return msSelect(
    `SELECT c.name, t.name AS type, c.max_length AS maxLength, c.precision, c.scale, c.is_nullable AS nullable,
       c.is_identity AS isIdentity, c.default_object_id AS hasDefault,
       (SELECT COUNT(*) FROM sys.index_columns ic WHERE ic.object_id = c.object_id AND ic.column_id = c.column_id) AS inIndex
     FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id
     WHERE c.object_id = OBJECT_ID(?, 'U') ORDER BY c.column_id`,
    [table],
  );
}

function typeText(column) {
  const type = column.type;
  if (['nvarchar', 'nchar'].includes(type)) return `${type}(${column.maxLength === -1 ? 'max' : column.maxLength / 2})`;
  if (['varchar', 'char', 'varbinary', 'binary'].includes(type)) return `${type}(${column.maxLength === -1 ? 'max' : column.maxLength})`;
  if (['decimal', 'numeric'].includes(type)) return `${type}(${column.precision},${column.scale})`;
  if (['datetime2', 'datetimeoffset', 'time'].includes(type)) return `${type}(${column.scale})`;
  if (['text', 'ntext'].includes(type)) return 'nvarchar(max)';
  return type;
}

// ---------- value conversion ----------
const INT_TYPES = new Set(['int', 'bigint', 'smallint', 'tinyint']);
const NUMBER_TYPES = new Set(['float', 'real', 'decimal', 'numeric', 'money', 'smallmoney']);
const DATE_TIME_TYPES = new Set(['datetimeoffset', 'datetime2', 'datetime', 'smalldatetime']);
const TEXT_TYPES = new Set(['nvarchar', 'varchar', 'nchar', 'char', 'text', 'ntext']);

const twoDigits = (number) => String(number).padStart(2, '0');

// SQLite text '2026-11-30 10:20:30.123 +00:00', ISO '2026-11-30T10:20:30.123Z', '2026-11-30', or epoch milliseconds
function readDateTime(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? new Date(value > 1e11 ? value : value * 1000) : null;
  const text = String(value).trim();
  if (!text) return null;
  const match = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(text);
  let date;
  if (match) {
    const zone = !match[3] || /^z$/i.test(match[3]) ? 'Z' : match[3].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
    date = new Date(`${match[1]}T${match[2] || '00:00:00'}${zone}`);
  } else {
    date = new Date(text);
  }
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1753 || date.getUTCFullYear() > 9999) return null;
  return date;
}

function isoUtc(date, withOffset) {
  const text =
    `${date.getUTCFullYear()}-${twoDigits(date.getUTCMonth() + 1)}-${twoDigits(date.getUTCDate())}T` +
    `${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}:${twoDigits(date.getUTCSeconds())}.` +
    String(date.getUTCMilliseconds()).padStart(3, '0');
  return withOffset ? text + '+00:00' : text;
}

function readDateOnly(value) {
  const text = String(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (match) {
    const date = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`);
    return Number.isNaN(date.getTime()) ? null : `${match[1]}-${match[2]}-${match[3]}`;
  }
  const date = readDateTime(value);
  return date ? isoUtc(date, false).slice(0, 10) : null;
}

/** The value as MS SQL's column type wants it in the JSON batch; { value, lost } where lost = it could not be read. */
function convert(value, column) {
  if (value === null || value === undefined) return { value: null };
  const type = column.type;
  if (Buffer.isBuffer(value)) {
    if (type === 'varbinary' || type === 'binary') return { value: value.toString('base64') };
    value = value.toString('utf8');
  }
  if (INT_TYPES.has(type) || type === 'bit') {
    if (typeof value === 'boolean') return { value: value ? 1 : 0 };
    const text = String(value).trim().toLowerCase();
    if (text === '') return { value: null };
    if (type === 'bit') {
      if (['true', 'yes', 'y'].includes(text)) return { value: 1 };
      if (['false', 'no', 'n'].includes(text)) return { value: 0 };
      const number = Number(text);
      return Number.isFinite(number) ? { value: number ? 1 : 0 } : { value: null, lost: true };
    }
    const number = Number(text);
    if (!Number.isFinite(number)) return { value: null, lost: true };
    return { value: Math.trunc(number) };
  }
  if (NUMBER_TYPES.has(type)) {
    if (typeof value === 'boolean') return { value: value ? 1 : 0 };
    const text = String(value).trim().replace(/,/g, '');
    if (text === '') return { value: null };
    const number = Number(text);
    return Number.isFinite(number) ? { value: number } : { value: null, lost: true };
  }
  if (type === 'date') {
    if (String(value).trim() === '') return { value: null };
    const day = readDateOnly(value);
    return day ? { value: day } : { value: null, lost: true };
  }
  if (DATE_TIME_TYPES.has(type)) {
    if (String(value).trim() === '') return { value: null };
    const date = readDateTime(value);
    return date ? { value: isoUtc(date, type === 'datetimeoffset') } : { value: null, lost: true };
  }
  if (type === 'time') return { value: String(value) };
  if (TEXT_TYPES.has(type)) return { value: typeof value === 'string' ? value : String(value) };
  return { value: String(value) };
}

// a NOT NULL column without a default gets a neutral value when SQLite had NULL (SQLite did not enforce it)
function fillerFor(column) {
  if (DATE_TIME_TYPES.has(column.type)) return isoUtc(new Date(), column.type === 'datetimeoffset');
  if (column.type === 'date') return isoUtc(new Date(), false).slice(0, 10);
  if (INT_TYPES.has(column.type) || NUMBER_TYPES.has(column.type) || column.type === 'bit') return 0;
  return '';
}

// ---------- schema: create / add / widen ----------
function msTypeForSqlite(declaredType, stats) {
  const declared = String(declaredType || '').toUpperCase();
  if (/INT/.test(declared)) return stats.maxAbs > INT_MAX ? 'BIGINT' : 'INT';
  if (/REAL|FLOA|DOUB|NUMERIC|DECIMAL/.test(declared)) return 'FLOAT';
  if (/BOOL/.test(declared)) return 'TINYINT';
  if (/DATE|TIME/.test(declared)) return 'NVARCHAR(40)';
  if (/BLOB/.test(declared)) return 'VARBINARY(MAX)';
  return 'NVARCHAR(MAX)';
}

async function sqliteColumnStats(db, table, column) {
  const name = sqliteQuote(column);
  const [row] = await sqliteAll(
    db,
    `SELECT MAX(length(CAST(${name} AS TEXT))) AS maxLength,
       MAX(CASE WHEN typeof(${name}) = 'integer' THEN abs(${name}) END) AS maxAbs FROM ${sqliteQuote(table)}`,
  );
  return { maxLength: row.maxLength || 0, maxAbs: row.maxAbs || 0 };
}

async function createTableFromSqlite(db, table, sqliteColumns) {
  const definitions = [];
  const primaryKeys = sqliteColumns.filter((column) => column.pk > 0);
  for (const column of sqliteColumns) {
    const stats = await sqliteColumnStats(db, table, column.name);
    const isIdentity = primaryKeys.length === 1 && column.pk === 1 && /INT/i.test(column.type);
    if (isIdentity) {
      definitions.push(`${msQuote(column.name)} ${stats.maxAbs > INT_MAX ? 'BIGINT' : 'INT'} IDENTITY(1,1) PRIMARY KEY`);
      continue;
    }
    let type = msTypeForSqlite(column.type, stats);
    if (column.pk > 0 && type === 'NVARCHAR(MAX)') type = 'NVARCHAR(450)';
    definitions.push(`${msQuote(column.name)} ${type} NULL`);
  }
  if (primaryKeys.length > 1) definitions.push(`PRIMARY KEY (${primaryKeys.map((column) => msQuote(column.name)).join(', ')})`);
  await msRun(`CREATE TABLE ${msQuote(table)} (${definitions.join(', ')})`);
}

async function fitColumns(db, table, sqliteColumns, notes) {
  let columns = await msColumns(table);
  const byName = new Map(columns.map((column) => [column.name.toLowerCase(), column]));
  for (const sqliteColumn of sqliteColumns) {
    const column = byName.get(sqliteColumn.name.toLowerCase());
    const stats = await sqliteColumnStats(db, table, sqliteColumn.name);
    if (!column) {
      const type = msTypeForSqlite(sqliteColumn.type, stats);
      await msRun(`ALTER TABLE ${msQuote(table)} ADD ${msQuote(sqliteColumn.name)} ${type} NULL`);
      notes.push(`added column ${sqliteColumn.name} ${type}`);
      continue;
    }
    const isText = ['nvarchar', 'varchar', 'nchar', 'char'].includes(column.type) && column.maxLength !== -1;
    const length = ['nvarchar', 'nchar'].includes(column.type) ? column.maxLength / 2 : column.maxLength;
    if (isText && stats.maxLength > length) {
      // a column in an index cannot be MAX: 450 characters is the most an index key allows for NVARCHAR
      const wider = column.inIndex ? (stats.maxLength <= 450 ? `NVARCHAR(450)` : null) : 'NVARCHAR(MAX)';
      if (!wider) {
        notes.push(`!! ${column.name}: values up to ${stats.maxLength} chars but the column is indexed (${length}) - longer rows will be refused`);
      } else {
        await msRun(`ALTER TABLE ${msQuote(table)} ALTER COLUMN ${msQuote(column.name)} ${wider} ${column.nullable ? 'NULL' : 'NOT NULL'}`);
        notes.push(`widened ${column.name} ${typeText(column)} -> ${wider} (longest value ${stats.maxLength})`);
      }
    }
    if (column.type === 'int' && stats.maxAbs > INT_MAX && !column.inIndex) {
      await msRun(`ALTER TABLE ${msQuote(table)} ALTER COLUMN ${msQuote(column.name)} BIGINT ${column.nullable ? 'NULL' : 'NOT NULL'}`);
      notes.push(`${column.name} INT -> BIGINT (value up to ${stats.maxAbs})`);
    }
  }
  // SQLite never checked a text length (STRING = 255, STRING(20) ...): longer values were simply kept. So that the app
  // keeps accepting them, every short text column that is not part of an index becomes NVARCHAR(4000).
  let widened = 0;
  for (const column of await msColumns(table)) {
    const isShortText = ['nvarchar', 'varchar'].includes(column.type) && column.maxLength !== -1;
    const length = column.type === 'nvarchar' ? column.maxLength / 2 : column.maxLength;
    if (!isShortText || length >= 4000 || column.inIndex) continue;
    try {
      await msRun(`ALTER TABLE ${msQuote(table)} ALTER COLUMN ${msQuote(column.name)} NVARCHAR(4000) ${column.nullable ? 'NULL' : 'NOT NULL'}`);
      widened += 1;
    } catch (error) {
      notes.push(`kept ${column.name} ${typeText(column)} (${error.original?.message || error.message})`);
    }
  }
  if (widened) notes.push(`${widened} short text column(s) -> NVARCHAR(4000) (SQLite had no length limit)`);
  columns = await msColumns(table);
  return columns;
}

// ---------- copy ----------
function writeRejects(table, rows, error) {
  fs.mkdirSync(REJECTS_DIR, { recursive: true });
  const file = path.join(REJECTS_DIR, `${table}.jsonl`);
  for (const row of rows) fs.appendFileSync(file, JSON.stringify({ error, row }) + '\n');
}

function insertSql(table, columns, json, hasIdentity) {
  const names = columns.map((column) => msQuote(column.name)).join(', ');
  const withClause = columns
    .map((column) => `${msQuote(column.name)} ${typeText(column)} '$."${column.name.replace(/"/g, '\\"').replace(/'/g, "''")}"'`)
    .join(', ');
  const insert = `INSERT INTO ${msQuote(table)} WITH (TABLOCK) (${names}) SELECT ${names} FROM OPENJSON(${msText(json)}) WITH (${withClause});`;
  return hasIdentity ? `SET IDENTITY_INSERT ${msQuote(table)} ON; ${insert} SET IDENTITY_INSERT ${msQuote(table)} OFF;` : insert;
}

async function insertBatch(table, columns, rows, hasIdentity, counters) {
  try {
    await msRun(insertSql(table, columns, JSON.stringify(rows), hasIdentity));
    counters.copied += rows.length;
  } catch (error) {
    if (hasIdentity) await msRun(`SET IDENTITY_INSERT ${msQuote(table)} OFF`).catch(() => {});
    if (rows.length === 1) {
      counters.rejected += 1;
      writeRejects(table, rows, error.original?.message || error.message);
      return;
    }
    // find the refused row(s): halve the batch until single rows are left
    const middle = Math.ceil(rows.length / 2);
    await insertBatch(table, columns, rows.slice(0, middle), hasIdentity, counters);
    await insertBatch(table, columns, rows.slice(middle), hasIdentity, counters);
  }
}

async function copyTable(db, table) {
  const notes = [];
  const sqliteColumns = await sqliteAll(db, `PRAGMA table_info(${sqliteQuote(table)})`);
  const [{ total }] = await sqliteAll(db, `SELECT COUNT(*) AS total FROM ${sqliteQuote(table)}`);

  const [{ found }] = await msSelect("SELECT CASE WHEN OBJECT_ID(?, 'U') IS NULL THEN 0 ELSE 1 END AS found", [table]);
  if (!found) {
    await createTableFromSqlite(db, table, sqliteColumns);
    notes.push('table created from the SQLite columns (MS SQL did not have it)');
  }
  const [{ existing }] = await msSelect(`SELECT COUNT_BIG(*) AS existing FROM ${msQuote(table)}`);
  if (Number(existing) > 0) {
    if (!REPLACE) return { table, total, copied: 0, rejected: 0, lost: 0, filled: 0, skipped: true, notes: [`MS SQL already has ${existing} rows - skipped (use --replace)`] };
    await msRun(`DELETE FROM ${msQuote(table)}`);
    notes.push(`emptied (${existing} old rows)`);
  }

  const msCols = await fitColumns(db, table, sqliteColumns, notes);
  const msByName = new Map(msCols.map((column) => [column.name.toLowerCase(), column]));
  // an old id too big for the INT identity (an id that once came from Date.now()): MS SQL gives the row a new id.
  // Only for tables whose ids nothing points to (checked: ExportItems / ExportDrawbacks, re-created on every save).
  const identity = msCols.find((column) => column.isIdentity);
  let renumber = false;
  if (identity && identity.type === 'int') {
    const sourceIdentity = sqliteColumns.find((column) => column.name.toLowerCase() === identity.name.toLowerCase());
    if (sourceIdentity && (await sqliteColumnStats(db, table, sourceIdentity.name)).maxAbs > INT_MAX) {
      renumber = true;
      notes.push(`ids too big for INT - the rows got new ids from MS SQL (old ids kept nowhere: nothing links to them)`);
    }
  }
  const usable = (column) => msByName.has(column.name.toLowerCase()) && !(renumber && msByName.get(column.name.toLowerCase()).isIdentity);
  const copyColumns = sqliteColumns.filter(usable).map((column) => msByName.get(column.name.toLowerCase()));
  const sourceNames = sqliteColumns.filter(usable).map((column) => column.name);
  const hasIdentity = copyColumns.some((column) => column.isIdentity);
  // NOT NULL columns that SQLite does not have at all: give them a value too
  const missingRequired = msCols.filter(
    (column) => !column.nullable && !column.isIdentity && !column.hasDefault && !copyColumns.includes(column),
  );
  const insertColumns = [...copyColumns, ...missingRequired];

  const counters = { copied: 0, rejected: 0, lost: 0, filled: 0 };
  const lostByColumn = {};
  const batchSize = Math.max(100, Math.min(5000, Math.floor(CELLS_PER_BATCH / Math.max(1, insertColumns.length))));
  let lastRowid = -Infinity;
  let offset = 0;
  const selectList = sourceNames.map(sqliteQuote).join(', ');
  for (;;) {
    let rows;
    try {
      rows = await sqliteAll(
        db,
        `SELECT rowid AS __rowid, ${selectList} FROM ${sqliteQuote(table)} WHERE rowid > ? ORDER BY rowid LIMIT ?`,
        [lastRowid === -Infinity ? -9e15 : lastRowid, batchSize],
      );
    } catch {
      // WITHOUT ROWID table
      rows = await sqliteAll(db, `SELECT ${selectList} FROM ${sqliteQuote(table)} LIMIT ? OFFSET ?`, [batchSize, offset]);
    }
    if (!rows.length) break;
    offset += rows.length;
    if (rows[rows.length - 1].__rowid !== undefined) lastRowid = rows[rows.length - 1].__rowid;
    const batch = rows.map((row) => {
      const out = {};
      sourceNames.forEach((sourceName, index) => {
        const column = copyColumns[index];
        const { value, lost } = convert(row[sourceName], column);
        let finalValue = value;
        if (lost) {
          counters.lost += 1;
          lostByColumn[column.name] = (lostByColumn[column.name] || 0) + 1;
        }
        if (finalValue === null && !column.nullable && !column.isIdentity) {
          finalValue = fillerFor(column);
          counters.filled += 1;
        }
        out[column.name] = finalValue;
      });
      for (const column of missingRequired) out[column.name] = fillerFor(column);
      return out;
    });
    await insertBatch(table, insertColumns, batch, hasIdentity, counters);
    if (total > 50000 && offset % (batchSize * 20) < batchSize) console.log(`  ${table}: ${counters.copied + counters.rejected} / ${total}`);
  }
  const [{ after }] = await msSelect(`SELECT COUNT_BIG(*) AS after FROM ${msQuote(table)}`);
  if (Object.keys(lostByColumn).length) notes.push('unreadable values set to NULL: ' + Object.entries(lostByColumn).map(([name, count]) => `${name}=${count}`).join(', '));
  if (counters.filled) notes.push(`${counters.filled} NULL value(s) in NOT NULL columns filled with a neutral value`);
  return { table, total, ...counters, after: Number(after), notes };
}

async function setForeignKeys(on) {
  const tables = await msSelect("SELECT DISTINCT OBJECT_NAME(parent_object_id) AS name FROM sys.foreign_keys");
  for (const { name } of tables) {
    try {
      await msRun(`ALTER TABLE ${msQuote(name)} ${on ? 'WITH CHECK CHECK' : 'NOCHECK'} CONSTRAINT ALL`);
    } catch (error) {
      if (!on) throw error;
      // old rows point to rows that no longer exist (SQLite did not always check): keep checking new rows only
      await msRun(`ALTER TABLE ${msQuote(name)} CHECK CONSTRAINT ALL`);
      say(`  note: ${name} has rows whose link points to a missing row - the link is checked for new rows only (${error.original?.message || error.message})`);
    }
  }
}

async function main() {
  if (!fs.existsSync(SQLITE_FILE)) throw new Error('SQLite file not found: ' + SQLITE_FILE);
  fs.mkdirSync(LOGS_DIR, { recursive: true });
  const db = await openSqlite(SQLITE_FILE);
  await sequelize.authenticate();
  const [{ dbName }] = await msSelect('SELECT DB_NAME() AS dbName');
  say(`SQLite ${SQLITE_FILE}  ->  MS SQL ${sequelize.config.host} / ${dbName}   (${new Date().toISOString()})`);

  const tables = (await sqliteAll(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"))
    .map((row) => row.name)
    .filter((name) => !ONLY_TABLES || ONLY_TABLES.has(name));
  say(`${tables.length} table(s)`);

  // SQLite allowed many NULLs in a UNIQUE column; MS SQL needs filtered unique indexes for that
  await allowManyNullsInUniques();
  await setForeignKeys(false);
  const results = [];
  try {
    for (const table of tables) {
      const started = Date.now();
      try {
        const result = await copyTable(db, table);
        results.push(result);
        const status = result.skipped ? 'SKIPPED' : result.after === result.total ? 'OK' : 'CHECK';
        say(`${status.padEnd(7)} ${table}: sqlite ${result.total}, mssql ${result.after ?? '-'}, rejected ${result.rejected} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
        for (const note of result.notes) say(`          ${note}`);
      } catch (error) {
        results.push({ table, failed: true });
        say(`FAILED  ${table}: ${error.original?.message || error.message}`);
      }
    }
  } finally {
    await setForeignKeys(true);
  }

  const bad = results.filter((result) => result.failed || (!result.skipped && result.after !== result.total));
  say('');
  say(bad.length ? `${bad.length} table(s) need a look: ${bad.map((result) => result.table).join(', ')}` : 'All copied tables have the same row count as SQLite.');
  if (fs.existsSync(REJECTS_DIR)) say(`Refused rows (if any): ${REJECTS_DIR}`);
  fs.writeFileSync(REPORT_FILE, report.join('\n') + '\n');
  say(`Report: ${REPORT_FILE}`);
  db.close();
  await sequelize.close();
}

main().catch(async (error) => {
  console.error('Copy stopped:', error.original?.message || error.message);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
