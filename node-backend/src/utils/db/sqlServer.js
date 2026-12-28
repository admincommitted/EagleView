// Small MS SQL helpers for the code that builds its own tables / columns with raw SQL.
// They replace what SQLite did with PRAGMA table_info, sqlite_master and CREATE TABLE IF NOT EXISTS.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

/** [Name] - a table / column / index name quoted for MS SQL. */
export const quoteName = (name) => '[' + String(name).replace(/]/g, ']]') + ']';

// sys.columns.max_length is -1 for NVARCHAR(MAX); these are the text types that can carry a length limit
const NO_LENGTH_LIMIT = -1;
const LIMITED_TEXT_TYPES = ['nvarchar', 'varchar'];

const select = (sql, replacements = [], transaction) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction, __noScope: true });

/** The columns of a table as [{ name, type, maxLength (-1 = MAX), notnull, pk }] (empty when the table does not exist) - like PRAGMA table_info. */
export async function tableColumns(table, transaction) {
  return select(
    `SELECT c.name AS name, t.name AS type, c.max_length AS maxLength, CASE WHEN c.is_nullable = 1 THEN 0 ELSE 1 END AS notnull,
       CASE WHEN EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
         WHERE i.is_primary_key = 1 AND ic.object_id = c.object_id AND ic.column_id = c.column_id) THEN 1 ELSE 0 END AS pk
     FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id
     WHERE c.object_id = OBJECT_ID(?, 'U') ORDER BY c.column_id`,
    [String(table)],
    transaction,
  );
}

/** The column names of a table as a Set (empty when the table does not exist). */
export async function columnNames(table, transaction) {
  return new Set((await tableColumns(table, transaction)).map((column) => column.name));
}

export async function tableExists(table, transaction) {
  const rows = await select("SELECT CASE WHEN OBJECT_ID(?, 'U') IS NULL THEN 0 ELSE 1 END AS found", [String(table)], transaction);
  return Boolean(rows[0] && rows[0].found);
}

/** CREATE TABLE only when the table is not there yet (MS SQL has no CREATE TABLE IF NOT EXISTS). */
export async function createTableIfMissing(table, columnsSql, transaction) {
  await sequelize.query(
    `IF OBJECT_ID(N'${String(table).replace(/'/g, "''")}', 'U') IS NULL CREATE TABLE ${quoteName(table)} (${columnsSql})`,
    { transaction },
  );
}

