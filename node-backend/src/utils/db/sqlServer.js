// Small MS SQL helpers for the code that builds its own tables / columns with raw SQL.
// They replace what SQLite did with PRAGMA table_info, sqlite_master and CREATE TABLE IF NOT EXISTS.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

/** [Name] - a table / column / index name quoted for MS SQL. */
export const quoteName = (name) => '[' + String(name).replace(/]/g, ']]') + ']';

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

/** CREATE [UNIQUE] INDEX only when an index of that name is not on the table yet. */
export async function createIndexIfMissing(indexName, table, columnsSql, { unique = false, where = '' } = {}, transaction) {
  const tableText = String(table).replace(/'/g, "''");
  const indexText = String(indexName).replace(/'/g, "''");
  await sequelize.query(
    `IF OBJECT_ID(N'${tableText}', 'U') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'${indexText}' AND object_id = OBJECT_ID(N'${tableText}'))
       CREATE ${unique ? 'UNIQUE ' : ''}INDEX ${quoteName(indexName)} ON ${quoteName(table)} (${columnsSql})${where ? ' WHERE ' + where : ''}`,
    { transaction },
  );
}
