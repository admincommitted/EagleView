// Indexes for the job tables. Job / invoice / item / container rows are always read by their parent id, and jobs
// by jobNo / BE no / SB no, but Sequelize only creates the primary key. Every index is created only when it is missing,
// so it is safe to run on each start; a column that does not exist in the table (old database) is skipped.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';
import { createIndexIfMissing, quoteName, tableColumns } from './sqlServer.js';

const WANTED = [
  ['ImportJob', ['jobNo']],
  ['ImportJob', ['icegateUniqueId']],
  ['ImportJob', ['status']],
  ['ImportJob', ['jobDate']],
  ['ImportInvoice', ['importJobId']],
  ['ImportItem', ['importInvoiceId']],
  ['ImportItem', ['importJobId']],
  ['ImportContainer', ['importJobId']],
  ['ImportFinalDoc', ['beNo']],
  ['ExportJob', ['jobNo']],
  ['ExportJob', ['sbNo']],
  ['ExportJob', ['icegateUniqueId']],
  ['ExportJob', ['status']],
  ['ExportJob', ['jobDate']],
  ['ExportInvoice', ['exportJobId']],
  ['ExportItem', ['exportInvoiceId']],
  ['ExportItem', ['exportJobId']],
  ['ExportContainer', ['exportJobId']],
  ['ExportDocument', ['exportJobId']],
  ['ExportDrawback', ['exportJobId']],
  ['ExportLicense', ['exportJobId']],
  ['LicenseExportItem', ['licenseId']],
  ['LicenseImportItem', ['licenseId']],
  ['ExportFinalDoc', ['sbNo']],
  ['ExportFinalDoc', ['jobNo']],
  ['TariffComponent', ['tariffHeaderId']],
  ['PartyBranch', ['partyId']],
  ['PartyADCode', ['partyId']],
  ['PartyDocument', ['partyId']],
  ['PartyItemMaster', ['partyId']],
  // AWB module: master/house AWB by number, child rows by awbId, tracking + logs + WhatsApp queue by awbNumber
  ['Airwaybill', ['awbNumber']],
  ['Airwaybill', ['status']],
  ['HouseAWB', ['awbNumber']],
  ['HouseAWB', ['masterAwbNumber']],
  ['HouseAWB', ['masterAwbId']],
  ['AwbOci', ['awbId']],
  ['AwbDimension', ['awbId']],
  ['AwbRateLine', ['awbId']],
  ['AwbOtherCharge', ['awbId']],
  ['SpecialHandlingCode', ['awbId']],
  ['AwbLog', ['awbNumber']],
  ['AwbTracking', ['awbNumber']],
  ['WhatsappNotificationQueue', ['sent']],
  ['WhatsappNotificationQueue', ['awbNumber']],
  // Accounts: voucher lines by voucher / ledger
  ['Voucher', ['voucherTypeId']],
  ['VoucherDetail', ['voucherId']],
  ['VoucherDetail', ['ledgerId']],
];

function tableNameOf(model) {
  const tableName = model.getTableName();
  return typeof tableName === 'string' ? tableName : tableName.tableName;
}

const indexNameFor = (table, columns) => `idx_${table}_${columns.join('_')}`.replace(/[^A-Za-z0-9_]/g, '_');

async function indexExists(table, indexName) {
  const rows = await sequelize.query(
    "SELECT 1 AS found FROM sys.indexes WHERE name = ? AND object_id = OBJECT_ID(?, 'U')",
    { replacements: [indexName, table], type: QueryTypes.SELECT, __noScope: true },
  );
  return rows.length > 0;
}

async function ensureOneIndex(table, columns, columnCache, result) {
  if (!columnCache[table]) columnCache[table] = await tableColumns(table);
  if (!columnCache[table].length) {
    result.skipped.push(table + ' (no table)');
    return;
  }
  const byName = new Map(columnCache[table].map((column) => [column.name, column]));
  const missing = columns.filter((column) => !byName.has(column));
  if (missing.length) {
    result.skipped.push(`${table}(${missing.join(',')}) column missing`);
    return;
  }
  // NVARCHAR(MAX) / TEXT columns cannot be an index key on MS SQL
  const notIndexable = columns.filter((column) => ['ntext', 'text'].includes(byName.get(column).type) || byName.get(column).maxLength === -1);
  if (notIndexable.length) {
    result.skipped.push(`${table}(${notIndexable.join(',')}) long text column`);
    return;
  }
  const indexName = indexNameFor(table, columns);
  if (await indexExists(table, indexName)) {
    result.existing.push(indexName);
    return;
  }
  await createIndexIfMissing(indexName, table, columns.map(quoteName).join(', '));
  result.created.push(indexName);
}

/** Creates the missing indexes; returns { created, skipped, existing }. schema: see schemaSnapshot.js. */
async function ensureJobIndexes({ log = console, schema } = {}) {
  const result = { created: [], skipped: [], existing: [] };
  const columnCache = {};
  for (const [modelName, columns] of WANTED) {
    const model = sequelize.models[modelName];
    if (!model) {
      result.skipped.push(modelName + ' (no model)');
      continue;
    }
    const table = tableNameOf(model);
    const indexName = indexNameFor(table, columns);
    if (schema?.hasIndex(table, indexName)) {
      result.existing.push(indexName);
      continue;
    }
    try {
      await ensureOneIndex(table, columns, columnCache, result);
    } catch (error) {
      result.skipped.push(`${table}(${columns.join(',')}) ${error.message}`);
    }
  }
  if (result.created.length) log.log('[DB] indexes created:', result.created.join(', '));
  if (result.skipped.length) log.warn('[DB] indexes skipped:', result.skipped.join('; '));
  return result;
}

/** SQLite needed PRAGMA optimize here; MS SQL keeps its query statistics up to date on its own. */
async function optimizeDb() {}

/** SQLite folded its WAL file back here; MS SQL manages its own log, so there is nothing to do. */
async function checkpointDb() {}

export { ensureJobIndexes, optimizeDb, checkpointDb };
