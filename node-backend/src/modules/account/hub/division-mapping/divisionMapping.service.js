import { createTableIfMissing } from '../../../../utils/db/sqlServer.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { badRequest } from '../shared/hubHttp.js';
import { divisionMappingProblem, mappingRowsOf } from './divisionMappingRules.js';

const TABLE = 'AccDivisionAccounts';
let tableReady = false;

async function ensureTable() {
  if (tableReady) return;
  await createTableIfMissing(
    TABLE,
    'id INT IDENTITY(1,1) PRIMARY KEY, branchCode NVARCHAR(40), division NVARCHAR(10), ledgerId INT, email NVARCHAR(100), modifiedBy NVARCHAR(100), updatedAt NVARCHAR(40)',
  );
  tableReady = true;
}

/** Every active branch with its four divisions and the account and e-mail each is mapped to. */
export async function listDivisionMapping() {
  await ensureTable();
  const branches = await selectRows(
    "SELECT branchCode code, branchName name FROM CompanyBranches WHERE coalesce(status, 'Active') = 'Active' ORDER BY branchName, branchCode",
  );
  const mappings = await selectRows(
    `SELECT m.branchCode, m.division, m.ledgerId, m.email, m.modifiedBy, m.updatedAt, l.name accountName FROM ${TABLE} m LEFT JOIN AccountLedgers l ON l.id = m.ledgerId`,
  );
  return mappingRowsOf(branches, mappings);
}

/** Maps the ticked branch / divisions to one account and e-mail; answers how many were mapped. */
export async function saveDivisionMapping(body, userName = '') {
  const problem = divisionMappingProblem(body || {});
  if (problem) throw badRequest(problem);
  await ensureTable();
  const ledgerId = Number(body.ledgerId);
  if (!(await selectRows('SELECT id FROM AccountLedgers WHERE id = ?', [ledgerId])).length)
    throw badRequest('Pick the Account Name from the list');
  const email = String(body.email || '').trim() || null;
  const stamp = nowIso();
  for (const row of body.rows) {
    const branchCode = String(row.branchCode).trim();
    const [saved] = await selectRows(`SELECT id FROM ${TABLE} WHERE branchCode = ? AND division = ?`, [
      branchCode,
      row.division,
    ]);
    if (saved) {
      await runSql(`UPDATE ${TABLE} SET ledgerId = ?, email = ?, modifiedBy = ?, updatedAt = ? WHERE id = ?`, [
        ledgerId,
        email,
        userName || null,
        stamp,
        saved.id,
      ]);
    } else {
      await runSql(
        `INSERT INTO ${TABLE} (branchCode, division, ledgerId, email, modifiedBy, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`,
        [branchCode, row.division, ledgerId, email, userName || null, stamp],
      );
    }
  }
  return body.rows.length;
}
