import { ensure as ensureSalesTables, viewer } from '../../../../utils/common/salesHub.js';
import {
  addColumnIfMissing,
  createIndexIfMissing,
  createTableIfMissing,
  tableExists,
} from '../../../../utils/db/sqlServer.js';

// columns the deal screens need, added to the old tables (nothing is removed). MS SQL types (TEXT -> NVARCHAR(MAX), REAL -> FLOAT).
const ADDED_COLUMNS = {
  Leads: {
    customerId: 'INT',
    contactId: 'INT',
    salesPersonId: 'INT',
    branchCode: 'NVARCHAR(MAX)',
    receivedVia: 'NVARCHAR(MAX)',
    quoteBy: 'NVARCHAR(MAX)',
    priority: 'NVARCHAR(MAX)',
    pkgs: 'FLOAT',
    grossWt: 'FLOAT',
    chargeableWt: 'FLOAT',
    cbm: 'FLOAT',
    containers: 'NVARCHAR(MAX)',
    isDg: 'INT',
    isTemp: 'INT',
    hsCode: 'NVARCHAR(MAX)',
    cargoValue: 'FLOAT',
    cargoCurrency: 'NVARCHAR(MAX)',
    frequency: 'NVARCHAR(MAX)',
    pickupAt: 'NVARCHAR(MAX)',
    deliveryAt: 'NVARCHAR(MAX)',
    lostTo: 'NVARCHAR(MAX)',
    closedAt: 'NVARCHAR(MAX)',
    updatedBy: 'NVARCHAR(MAX)',
  },
  Quotations: {
    customerId: 'INT',
    contactId: 'INT',
    salesPersonId: 'INT',
    branchCode: 'NVARCHAR(MAX)',
    serviceType: 'NVARCHAR(MAX)',
    incoterms: 'NVARCHAR(MAX)',
    quoteCurrency: 'NVARCHAR(MAX)',
    pkgs: 'FLOAT',
    grossWt: 'FLOAT',
    chargeableWt: 'FLOAT',
    cbm: 'FLOAT',
    containers: 'NVARCHAR(MAX)',
    cargoValue: 'FLOAT',
    cargoCurrency: 'NVARCHAR(MAX)',
    carrier: 'NVARCHAR(MAX)',
    routing: 'NVARCHAR(MAX)',
    transitTime: 'NVARCHAR(MAX)',
    frequency: 'NVARCHAR(MAX)',
    terms: 'NVARCHAR(MAX)',
    revision: 'INT',
    parentId: 'INT',
    rootNo: 'NVARCHAR(MAX)',
    docketNo: 'NVARCHAR(MAX)',
    wonAt: 'NVARCHAR(MAX)',
    lostTo: 'NVARCHAR(MAX)',
    lostRate: 'NVARCHAR(MAX)',
    marginInr: 'FLOAT',
    marginPct: 'FLOAT',
    updatedBy: 'NVARCHAR(MAX)',
  },
  QuotationCharges: {
    chargeId: 'INT',
    sacCode: 'NVARCHAR(MAX)',
    gstRate: 'FLOAT',
    section: 'NVARCHAR(MAX)',
    minSell: 'FLOAT',
    minBuy: 'FLOAT',
    vendor: 'NVARCHAR(MAX)',
    sellAmount: 'FLOAT',
    buyAmount: 'FLOAT',
    sellInr: 'FLOAT',
    buyInr: 'FLOAT',
  },
};

