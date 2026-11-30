// Number series as iCAFFE gives them. Settings > Number Series (iCAFFE).
//
// One row per document + branch + division + financial year: the format and the NEXT number. The number is taken
// inside the caller's transaction and the row moves on by one, so two users never get the same number; a number that
// is already in the books is skipped.
//   format tokens: {N} the number (padded to "pad" digits), {YY} the year the FY starts (26), {FY} 2627, {DIV} AE/AI/SE/SI
//   iCAFFE formats (read from iCAFFE, Export Air, New Delhi):
//     Bank voucher   BA/NDL/AE/{N}        Cash voucher  CA/NDL/AE/{N}        Journal  JN/NDL/AE/{N}
//     Service inv.   DL/{YY}/EX/{N} (7)   Other inv.    DL/{YY}/ET/{N} (7)   Docket   NDL/AE/{N}/{YY}
//   Every series starts again at 1 on 1st April (iCAFFE does the same); the new year's row is made from last year's.
// A document whose series is not set is refused, with the place to set it - numbers are never made up.
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../config/database.js';
import { addColumnIfMissing, createTableIfMissing } from '../db/sqlServer.js';

const selectRows = (sql, replacements = [], transaction) =>
  sequelize.query(sql, { replacements, type: QueryTypes.SELECT, transaction });
const execute = (sql, replacements = [], transaction) => sequelize.query(sql, { replacements, transaction });

async function selectRowsOrEmpty(sql, replacements, transaction) {
  try {
    return await selectRows(sql, replacements, transaction);
  } catch {
    return [];
  }
}

