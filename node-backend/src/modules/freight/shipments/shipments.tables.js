import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { addColumnIfMissing, columnNames, createIndexIfMissing, createTableIfMissing } from '../../../utils/db/sqlServer.js';

/** Raw SELECT: the rows as plain objects. */
export const selectRows = (sql, replacements = [], transaction) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction });

/** Raw INSERT / UPDATE / DELETE / DDL. */
export const execute = (sql, replacements = [], transaction) => sequelize.query(sql, { replacements, transaction });

/** Searchable docket columns; every other field of the form is kept in dataJson. */
export const DOCKET_COLUMNS = [
  'docketNo',
  'division',
  'branchCode',
  'docketDate',
  'clearanceDate',
  'customsOnly',
  'jobType',
  'shipmentType',
  'houseType',
  'cargoType',
  'freightTerm',
  'nomination',
  'shipmentTerm',
  'mainParty',
  'mainPartyId',
  'mainAddress',
  'otherParty',
  'overseasAgent',
  'subAgent',
  'billingType',
  'billingParty',
  'billingAddress',
  'notifyParty',
  'cha',
  'mawbNo',
  'mawbDate',
  'hawbNo',
  'hawbDate',
  'carrier',
  'flightVessel',
  'voyage',
  'etd',
  'eta',
  'igmNo',
  'igmDate',
  'originPort',
  'destinationPort',
  'dischargePort',
  'clearanceAt',
  'pkgs',
  'pkgUnit',
  'grossWeight',
  'chargeableWeight',
  'volume',
  'goodsDesc',
  'stage',
  'currentStatus',
  'docketOwner',
  'referenceNo',
  'remarks',
  'marketingPerson',
  'quotationNo',
  'placeOfSupply',
  'costCentre',
  'ediJobNo',
  'poNo',
];
export const NUMBER_COLUMNS = new Set([
  'pkgs',
  'grossWeight',
  'chargeableWeight',
  'volume',
  'customsOnly',
  'mainPartyId',
]);

// Columns that are UNIQUE or in an index cannot be NVARCHAR(MAX) on MS SQL, so they get a fitting size.
const INDEXED_COLUMN_TYPES = {
  docketNo: 'NVARCHAR(100)',
  division: 'NVARCHAR(50)',
  branchCode: 'NVARCHAR(50)',
  docketDate: 'NVARCHAR(40)',
  ediJobNo: 'NVARCHAR(100)',
  mawbNo: 'NVARCHAR(100)',
  hawbNo: 'NVARCHAR(100)',
};
const columnType = (column) =>
  NUMBER_COLUMNS.has(column) ? 'FLOAT' : INDEXED_COLUMN_TYPES[column] || 'NVARCHAR(MAX)';
const STARTUP_DELAY_MS = 4000;

async function createShipmentsTable() {
  const columns = DOCKET_COLUMNS.map(
    (column) => column + ' ' + columnType(column) + (column === 'docketNo' ? ' UNIQUE' : ''),
  ).join(', ');
  await createTableIfMissing(
    'Shipments',
    `id INT IDENTITY(1,1) PRIMARY KEY, ${columns},
    containersJson NVARCHAR(MAX), dimensionsJson NVARCHAR(MAX), docsJson NVARCHAR(MAX), dataJson NVARCHAR(MAX), cancelReason NVARCHAR(MAX), completedOn NVARCHAR(MAX), createdBy NVARCHAR(MAX), modifiedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  const existing = await columnNames('Shipments');
  for (const column of DOCKET_COLUMNS) {
    if (!existing.has(column)) await addColumnIfMissing('Shipments', column, columnType(column));
  }
  await createIndexIfMissing('idx_shipments_div', 'Shipments', 'division, branchCode, docketDate');
}

async function createTables() {
  await createShipmentsTable();
  await createTableIfMissing(
    'ShipmentEvents',
    `id INT IDENTITY(1,1) PRIMARY KEY, shipmentId INT, kind NVARCHAR(100), title NVARCHAR(MAX), eventDate NVARCHAR(MAX), eventTime NVARCHAR(MAX), doneDate NVARCHAR(MAX), doneTime NVARCHAR(MAX),
    status NVARCHAR(MAX), remarks NVARCHAR(MAX), dataJson NVARCHAR(MAX), createdBy NVARCHAR(MAX), modifiedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  await createIndexIfMissing('idx_shipev', 'ShipmentEvents', 'shipmentId, kind');
  await createIndexIfMissing('idx_shipments_edijob', 'Shipments', 'ediJobNo');
  await createTableIfMissing(
    'ShipmentsDeleted',
    'id INT IDENTITY(1,1) PRIMARY KEY, shipmentId INT, docketNo NVARCHAR(MAX), dataJson NVARCHAR(MAX), eventsJson NVARCHAR(MAX), reason NVARCHAR(MAX), deletedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)',
  );
  // the deleted copy also keeps the provisional sheet and the uploaded files' rows
  for (const column of ['provisionalJson', 'filesJson']) {
    await addColumnIfMissing('ShipmentsDeleted', column, 'NVARCHAR(MAX)');
  }
  await createIndexIfMissing('idx_shipments_mawb', 'Shipments', 'mawbNo, hawbNo');
  await createTableIfMissing(
    'ShipmentFiles',
    `id INT IDENTITY(1,1) PRIMARY KEY, shipmentId INT, docType NVARCHAR(MAX), fileName NVARCHAR(MAX), originalName NVARCHAR(MAX), mimeType NVARCHAR(MAX), filePath NVARCHAR(MAX), size INT,
    remarks NVARCHAR(MAX), uploadedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  await createIndexIfMissing('idx_shipfiles', 'ShipmentFiles', 'shipmentId');
  await createTableIfMissing(
    'ShipmentSeries',
    'id INT IDENTITY(1,1) PRIMARY KEY, branchCode NVARCHAR(50), division NVARCHAR(50), fy NVARCHAR(20), nextNo INT, createdAt NVARCHAR(40), updatedAt NVARCHAR(40), UNIQUE (branchCode, division, fy)',
  );
}

let tablesReady = null;

/** Shipments, ShipmentEvents, ShipmentsDeleted, ShipmentFiles, ShipmentSeries - made once; tried again after a failure. */
export function ensureShipmentTables() {
  tablesReady =
    tablesReady ||
    createTables().catch((error) => {
      tablesReady = null;
      throw error;
    });
  return tablesReady;
}

/** Startup: the tables are made a few seconds after the backend starts, not only when the screen is first used. */
export function initShipmentTables() {
  setTimeout(async () => {
    try {
      await ensureShipmentTables();
      console.log('[shipments] tables ready: Shipments, ShipmentEvents, ShipmentSeries');
    } catch (error) {
      console.error('[shipments] tables not made:', error.message);
    }
  }, STARTUP_DELAY_MS);
}
