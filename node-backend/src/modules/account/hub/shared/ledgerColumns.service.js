import { addColumnIfMissing, columnNames } from '../../../../utils/db/sqlServer.js';
import { ensureSimpleTable } from './hubTables.service.js';

// Ledger Account fields as on iCAFFE's Ledger Account screen. The extra columns are added to AccountLedgers the first
// time they are needed (only added - nothing is dropped or changed; on SQLite a copy of the database file was saved
// first with VACUUM INTO, MS SQL has no such statement and is backed up by its own server jobs). Extra addresses,
// bank accounts and the bill-wise opening balance live in their own tables.
export const LEDGER_EXTRA_COLUMNS = {
  accountCode: 'NVARCHAR(MAX)',
  accountType: 'NVARCHAR(MAX)',
  dealingBranch: 'NVARCHAR(MAX)',
  monthlyBudget: 'FLOAT',
  creditMode: 'NVARCHAR(MAX)',
  businessType: 'NVARCHAR(MAX)',
  isUnregistered: 'TINYINT DEFAULT 0',
  isBlacklisted: 'TINYINT DEFAULT 0',
  blacklistReason: 'NVARCHAR(MAX)',
  isComposite: 'TINYINT DEFAULT 0',
  isFixedDeposit: 'TINYINT DEFAULT 0',
  isTdsExempt: 'TINYINT DEFAULT 0',
  partyTdsLedgerId: 'INT',
  msmeNo: 'NVARCHAR(MAX)',
  msmeType: 'NVARCHAR(MAX)',
  msmeActivity: 'NVARCHAR(MAX)',
  msmeAgreementDays: 'INT',
  isActive: 'TINYINT DEFAULT 1',
  createdByName: 'NVARCHAR(MAX)',
  modifiedByName: 'NVARCHAR(MAX)',
  // the boxes of the Ledger Account screen that came later (13-Dec-2026)
  partyType: 'NVARCHAR(40)',
  tan: 'NVARCHAR(10)',
  depRateIt: 'FLOAT',
  depRateCo: 'FLOAT',
  assetLifeCo: 'FLOAT',
  assetLifeAs6: 'FLOAT',
  isMsme: 'TINYINT DEFAULT 0',
  msmeAgreement: 'NVARCHAR(3)',
  isTdsAccount: 'TINYINT DEFAULT 0',
  // the lists of its windows, each kept as one piece of text
  tdsExemptions: 'NVARCHAR(MAX)',
  creditLimits: 'NVARCHAR(MAX)',
  creditDaysByDivision: 'NVARCHAR(MAX)',
  businessTypes: 'NVARCHAR(MAX)',
  branchVisibility: 'NVARCHAR(MAX)',
  assetDetails: 'NVARCHAR(MAX)',
  bankDetails: 'NVARCHAR(MAX)',
};

// what the Party Address and Bank windows and the opening balance entry keep besides the first columns
const CHILD_EXTRA_COLUMNS = {
  AccLedgerAddresses: {
    srNo: 'INT',
    address2: 'NVARCHAR(MAX)',
    fax1: 'NVARCHAR(MAX)',
    fax2: 'NVARCHAR(MAX)',
    email2: 'NVARCHAR(MAX)',
    tan: 'NVARCHAR(MAX)',
    mobile: 'NVARCHAR(MAX)',
    website: 'NVARCHAR(MAX)',
    unlocCode: 'NVARCHAR(MAX)',
    gstinType: 'NVARCHAR(MAX)',
    gstStateCode: 'NVARCHAR(MAX)',
    isSez: 'TINYINT DEFAULT 0',
    isGstExempt: 'TINYINT DEFAULT 0',
  },
  AccLedgerBanks: {
    srNo: 'INT',
    accountType: 'NVARCHAR(MAX)',
    vendorCode: 'NVARCHAR(MAX)',
    bankCity: 'NVARCHAR(MAX)',
    email: 'NVARCHAR(MAX)',
    mailAddress: 'NVARCHAR(MAX)',
  },
  AccLedgerOpenings: { isForeign: 'TINYINT DEFAULT 0', currency: 'NVARCHAR(MAX)', exRate: 'FLOAT', fcAmount: 'FLOAT' },
};

let ledgerColumnsReady = false;
let ledgerColumnsSetup = null;
let ledgerColumnNameCache = null;

/** Adds the extra ledger columns and the ledger child tables once; parallel callers share the same run. */
export function ensureLedgerColumns() {
  if (ledgerColumnsReady) return Promise.resolve();
  if (!ledgerColumnsSetup) ledgerColumnsSetup = runLedgerColumnSetup();
  return ledgerColumnsSetup;
}

// a failed setup is tried again by the next caller
async function runLedgerColumnSetup() {
  try {
    await setUpLedgerColumns();
  } catch (error) {
    ledgerColumnsSetup = null;
    throw error;
  }
}

async function setUpLedgerColumns() {
  if (ledgerColumnsReady) return;
  const existingColumns = await columnNames('AccountLedgers');
  const missingColumns = Object.keys(LEDGER_EXTRA_COLUMNS).filter((column) => !existingColumns.has(column));
  for (const column of missingColumns) await addColumnIfMissing('AccountLedgers', column, LEDGER_EXTRA_COLUMNS[column]);
  await ensureSimpleTable(
    'AccLedgerAddresses',
    'ledgerId INT, label NVARCHAR(MAX), address NVARCHAR(MAX), city NVARCHAR(MAX), state NVARCHAR(MAX), pinCode NVARCHAR(MAX), country NVARCHAR(MAX), gstin NVARCHAR(MAX), contactPerson NVARCHAR(MAX), phone NVARCHAR(MAX), email NVARCHAR(MAX), isDefault TINYINT DEFAULT 0',
  );
  await ensureSimpleTable(
    'AccLedgerBanks',
    'ledgerId INT, bankName NVARCHAR(MAX), accountName NVARCHAR(MAX), accountNo NVARCHAR(MAX), ifsc NVARCHAR(MAX), branch NVARCHAR(MAX), swift NVARCHAR(MAX), isDefault TINYINT DEFAULT 0',
  );
  await ensureSimpleTable(
    'AccLedgerOpenings',
    'ledgerId INT, docNo NVARCHAR(MAX), docDate NVARCHAR(MAX), dueDate NVARCHAR(MAX), dc NVARCHAR(MAX), amount FLOAT, jobNo NVARCHAR(MAX), remarks NVARCHAR(MAX)',
  );
  for (const [table, columns] of Object.entries(CHILD_EXTRA_COLUMNS)) {
    for (const [column, type] of Object.entries(columns)) await addColumnIfMissing(table, column, type);
  }
  ledgerColumnNameCache = null;
  ledgerColumnsReady = true;
}

/** The column names of AccountLedgers (read once). */
export async function ledgerColumnNames() {
  ledgerColumnNameCache = ledgerColumnNameCache || (await columnNames('AccountLedgers'));
  return ledgerColumnNameCache;
}
