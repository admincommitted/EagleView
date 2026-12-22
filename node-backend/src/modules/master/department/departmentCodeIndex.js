// The Department code is optional, but MS SQL lets a UNIQUE column hold only one empty (NULL) value, so with a plain
// unique constraint the second department saved without a code was refused. The code stays unique where it is
// given - department.service checks that, whatever its case - and on MS SQL the database keeps that guard with a
// unique index that leaves the empty codes out (WHERE code IS NOT NULL).
//
// Run at start-up after the table is made. It only ever replaces a plain unique constraint / index on code (the one
// an older model made) with the filtered one; no row is changed, and on a table that already has it nothing is done.

const FILTERED_INDEX = 'UX_Departments_code_given';

const quoted = (name) => '[' + String(name).replace(/]/g, ']]') + ']';

/** The plain (unfiltered) unique constraints and indexes on Departments.code: [{ name, isConstraint }]. */
async function plainUniqueOnCode(sequelize) {
  const rows = await sequelize.query(
    `SELECT i.name AS name, i.is_unique_constraint AS isConstraint
       FROM sys.indexes i
       JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
       JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
      WHERE i.object_id = OBJECT_ID('Departments') AND i.is_unique = 1 AND i.is_primary_key = 0
        AND i.has_filter = 0 AND c.name = 'code'
        AND (SELECT COUNT(*) FROM sys.index_columns x WHERE x.object_id = i.object_id AND x.index_id = i.index_id) = 1`,
    { type: 'SELECT' },
  );
  return (rows || []).map((row) => ({ name: row.name, isConstraint: Boolean(Number(row.isConstraint)) }));
}

async function hasFilteredIndex(sequelize) {
  const rows = await sequelize.query(
    `SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('Departments') AND name = '${FILTERED_INDEX}'`,
    { type: 'SELECT' },
  );
  return (rows || []).length > 0;
}

/**
 * Lets any number of departments go without a code on MS SQL. Other databases (SQLite in the tests) already allow
 * many empty values in a unique column, so nothing is done there. Comes back with what it did, for the log.
 */
export async function allowEmptyDepartmentCodes(sequelize) {
  if (sequelize.getDialect() !== 'mssql') return { changed: false, reason: 'not MS SQL' };
  const plain = await plainUniqueOnCode(sequelize);
  for (const { name, isConstraint } of plain) {
    const sql = isConstraint
      ? `ALTER TABLE [Departments] DROP CONSTRAINT ${quoted(name)}`
      : `DROP INDEX ${quoted(name)} ON [Departments]`;
    await sequelize.query(sql);
  }
  const hadFiltered = await hasFilteredIndex(sequelize);
  if (!hadFiltered) {
    await sequelize.query(
      `CREATE UNIQUE INDEX ${quoted(FILTERED_INDEX)} ON [Departments] ([code]) WHERE [code] IS NOT NULL`,
    );
  }
  return { changed: plain.length > 0 || !hadFiltered, dropped: plain.map((one) => one.name), created: !hadFiltered };
}

export { FILTERED_INDEX };
