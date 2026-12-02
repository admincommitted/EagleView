/**
 * Adds columns that a model defines but the database table does not have yet.
 * Only ADDs nullable columns — never drops, renames or changes existing ones,
 * so it is safe on a live database (unlike sync({ alter: true })).
 */

const typeKeyOf = (attribute) =>
  attribute.type && (attribute.type.key || (attribute.type.constructor && attribute.type.constructor.key));

const isConstantDefault = (value) =>
  value === undefined || value === null || ['string', 'number', 'boolean'].includes(typeof value);

// NOW / UUID etc. defaults are not written into the column: Sequelize fills them on insert
function columnDefinitionFor(attribute) {
  const defaultValue = attribute.defaultValue;
  if (isConstantDefault(defaultValue) && defaultValue !== undefined) {
    return { type: attribute.type, allowNull: true, defaultValue };
  }
  return { type: attribute.type, allowNull: true };
}

const tableNameOf = (model) => {
  const table = model.getTableName();
  return String(typeof table === 'string' ? table : table.tableName);
};

/**
 * Every column of every table of this database in ONE query: Map(lower-case table name -> Map(lower-case column
 * name -> the column name as spelled in the database)). Startup checks all models against it instead of asking the
 * database once per model.
 */
async function allTableColumns(sequelize) {
  const rows = await sequelize.query(
    'SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = SCHEMA_NAME()',
    { type: 'SELECT' },
  );
  const columns = new Map();
  for (const { tableName, columnName } of rows) {
    const key = String(tableName).toLowerCase();
    if (!columns.has(key)) columns.set(key, new Map());
    columns.get(key).set(String(columnName).toLowerCase(), String(columnName));
  }
  return columns;
}

/** The columns of a model's table from allTableColumns(), or null when the table is not there. */
const columnsOfModel = (columnsByTable, model) => (columnsByTable ? columnsByTable.get(tableNameOf(model).toLowerCase()) || null : undefined);

// columnsByTable (optional): the allTableColumns() result; without it the table is described on its own
async function ensureColumns(model, columnsByTable) {
  const queryInterface = model.sequelize.getQueryInterface();
  const table = model.getTableName();
  let existing = columnsOfModel(columnsByTable, model);
  if (existing === null) return []; // table not created yet: sync() makes it
  if (existing === undefined) {
    try {
      existing = new Set(Object.keys(await queryInterface.describeTable(table)).map((column) => column.toLowerCase()));
    } catch {
      return [];
    }
  }
  const added = [];
  for (const [name, attribute] of Object.entries(model.rawAttributes)) {
    const field = attribute.field || name;
    if (existing.has(String(field).toLowerCase()) || attribute.primaryKey) continue;
    if (typeKeyOf(attribute) === 'VIRTUAL') continue; // not a real column
    try {
      await queryInterface.addColumn(table, field, columnDefinitionFor(attribute));
      added.push(field);
    } catch (error) {
      console.warn(`[DB] could not add column ${field}: ${error.message}`);
    }
  }
  if (added.length) {
    const tableName = typeof table === 'string' ? table : table.tableName;
    console.log(`[DB] ${tableName}: added missing column(s) ${added.join(', ')}`);
  }
  return added;
}

export { allTableColumns, columnsOfModel, ensureColumns };
