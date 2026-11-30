import { createTableIfMissing } from '../../../../utils/db/sqlServer.js';

// The accounts-hub tables are created on first use (and once at startup): CREATE TABLE only when missing.
// Dates are kept as text (NVARCHAR(40)) like SQLite stored them, so the strings the code writes and compares stay the same.
const createdTables = new Set();

export async function ensureSimpleTable(table, columns) {
  if (createdTables.has(table)) return;
  await createTableIfMissing(
    table,
    `id INT IDENTITY(1,1) PRIMARY KEY, ${columns}, createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  createdTables.add(table);
}

const CHEQUE_LEAVES_COLUMNS =
  'bookId INT, chequeNo NVARCHAR(MAX), status NVARCHAR(MAX), reason NVARCHAR(MAX), byUser NVARCHAR(MAX)';
const TDS_CHALLAN_COLUMNS =
  'month NVARCHAR(MAX), section NVARCHAR(MAX), challanNo NVARCHAR(MAX), bsrCode NVARCHAR(MAX), paidOn NVARCHAR(MAX), amount FLOAT, interest FLOAT, remarks NVARCHAR(MAX), byUser NVARCHAR(MAX)';
const VOUCHER_AUDIT_COLUMNS =
  'voucherId INT, voucherNumber NVARCHAR(MAX), action NVARCHAR(MAX), byUser NVARCHAR(MAX), beforeJson NVARCHAR(MAX), afterJson NVARCHAR(MAX)';

// Trade Invoice extras (bill details, HBL / Master, SEZ, 2nd TDS, Hold Payment, the vendor's credit note against a
// bill): one row per voucher in its own table, so the Vouchers table is not changed
const PURCHASE_INFO_COLUMNS = `voucherId INT UNIQUE, kind NVARCHAR(MAX), desk NVARCHAR(MAX), billNo NVARCHAR(MAX), billDate NVARCHAR(MAX), dueDate NVARCHAR(MAX), hblNo NVARCHAR(MAX), mblNo NVARCHAR(MAX),
  isSez TINYINT DEFAULT 0, sezType NVARCHAR(MAX), tds1Section NVARCHAR(MAX), tds1Amount FLOAT, tds2Section NVARCHAR(MAX), tds2Amount FLOAT,
  againstVoucherId INT, cnReason NVARCHAR(MAX), holdPayment TINYINT DEFAULT 0, holdReason NVARCHAR(MAX), holdBy NVARCHAR(MAX), holdAt NVARCHAR(MAX), createdByName NVARCHAR(MAX)`;

// date and status are sized (not MAX) because idx_accib_status indexes them
const INTER_BRANCH_COLUMNS = `ibNo NVARCHAR(MAX), type NVARCHAR(MAX), fromBranch NVARCHAR(MAX), toBranch NVARCHAR(MAX), date NVARCHAR(40), amount FLOAT, fromLedgerId INT, toLedgerId INT,
  toLines NVARCHAR(MAX), refNo NVARCHAR(MAX), narration NVARCHAR(MAX), status NVARCHAR(40), raiseVoucherId INT, acceptVoucherId INT, reverseVoucherId INT,
  raisedBy NVARCHAR(MAX), decidedBy NVARCHAR(MAX), decidedAt NVARCHAR(MAX), returnReason NVARCHAR(MAX)`;

export const ensureChequeLeavesTable = () => ensureSimpleTable('AccChequeLeaves', CHEQUE_LEAVES_COLUMNS);
export const ensureTdsChallansTable = () => ensureSimpleTable('AccTdsChallans', TDS_CHALLAN_COLUMNS);
export const ensureVoucherAuditTable = () => ensureSimpleTable('AccVoucherAudit', VOUCHER_AUDIT_COLUMNS);
export const ensurePurchaseInfoTable = () => ensureSimpleTable('AccPurchaseInfo', PURCHASE_INFO_COLUMNS);
export const ensureInterBranchTable = () => ensureSimpleTable('AccInterBranch', INTER_BRANCH_COLUMNS);

// FinancialPeriods allows one row per year (its periodNo / financialYearId are UNIQUE), so month closing keeps its
// own register: one row per month 'YYYY-MM'
export async function ensureMonthClosingTable() {
  await createTableIfMissing(
    'AccMonthClosings',
    'id INT IDENTITY(1,1) PRIMARY KEY, month NVARCHAR(7) NOT NULL UNIQUE, isClosed TINYINT DEFAULT 0, closedBy NVARCHAR(100), closedOn NVARCHAR(40), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)',
  );
}