/** ALTER TABLE ... ADD only when the column is not there yet. */
export async function addColumnIfMissing(table, column, typeSql, transaction) {
  const tableText = String(table).replace(/'/g, "''");
  const columnText = String(column).replace(/'/g, "''");
  await sequelize.query(
    `IF OBJECT_ID(N'${tableText}', 'U') IS NOT NULL AND COL_LENGTH(N'${tableText}', N'${columnText}') IS NULL
       ALTER TABLE ${quoteName(table)} ADD ${quoteName(column)} ${typeSql}`,
    { transaction },
  );
}

/**
 * Takes the length limit off text columns of a table (NVARCHAR(255), NVARCHAR(4000) ... become NVARCHAR(MAX)).
 * For a column that keeps a whole list as JSON text: with a limit, the save is refused as soon as the list grows
 * past it. Only the column type changes - every row keeps what it holds, and empty / NOT NULL stays as it was.
 * Safe to run on every start: a column that has no limit already, is not text, or is not there is left alone.
 * Returns the names of the columns it changed.
 */
export async function makeTextColumnsUnlimited(table, columnNames) {
  const wanted = new Set(columnNames.map((name) => String(name).toLowerCase()));
  const changed = [];
  for (const column of await tableColumns(table)) {
    const hasLimit = LIMITED_TEXT_TYPES.includes(column.type) && Number(column.maxLength) !== NO_LENGTH_LIMIT;
    if (!wanted.has(column.name.toLowerCase()) || !hasLimit) continue;
    try {
      await sequelize.query(
        `ALTER TABLE ${quoteName(table)} ALTER COLUMN ${quoteName(column.name)} NVARCHAR(MAX) ${column.notnull ? 'NOT NULL' : 'NULL'}`,
        { __noScope: true },
      );
      changed.push(column.name);
    } catch (error) {
      console.warn(`[DB] ${table}.${column.name} keeps its length limit:`, error.original?.message || error.message);
    }
  }
  return changed;
}

/**
 * SQLite lets a UNIQUE column hold any number of NULLs; MS SQL allows only one. Every UNIQUE constraint / unique
 * index that has a nullable column is replaced by a filtered unique index (WHERE col IS NOT NULL ...), which keeps
 * the SQLite rule: values must be unique, empty (NULL) ones may repeat. Safe to run on every start.
 */
export async function allowManyNullsInUniques() {
  const uniques = await select(
    `SELECT OBJECT_NAME(i.object_id) AS tableName, i.name AS indexName, i.is_unique_constraint AS isConstraint,
       STRING_AGG(CAST(c.name AS NVARCHAR(MAX)), '|') WITHIN GROUP (ORDER BY ic.key_ordinal) AS columnNames,
       STRING_AGG(CASE WHEN c.is_nullable = 1 THEN CAST(c.name AS NVARCHAR(MAX)) END, '|') AS nullableColumns
     FROM sys.indexes i
     JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
     JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
     JOIN sys.tables t ON t.object_id = i.object_id
     WHERE i.is_unique = 1 AND i.is_primary_key = 0 AND i.has_filter = 0
     GROUP BY i.object_id, i.name, i.is_unique_constraint
     HAVING SUM(CAST(c.is_nullable AS INT)) > 0`,
  );
  const changed = [];
  for (const unique of uniques) {
    const columns = unique.columnNames.split('|');
    const nullable = String(unique.nullableColumns || '').split('|').filter(Boolean);
    const table = quoteName(unique.tableName);
    const drop = unique.isConstraint
      ? `ALTER TABLE ${table} DROP CONSTRAINT ${quoteName(unique.indexName)}`
      : `DROP INDEX ${quoteName(unique.indexName)} ON ${table}`;
    // a model's own unique index keeps its name: Sequelize's sync() re-creates a model index whose name it cannot find
    const name = unique.isConstraint
      ? `uqn_${unique.tableName}_${columns.join('_')}`.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 120)
      : unique.indexName;
    const filter = nullable.map((column) => `${quoteName(column)} IS NOT NULL`).join(' AND ');
    try {
      await sequelize.transaction(async (transaction) => {
        await sequelize.query(drop, { transaction, __noScope: true });
        await sequelize.query(
          `CREATE UNIQUE INDEX ${quoteName(name)} ON ${table} (${columns.map(quoteName).join(', ')}) WHERE ${filter}`,
          { transaction, __noScope: true },
        );
      });
      changed.push(`${unique.tableName}(${columns.join(',')})`);
    } catch (error) {
      console.warn(`[DB] unique ${unique.tableName}(${columns.join(',')}) kept as it was:`, error.original?.message || error.message);
    }
  }
  if (changed.length) console.log('[DB] unique columns now allow several empty values:', changed.join(', '));
  return changed;
}

// the longest text every MS SQL version takes in an index key: 900 bytes, which is 450 characters of NVARCHAR
const INDEX_KEY_TEXT_LENGTH = 450;

/** The column names of an index's column list: 'kamId, [status] DESC' -> ['kamId', 'status']. */
export const keyColumnsOf = (columnsSql) =>
  String(columnsSql || '')
    .split(',')
    .map((part) =>
      part
        .trim()
        .split(/\s+/)[0]
        .replace(/^[["`]|[\]"`]$/g, ''),
    )
    .filter(Boolean);

/**
 * MS SQL cannot index NVARCHAR(MAX). A table made before its indexed columns were given a length (or copied over from
 * SQLite, where every text column came out as MAX) keeps that type: its index could never be made, and every call
 * that prepares the table failed - the BE Amendments register and the Sales screens did not open for that reason.
 * The columns of an index that are still MAX get a length here. Only the type changes, and only when every value
 * already fits; a column with a longer value, or one MS SQL refuses to change, is left as it is and named in the log.
 * Returns the names of the columns it sized.
 */
export async function sizeTextColumnsForIndex(table, columns, transaction) {
  const wanted = new Set(columns.map((name) => String(name).toLowerCase()));
  const sized = [];
  for (const column of await tableColumns(table, transaction)) {
    const isUnlimitedText = LIMITED_TEXT_TYPES.includes(column.type) && Number(column.maxLength) === NO_LENGTH_LIMIT;
    if (!wanted.has(column.name.toLowerCase()) || !isUnlimitedText) continue;
    try {
      const rows = await select(
        `SELECT MAX(LEN(${quoteName(column.name)})) AS longest FROM ${quoteName(table)}`,
        [],
        transaction,
      );
      const longest = Number(rows[0] && rows[0].longest) || 0;
      if (longest > INDEX_KEY_TEXT_LENGTH) {
        console.warn(`[DB] ${table}.${column.name} holds a value of ${longest} characters and cannot be indexed`);
        continue;
      }
      await sequelize.query(
        `ALTER TABLE ${quoteName(table)} ALTER COLUMN ${quoteName(column.name)} ${column.type.toUpperCase()}(${INDEX_KEY_TEXT_LENGTH}) ${column.notnull ? 'NOT NULL' : 'NULL'}`,
        { transaction, __noScope: true },
      );
      sized.push(column.name);
    } catch (error) {
      console.warn(`[DB] ${table}.${column.name} could not be given a length:`, error.original?.message || error.message);
    }
  }
  if (sized.length) {
    console.log(`[DB] ${table}: ${sized.join(', ')} given a length of ${INDEX_KEY_TEXT_LENGTH} so that it can be indexed`);
  }
  return sized;
}

/**
 * CREATE [UNIQUE] INDEX only when an index of that name is not on the table yet. When MS SQL refuses it, the text
 * columns of the index that are still NVARCHAR(MAX) are given a length (see sizeTextColumnsForIndex) and it is tried
 * once more. A unique index is a rule of the data, so a failure to make it stays an error; a plain index only makes
 * reading faster, so the table is used without it and the log says so - a screen must not stay shut because of a
 * missing speed-up.
 */
export async function createIndexIfMissing(indexName, table, columnsSql, { unique = false, where = '' } = {}, transaction) {
  const tableText = String(table).replace(/'/g, "''");
  const indexText = String(indexName).replace(/'/g, "''");
  const create = () =>
    sequelize.query(
      `IF OBJECT_ID(N'${tableText}', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'${indexText}' AND object_id = OBJECT_ID(N'${tableText}'))
       CREATE ${unique ? 'UNIQUE ' : ''}INDEX ${quoteName(indexName)} ON ${quoteName(table)} (${columnsSql})${where ? ' WHERE ' + where : ''}`,
      { transaction },
    );
  try {
    await create();
  } catch (firstError) {
    let error = firstError;
    const sized = await sizeTextColumnsForIndex(table, keyColumnsOf(columnsSql), transaction).catch(() => []);
    if (sized.length) {
      try {
        await create();
        return;
      } catch (secondError) {
        error = secondError;
      }
    }
    if (unique) throw error;
    console.warn(
      `[DB] index ${indexName} on ${table} was not made (the table is used without it):`,
      error.original?.message || error.message,
    );
  }
}
