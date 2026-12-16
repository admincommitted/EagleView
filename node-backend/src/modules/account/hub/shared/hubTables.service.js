import { addColumnIfMissing, createTableIfMissing } from '../../../../utils/db/sqlServer.js';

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

// The boxes of the Receipt / Payment / Journal Voucher screens, one row per voucher in its own table (the Vouchers
// table is not changed). The boxes the search reads are sized; `entries` holds the lines as they were typed.
const VOUCHER_ENTRY_COLUMNS = `voucherId INT UNIQUE, screen NVARCHAR(20), bookLedgerId INT, costCentreId INT, referenceNo NVARCHAR(50), payBy NVARCHAR(20), chqNo NVARCHAR(25), chqDate NVARCHAR(40),
  invoiceAmount FLOAT, bankName NVARCHAR(50), shipperName NVARCHAR(100), payTo NVARCHAR(50), bankGstin NVARCHAR(20), verifiedBy NVARCHAR(15), verifiedDate NVARCHAR(40), currency NVARCHAR(3), exRate FLOAT,
  printOption NVARCHAR(30), entries NVARCHAR(MAX), enteredBy NVARCHAR(100), modifiedBy NVARCHAR(100)`;

export const ensureChequeLeavesTable = () => ensureSimpleTable('AccChequeLeaves', CHEQUE_LEAVES_COLUMNS);
export const ensureTdsChallansTable = () => ensureSimpleTable('AccTdsChallans', TDS_CHALLAN_COLUMNS);
export const ensureVoucherAuditTable = () => ensureSimpleTable('AccVoucherAudit', VOUCHER_AUDIT_COLUMNS);
export const ensurePurchaseInfoTable = () => ensureSimpleTable('AccPurchaseInfo', PURCHASE_INFO_COLUMNS);
// the boxes of the Raise and Accept pages that have no column of their own (DD / CQ, Document Dt, Docket No,
// Verified By ...), kept as one text each; added to a table made before these pages were
const INTER_BRANCH_BOX_COLUMNS = ['raiseBoxes', 'acceptBoxes'];
let hasInterBranchBoxes = false;
export async function ensureInterBranchTable() {
  await ensureSimpleTable('AccInterBranch', INTER_BRANCH_COLUMNS);
  if (hasInterBranchBoxes) return;
  for (const column of INTER_BRANCH_BOX_COLUMNS) await addColumnIfMissing('AccInterBranch', column, 'NVARCHAR(MAX)');
  hasInterBranchBoxes = true;
}
export const ensureVoucherEntryTable = () => ensureSimpleTable('AccVoucherEntry', VOUCHER_ENTRY_COLUMNS);

// TDS Payable Updation: the challan boxes of a TDS payment voucher (one row per voucher), and what that challan
// adjusted of each deduction - a deduction being a voucher and the TDS account it credited
const TDS_CHALLAN_HEAD_COLUMNS = `paymentVoucherId INT UNIQUE, challanNo NVARCHAR(50), challanDate NVARCHAR(40), bankBranch NVARCHAR(50), bankChallanNo NVARCHAR(50),
  instrument NVARCHAR(50), bsrCode NVARCHAR(50), interest FLOAT, penalty FLOAT, enteredBy NVARCHAR(100), modifiedBy NVARCHAR(100)`;
const TDS_CHALLAN_LINE_COLUMNS =
  'paymentVoucherId INT, deductionVoucherId INT, tdsLedgerId INT, adjustedAmount FLOAT, effectiveDate NVARCHAR(40), enteredBy NVARCHAR(100)';
export async function ensureTdsChallanTables() {
  await ensureSimpleTable('AccTdsChallanHeads', TDS_CHALLAN_HEAD_COLUMNS);
  await ensureSimpleTable('AccTdsChallanLines', TDS_CHALLAN_LINE_COLUMNS);
}

// Remittance (Clubbing & Posting): one row per Remittance No - the invoices of a tie-up agent clubbed together
// (`entries`), the boxes of the clubbing (`header`) and of its posting (`posting`), and the voucher once it is posted
const REMITTANCE_CLUB_COLUMNS = `remittanceNo NVARCHAR(40), date NVARCHAR(10), partyLedgerId INT, creditorLedgerId INT, currency NVARCHAR(3), branchCode NVARCHAR(20), division NVARCHAR(2),
  fcAmount FLOAT, total FLOAT, header NVARCHAR(MAX), entries NVARCHAR(MAX), posting NVARCHAR(MAX), voucherId INT, enteredBy NVARCHAR(100), modifiedBy NVARCHAR(100)`;
export const ensureRemittanceClubsTable = () => ensureSimpleTable('AccRemittanceClubs', REMITTANCE_CLUB_COLUMNS);

// GSTR 2: the documents of the GSTR-2A / GSTR-2B files uploaded from the GST portal, one row per invoice or note.
// A file uploaded again for the same GSTIN and return period takes the place of the earlier one.
const GSTR2_PORTAL_COLUMNS = `gstin NVARCHAR(15), retPeriod NVARCHAR(10), ctin NVARCHAR(15), supplier NVARCHAR(200), kind NVARCHAR(30), docNo NVARCHAR(50), docDate NVARCHAR(10),
  docValue FLOAT, taxable FLOAT, igst FLOAT, cgst FLOAT, sgst FLOAT, cess FLOAT, itcAvailable TINYINT DEFAULT 1, fileName NVARCHAR(200), uploadedBy NVARCHAR(100)`;
export const ensureGstr2PortalTable = () => ensureSimpleTable('AccGstr2Portal', GSTR2_PORTAL_COLUMNS);

// CSR Posting: one row per Cargo Sales Report posted - its party and fortnight, the AWBs it covers (`awbs`), the boxes
// of the screen (`header`) and its voucher
const CSR_POSTING_COLUMNS = `partyType NVARCHAR(20), partyKey NVARCHAR(60), partyName NVARCHAR(200), csrPeriod NVARCHAR(10), branchCode NVARCHAR(20), partyLedgerId INT, postingDate NVARCHAR(10),
  dueToAirline FLOAT, awbs NVARCHAR(MAX), header NVARCHAR(MAX), voucherId INT, enteredBy NVARCHAR(100)`;
export const ensureCsrPostingsTable = () => ensureSimpleTable('AccCsrPostings', CSR_POSTING_COLUMNS);

// FinancialPeriods allows one row per year (its periodNo / financialYearId are UNIQUE), so month closing keeps its
// own register: one row per month 'YYYY-MM'
export async function ensureMonthClosingTable() {
  await createTableIfMissing(
    'AccMonthClosings',
    'id INT IDENTITY(1,1) PRIMARY KEY, month NVARCHAR(7) NOT NULL UNIQUE, isClosed TINYINT DEFAULT 0, closedBy NVARCHAR(100), closedOn NVARCHAR(40), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)',
  );
}
