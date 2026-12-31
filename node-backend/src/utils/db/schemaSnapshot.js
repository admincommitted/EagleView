// What the database has, read in two short queries at the start. Asking table by table took several queries for each
// of the 170-odd tables, one after the other, and that was most of the time the server needed to start.
// The snapshot only says what may be left out: anything it does not show is checked and made the old way.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';

const TABLE_COLUMNS_SQL = `SELECT t.name AS tableName, c.name AS name
  FROM sys.tables t JOIN sys.columns c ON c.object_id = t.object_id WHERE t.schema_id = SCHEMA_ID('dbo')`;
const TABLE_INDEXES_SQL = `SELECT t.name AS tableName, i.name AS name
  FROM sys.tables t JOIN sys.indexes i ON i.object_id = t.object_id
  WHERE t.schema_id = SCHEMA_ID('dbo') AND i.name IS NOT NULL`;

const select = (sql) => sequelize.query(sql, { type: QueryTypes.SELECT, __noScope: true });

function namesByTable(rows) {
  const tables = new Map();
  for (const { tableName, name } of rows) {
    if (!tables.has(tableName)) tables.set(tableName, new Set());
    tables.get(tableName).add(name);
  }
  return tables;
}

const isVirtual = (attribute) => attribute.type?.key === 'VIRTUAL' || attribute.type?.constructor?.key === 'VIRTUAL';

// a model with a schema of its own is never found here, so it is checked the old way
const tableNameOf = (model) => {
  const table = model.getTableName();
  return typeof table === 'string' ? table : null;
};

/** The tables, columns and index names of the database as they are now. */
export async function readSchema() {
  const [columnRows, indexRows] = await Promise.all([select(TABLE_COLUMNS_SQL), select(TABLE_INDEXES_SQL)]);
  const columns = namesByTable(columnRows);
  const indexes = namesByTable(indexRows);
  const hasIndex = (table, indexName) => Boolean(indexes.get(table)?.has(indexName));

  return {
    hasIndex,
    /** The table is there with every index of the model: sync() would find nothing to do. */
    isSynced(model) {
      const table = tableNameOf(model);
      return columns.has(table) && (model._indexes || []).every((index) => hasIndex(table, index.name));
    },
    /** Every column of the model is in its table: ensureColumns() would find nothing to add. */
    hasEveryColumn(model) {
      const known = columns.get(tableNameOf(model));
      if (!known) return false;
      return Object.entries(model.rawAttributes).every(
        ([name, attribute]) => attribute.primaryKey || isVirtual(attribute) || known.has(attribute.field || name),
      );
    },
  };
}
