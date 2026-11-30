import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../../config/database.js';
import { BadRequestError, NotFoundError } from '../../../../core/http/index.js';
import { addColumnIfMissing, columnNames, createIndexIfMissing, createTableIfMissing } from '../../../../utils/db/sqlServer.js';

/** A SELECT with positional replacements, optionally inside a transaction. */
export const selectRows = (sql, replacements = [], transaction) =>
  sequelize.query(sql, {
    replacements,
    type: QueryTypes.SELECT,
    transaction,
  });

/** Any other statement (INSERT / UPDATE / DELETE / DDL). */
export const runSql = (sql, replacements = [], transaction) => sequelize.query(sql, { replacements, transaction });

export const startTransaction = () => sequelize.transaction();

export const toNumber = (value) => {
  const parsed = parseFloat(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};
export const round2 = (value) => Math.round((toNumber(value) + Number.EPSILON) * 100) / 100;
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const nowIso = () => new Date().toISOString();

/** The 400 every GST invoice check answers: { error: message }. */
export const badRequest = (message) => new BadRequestError(message, { body: { error: message } });
export const invoiceNotFound = () => new NotFoundError('Invoice not found', { body: { error: 'Invoice not found' } });

/** Status carried by an error (an ApiError, or the { status } errors of the number series / ledger checks). */
export const statusOf = (error) => error.statusCode || error.status;

export const parseJsonList = (text) => JSON.parse(text || '[]');

// MS SQL types: text that is indexed / unique is NVARCHAR(450) (or smaller), dates stay text like SQLite stored them
const INVOICE_COLUMNS = `kind NVARCHAR(100), invoiceNo NVARCHAR(450), date NVARCHAR(40), branchCode NVARCHAR(MAX), voucherId INT, status NVARCHAR(MAX), partyType NVARCHAR(MAX), partyName NVARCHAR(MAX), partyId INT,
  partyBranchId INT, ledgerId INT, address NVARCHAR(MAX), gstin NVARCHAR(MAX), stateName NVARCHAR(MAX), stateCode NVARCHAR(MAX), pos NVARCHAR(MAX), posName NVARCHAR(MAX), sez NVARCHAR(MAX), paymentOption NVARCHAR(MAX),
  countryCode NVARCHAR(MAX), currency NVARCHAR(MAX), exRate FLOAT, costCentre NVARCHAR(MAX), roundOff INT, gstExempt INT, hideExRate INT, rcm INT, withOut INT,
  prevInvoiceId INT, prevInvoiceNo NVARCHAR(MAX), prevInvoiceDate NVARCHAR(MAX), reason NVARCHAR(MAX), docketBy NVARCHAR(MAX), jobNo NVARCHAR(450), hawbNo NVARCHAR(MAX), mawbNo NVARCHAR(MAX), quotationNo NVARCHAR(MAX),
  email NVARCHAR(MAX), advance FLOAT, remarks NVARCHAR(MAX), linesJson NVARCHAR(MAX), chargeTotal FLOAT, grossInr FLOAT, igst FLOAT, cgst FLOAT, sgst FLOAT, roundOffAmt FLOAT, total FLOAT,
  totalFcy FLOAT, voidReason NVARCHAR(MAX), createdBy NVARCHAR(MAX), modifiedBy NVARCHAR(MAX), [bulk] INT, dockets NVARCHAR(MAX), irn NVARCHAR(MAX), ackNo NVARCHAR(MAX), ackDate NVARCHAR(MAX), signedQr NVARCHAR(MAX), irnStatus NVARCHAR(MAX),
  irnCancelReason NVARCHAR(MAX), mailLog NVARCHAR(MAX), division NVARCHAR(MAX)`;
const PROVISIONAL_COLUMNS =
  'jobNo NVARCHAR(450), partyName NVARCHAR(MAX), linesJson NVARCHAR(MAX), remarks NVARCHAR(MAX), createdBy NVARCHAR(MAX), modifiedBy NVARCHAR(MAX)';
export const DELETED_INVOICES_TABLE_SQL =
  "IF OBJECT_ID(N'AccSalesInvoiceDeleted', 'U') IS NULL CREATE TABLE AccSalesInvoiceDeleted (id INT IDENTITY(1,1) PRIMARY KEY, invoiceId INT, invoiceNo NVARCHAR(MAX), dataJson NVARCHAR(MAX), voucherJson NVARCHAR(MAX), deletedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40))";

// [name, type] of each column ([bulk] is quoted in the list because BULK is a reserved word on MS SQL)
const columnList = (sql) =>
  sql
    .split(',')
    .map((column) => column.trim().split(/\s+/))
    .filter((parts) => parts[0])
    .map((parts) => [parts[0].replace(/^\[|\]$/g, ''), parts.slice(1).join(' ').trim()]);

async function createInvoiceTables() {
  await createTableIfMissing(
    'AccSalesInvoices',
    `id INT IDENTITY(1,1) PRIMARY KEY, ${INVOICE_COLUMNS}, createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  // columns added after the first release are added to an existing table on first use
  const invoiceColumns = await columnNames('AccSalesInvoices');
  for (const [column, type] of columnList(INVOICE_COLUMNS)) {
    if (!invoiceColumns.has(column)) await addColumnIfMissing('AccSalesInvoices', column, type);
  }
  // invoiceNo is UNIQUE (a filtered index, so several empty numbers are allowed as on SQLite)
  await createIndexIfMissing('uq_accsalesinv_invoiceno', 'AccSalesInvoices', 'invoiceNo', {
    unique: true,
    where: 'invoiceNo IS NOT NULL',
  });
  await createIndexIfMissing('idx_accsalesinv_voucher', 'AccSalesInvoices', 'voucherId');
  await createTableIfMissing(
    'AccProvisionalSheets',
    `id INT IDENTITY(1,1) PRIMARY KEY, ${PROVISIONAL_COLUMNS}, createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  await createIndexIfMissing('uq_accprovsheet_job', 'AccProvisionalSheets', 'jobNo', {
    unique: true,
    where: 'jobNo IS NOT NULL',
  });
  await runSql(DELETED_INVOICES_TABLE_SQL);
  await createIndexIfMissing('idx_accsalesinv_job', 'AccSalesInvoices', 'jobNo');
  await createIndexIfMissing('idx_accsalesinv_kind_date', 'AccSalesInvoices', 'kind, date');
  await createIndexIfMissing('idx_accsalesinv_prev', 'AccSalesInvoices', 'prevInvoiceId');
  // iCAFFE: a party is billed only through its account (ledger) - the party master id is kept on its ledger
  await addColumnIfMissing('AccountLedgers', 'partyId', 'INT');
  // the same column the Ledger Account screen adds
  await addColumnIfMissing('AccountLedgers', 'isActive', 'TINYINT');
}

let tablesReady = null;

/** Makes the GST invoice tables (and the columns they need) once; a failure is retried on the next call. */
export const ensureInvoiceTables = () => {
  tablesReady =
    tablesReady ||
    createInvoiceTables().catch((error) => {
      tablesReady = null;
      throw error;
    });
  return tablesReady;
};
