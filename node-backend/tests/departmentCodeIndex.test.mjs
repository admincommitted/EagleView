// The start-up step that lets departments go without a code on MS SQL (a stand-in database records the SQL).
// Run: node tests/departmentCodeIndex.test.mjs
import assert from 'node:assert/strict';
import { allowEmptyDepartmentCodes, FILTERED_INDEX } from '../src/modules/master/department/departmentCodeIndex.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};

// plain: the unique constraints / indexes the database says it has on code; filtered: whether ours is there
function standIn({ dialect = 'mssql', plain = [], filtered = false }) {
  const ran = [];
  return {
    ran,
    getDialect: () => dialect,
    async query(sql) {
      if (/FROM sys\.indexes i/.test(sql)) return plain;
      if (/WHERE object_id = OBJECT_ID\('Departments'\) AND name =/.test(sql))
        return filtered ? [{ name: FILTERED_INDEX }] : [];
      ran.push(sql.replace(/\s+/g, ' ').trim());
      return [];
    },
  };
}

const older = standIn({ plain: [{ name: 'UQ__Departme__357D4CF9A1B2', isConstraint: 1 }] });
const result = await allowEmptyDepartmentCodes(older);
check('a table made by the older model: its unique constraint goes, the filtered index comes', older.ran, [
  'ALTER TABLE [Departments] DROP CONSTRAINT [UQ__Departme__357D4CF9A1B2]',
  `CREATE UNIQUE INDEX [${FILTERED_INDEX}] ON [Departments] ([code]) WHERE [code] IS NOT NULL`,
]);
check('and it says so', [result.changed, result.dropped, result.created], [true, ['UQ__Departme__357D4CF9A1B2'], true]);

const index = standIn({ plain: [{ name: 'departments_code', isConstraint: 0 }] });
await allowEmptyDepartmentCodes(index);
check(
  'a plain unique index (not a constraint) is dropped as an index',
  index.ran[0],
  'DROP INDEX [departments_code] ON [Departments]',
);

const fresh = standIn({});
await allowEmptyDepartmentCodes(fresh);
check('a new table (no unique on code): only the filtered index is made', fresh.ran, [
  `CREATE UNIQUE INDEX [${FILTERED_INDEX}] ON [Departments] ([code]) WHERE [code] IS NOT NULL`,
]);

const done = standIn({ filtered: true });
check(
  'a table that already has it: nothing is run',
  [await allowEmptyDepartmentCodes(done), done.ran],
  [{ changed: false, dropped: [], created: false }, []],
);

const odd = standIn({ plain: [{ name: 'UQ]x', isConstraint: 1 }], filtered: true });
await allowEmptyDepartmentCodes(odd);
check('a name with ] is quoted safely', odd.ran, ['ALTER TABLE [Departments] DROP CONSTRAINT [UQ]]x]']);

const sqlite = standIn({ dialect: 'sqlite' });
check(
  'SQLite already takes many empty codes: nothing is run',
  [(await allowEmptyDepartmentCodes(sqlite)).changed, sqlite.ran],
  [false, []],
);

console.log(`Department code index: ${passed} checks pass`);