// (on MS SQL these are normally already made by the Lead / Quotation / QuotationCharge models; this only covers a database
// without them. Dates stay text like SQLite kept them.)
async function createBaseTables() {
  const hadLeads = await tableExists('Leads');
  await createTableIfMissing(
    'Leads',
    `id INT IDENTITY(1,1) PRIMARY KEY, enquiryNo NVARCHAR(450), date NVARCHAR(40), partyLedgerId INT, clientName NVARCHAR(MAX), contactPerson NVARCHAR(MAX),
    designation NVARCHAR(MAX), email NVARCHAR(MAX), phone NVARCHAR(MAX), mode NVARCHAR(MAX), serviceType NVARCHAR(MAX), origin NVARCHAR(MAX), destination NVARCHAR(MAX),
    incoterms NVARCHAR(MAX), readinessDate NVARCHAR(40), commodity NVARCHAR(MAX), containerType NVARCHAR(MAX), weight FLOAT, volume FLOAT, targetRate NVARCHAR(MAX),
    competitor NVARCHAR(MAX), remarks NVARCHAR(MAX), status NVARCHAR(450), lostReason NVARCHAR(MAX), createdBy INT, createdByName NVARCHAR(MAX),
    createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  // SQLite's UNIQUE allowed many NULL enquiry numbers; MS SQL's allows one, so it is a unique index on the non-NULL ones
  // (only for a table made here - the Lead model's table has its own UNIQUE)
  if (!hadLeads) await createIndexIfMissing('uq_leads_enquiryno', 'Leads', 'enquiryNo', { unique: true, where: 'enquiryNo IS NOT NULL' });
  await createTableIfMissing(
    'Quotations',
    `id INT IDENTITY(1,1) PRIMARY KEY, quoteNo NVARCHAR(450) NOT NULL UNIQUE, leadId INT, date NVARCHAR(40) NOT NULL, validUntil NVARCHAR(40), partyLedgerId INT,
    clientName NVARCHAR(MAX) NOT NULL, contactPerson NVARCHAR(MAX), email NVARCHAR(MAX), origin NVARCHAR(MAX), destination NVARCHAR(MAX), mode NVARCHAR(MAX),
    commodity NVARCHAR(MAX), remarks NVARCHAR(MAX), status NVARCHAR(450) NOT NULL DEFAULT 'DRAFT', sentAt NVARCHAR(40), sentTo NVARCHAR(MAX), decidedAt NVARCHAR(40),
    rejectReason NVARCHAR(MAX), jobNo NVARCHAR(MAX), totalBuyInr FLOAT DEFAULT 0, totalSellInr FLOAT DEFAULT 0, createdBy INT, createdByName NVARCHAR(MAX),
    createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
  await createTableIfMissing(
    'QuotationCharges',
    `id INT IDENTITY(1,1) PRIMARY KEY, quotationId INT NOT NULL, head NVARCHAR(MAX) NOT NULL, buyRate FLOAT DEFAULT 0, sellRate FLOAT DEFAULT 0,
    currency NVARCHAR(MAX) DEFAULT 'INR', roe FLOAT DEFAULT 1, qty FLOAT DEFAULT 1, basis NVARCHAR(MAX), remarks NVARCHAR(MAX), sortOrder INT DEFAULT 0,
    createdAt NVARCHAR(40), updatedAt NVARCHAR(40)`,
  );
}

async function addMissingColumns() {
  for (const [table, columns] of Object.entries(ADDED_COLUMNS)) {
    for (const [column, type] of Object.entries(columns)) await addColumnIfMissing(table, column, type);
  }
}

async function createIndexes() {
  await createIndexIfMissing('idx_leads_cust', 'Leads', 'customerId, status');
  await createIndexIfMissing('idx_quotes_lead', 'Quotations', 'leadId, status');
  await createIndexIfMissing('idx_qcharges_quote', 'QuotationCharges', 'quotationId');
}

let dealTablesReady = null;

/**
 * Enquiries and quotations use the old tables Leads, Quotations and QuotationCharges (the Provisional Sheet reads a
 * docket's quotation from them) with the columns the deal screens need. Made / widened once, on first use.
 */
export function ensureDealTables() {
  dealTablesReady =
    dealTablesReady ||
    (async () => {
      try {
        await ensureSalesTables();
        await createBaseTables();
        await addMissingColumns();
        await createIndexes();
      } catch (error) {
        dealTablesReady = null;
        throw error;
      }
    })();
  return dealTablesReady;
}

/** The deal tables first, then who is looking (the order every deal route used). */
export async function loadDealViewer(req) {
  await ensureDealTables();
  return viewer(req);
}
