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
  ledgerColumnNameCache = null;
  ledgerColumnsReady = true;
}

/** The column names of AccountLedgers (read once). */
export async function ledgerColumnNames() {
  ledgerColumnNameCache = ledgerColumnNameCache || (await columnNames('AccountLedgers'));
  return ledgerColumnNameCache;
}