// what each document is (label shown on the settings screen, and which table its numbers live in)
const DOCS = {
  VCH_BANK: { label: 'Bank voucher (receipt / payment / bank transfer)', table: 'Vouchers', col: 'voucherNumber' },
  VCH_CASH: { label: 'Cash voucher (receipt / payment / cash transfer)', table: 'Vouchers', col: 'voucherNumber' },
  VCH_JOURNAL: {
    label: 'Journal (journal, trade / non-trade invoice, debit / credit note)',
    table: 'Vouchers',
    col: 'voucherNumber',
  },
  INV_service: { label: 'GST Invoice - Service', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_reimbursable: { label: 'GST Invoice - Reimbursable', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_other: { label: 'GST Invoice - Other', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_debitnote: { label: 'GST Invoice - Debit Note', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_courier: { label: 'GST Invoice - Courier', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_creditnote: { label: 'GST Invoice - Credit Note', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_consultancy: { label: 'GST Invoice - Consultancy', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_can: { label: 'GST Invoice - CAN', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_overseas: { label: 'GST Invoice - OverSeas Agent', table: 'AccSalesInvoices', col: 'invoiceNo' },
  INV_freight: { label: 'GST Invoice - Freight (AE/T...)', table: 'AccSalesInvoices', col: 'invoiceNo' },
  DOCKET: { label: 'Docket (Shipment Registration)', table: 'Shipments', col: 'docketNo' },
  BE_AMEND: {
    label: 'BE Amendment (Import) - amended job no, goes on from iCAFFE',
    table: 'BeAmendments',
    col: 'amendNo',
  },
};
const DIVS = ['AE', 'AI', 'SE', 'SI'];

// a number already in the books is skipped, up to this many in a row
const MAX_USED_NUMBERS_SKIPPED = 2000;
const APRIL = 4;
const VOUCHER_BASES_WITH_BOOK = ['Receipt', 'Payment', 'Contra'];

// the four key columns are sized (not MAX) because they are in the UNIQUE key
const NUMBER_SERIES_COLUMNS = `id INT IDENTITY(1,1) PRIMARY KEY, docType NVARCHAR(100) NOT NULL, branchCode NVARCHAR(100) NOT NULL, division NVARCHAR(50) NOT NULL DEFAULT '',
    fyCode NVARCHAR(20) NOT NULL, format NVARCHAR(MAX) NOT NULL, pad INT DEFAULT 0, nextNo INT NOT NULL DEFAULT 1, lastNo NVARCHAR(MAX), lastDate NVARCHAR(MAX), source NVARCHAR(MAX), isActive TINYINT DEFAULT 1,
    modifiedBy NVARCHAR(MAX), createdAt NVARCHAR(40), updatedAt NVARCHAR(40), UNIQUE (docType, branchCode, division, fyCode)`;

async function createTablesAndColumns() {
  await createTableIfMissing('NumberSeries', NUMBER_SERIES_COLUMNS);
  await addColumnIfMissing('Vouchers', 'division', 'NVARCHAR(MAX)');
  // (only when the CompanyBranches table is there)
  await addColumnIfMissing('CompanyBranches', 'icaffeCode', 'NVARCHAR(MAX)');
  await addColumnIfMissing('CompanyBranches', 'stateCode', 'NVARCHAR(MAX)');
}

let ready = null;
const ensure = () => {
  ready =
    ready ||
    (async () => {
      try {
        await createTablesAndColumns();
      } catch (error) {
        ready = null;
        throw error;
      }
    })();
  return ready;
};

const fyStart = (date) => {
  const isoDate = String(date || new Date().toISOString()).slice(0, 10);
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  return month < APRIL ? year - 1 : year;
};

const fyCodeOf = (date) => {
  const startYear = fyStart(date);
  return String(startYear).slice(2) + String(startYear + 1).slice(2);
};

// {DIV} = the document's division (a branch-wide series - division '' - serves every division, as iCAFFE's BA / CA / JN do)
const render = (row, n, date, div) =>
  String(row.format)
    .replace(/\{YY\}/g, String(fyStart(date)).slice(2))
    .replace(/\{FY\}/g, fyCodeOf(date))
    .replace(/\{DIV\}/g, row.division || div || '')
    .replace(/\{N\}/g, String(n).padStart(Number(row.pad) || 0, '0'));

const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

const divOf = (value) => {
  const text = String(value || '').toUpperCase();
  if (DIVS.includes(text)) return text;
  const match = /(?:^|\/|-)(AE|AI|SE|SI)(?:\/|-|$)/.exec(text);
  return match ? match[1] : '';
};

const upper = (value) => String(value || '').toUpperCase();

// the row of this financial year for one exact division; a new year starts from 1 with last year's format
async function rowForDivision(docType, branchCode, division, date, transaction) {
  await ensure();
  const fyCode = fyCodeOf(date);
  const branch = upper(branchCode);
  const divisionCode = upper(division);
  const [current] = await selectRows(
    'SELECT * FROM NumberSeries WHERE docType = ? AND branchCode = ? AND division = ? AND fyCode = ? AND coalesce(isActive, 1) = 1',
    [docType, branch, divisionCode, fyCode],
    transaction,
  );
  if (current) return current;
  const [previous] = await selectRows(
    'SELECT TOP 1 * FROM NumberSeries WHERE docType = ? AND branchCode = ? AND division = ? AND coalesce(isActive, 1) = 1 ORDER BY fyCode DESC',
    [docType, branch, divisionCode],
    transaction,
  );
  if (!previous) return null;
  const now = new Date().toISOString();
  // (made only when it is not there yet; UPDLOCK + HOLDLOCK so two users at once cannot both make it)
  await execute(
    `INSERT INTO NumberSeries (docType, branchCode, division, fyCode, format, pad, nextNo, source, isActive, createdAt, updatedAt)
      SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM NumberSeries WITH (UPDLOCK, HOLDLOCK)
        WHERE docType = ? AND branchCode = ? AND division = ? AND fyCode = ?)`,
    [
      docType,
      branch,
      divisionCode,
      fyCode,
      previous.format,
      previous.pad,
      1,
      'new year from ' + previous.fyCode,
      1,
      now,
      now,
      docType,
      branch,
      divisionCode,
      fyCode,
    ],
    transaction,
  );
  const [created] = await selectRows(
    'SELECT * FROM NumberSeries WHERE docType = ? AND branchCode = ? AND division = ? AND fyCode = ?',
    [docType, branch, divisionCode, fyCode],
    transaction,
  );
  return created;
}

// the division's own series, else the branch-wide series (all divisions)
async function rowFor(docType, branchCode, division, date, transaction) {
  const divisionCode = upper(division);
  const divisionRow = await rowForDivision(docType, branchCode, divisionCode, date, transaction);
  if (divisionRow || !divisionCode) return divisionRow;
  return rowForDivision(docType, branchCode, '', date, transaction);
}

const describeSeries = (docType, branch, division) =>
  DOCS[docType]
    ? `${DOCS[docType].label} - branch ${branch || '?'}${division ? ', division ' + division : ''}`
    : docType;

async function used(docType, documentNo, transaction) {
  const doc = DOCS[docType];
  if (!doc) return false;
  const rows = await selectRowsOrEmpty(
    `SELECT TOP 1 1 AS found FROM ${doc.table} WHERE ${doc.col} = ?`,
    [documentNo],
    transaction,
  );
  return !!rows.length;
}

// the first number from the row's next number that is not in the books yet
async function firstFreeNumber(docType, row, date, division, transaction) {
  let number = Number(row.nextNo) || 1;
  let documentNo = render(row, number, date, division);
  for (
    let skipped = 0;
    skipped < MAX_USED_NUMBERS_SKIPPED && (await used(docType, documentNo, transaction));
    skipped++
  ) {
    documentNo = render(row, ++number, date, division);
  }
  return { number, documentNo };
}

/** The number the next document will get (nothing is taken). */
async function peek(docType, { branchCode, division, date } = {}, t) {
  const row = await rowFor(docType, branchCode, division, date, t);
  if (!row) return null;
  const { documentNo } = await firstFreeNumber(docType, row, date, division, t);
  return documentNo;
}

/** Takes the number: moves the series on by one (call inside the caller's transaction). */
async function take(docType, { branchCode, division, date } = {}, t) {
  const row = await rowFor(docType, branchCode, division, date, t);
  if (!row) {
    throw badRequest(
      'Number series not set for ' +
        describeSeries(docType, upper(branchCode), upper(division)) +
        ' - set it in Settings > Number Series (iCAFFE)',
    );
  }
  // the row is read again with UPDLOCK: it stays locked until the caller's transaction ends, so two users saving at
  // once wait for each other and never get the same number
  const [lockedRow] = await selectRows('SELECT * FROM NumberSeries WITH (UPDLOCK, ROWLOCK) WHERE id = ?', [row.id], t);
  const { number, documentNo } = await firstFreeNumber(docType, lockedRow || row, date, division, t);
  await execute(
    'UPDATE NumberSeries SET nextNo = ?, lastNo = ?, lastDate = ?, updatedAt = ? WHERE id = ?',
    [number + 1, documentNo, String(date || '').slice(0, 10) || null, new Date().toISOString(), row.id],
    t,
  );
  return documentNo;
}

/** Does a series exist for this document (any year)? Lets older callers keep working until the series is set. */
async function has(docType, branchCode, division, t) {
  await ensure();
  const rows = await selectRows(
    "SELECT TOP 1 1 AS found FROM NumberSeries WHERE docType = ? AND branchCode = ? AND (division = ? OR division = '') AND coalesce(isActive, 1) = 1",
    [docType, upper(branchCode), upper(division)],
    t,
  );
  return !!rows.length;
}

/** Which voucher series a voucher goes to (iCAFFE: bank book BA, cash book CA, everything else JN). */
async function voucherDoc(base, ledgerIds, t) {
  if (!VOUCHER_BASES_WITH_BOOK.includes(base)) return 'VCH_JOURNAL';
  const ids = (ledgerIds || []).map(Number).filter(Boolean);
  if (!ids.length) return 'VCH_BANK';
  const groupRows = await selectRowsOrEmpty(
    `WITH up(id, parentId, name) AS (SELECT g.id, g.parentId, g.name FROM AccountGroups g JOIN AccountLedgers l ON l.groupId = g.id WHERE l.id IN (${ids.join(',')})
      UNION ALL SELECT g.id, g.parentId, g.name FROM AccountGroups g JOIN up ON g.id = up.parentId) SELECT DISTINCT lower(name) name FROM up`,
    [],
    t,
  );
  const groupNames = groupRows.map((group) => group.name);
  if (groupNames.some((name) => /bank/.test(name))) return 'VCH_BANK';
  if (groupNames.some((name) => /cash/.test(name))) return 'VCH_CASH';
  return 'VCH_BANK';
}

async function defaultBranch(t) {
  const [branch] = await selectRowsOrEmpty(
    "SELECT TOP 1 branchCode FROM CompanyBranches WHERE coalesce(status, 'Active') = 'Active' ORDER BY isDefault DESC, id",
    [],
    t,
  );
  return branch ? branch.branchCode : '';
}

export { DOCS, DIVS, ensure, peek, take, has, render, fyCodeOf, divOf, voucherDoc, defaultBranch };
