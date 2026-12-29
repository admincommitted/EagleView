import fs from 'node:fs';
import path from 'node:path';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { TARIFF_LOOKUP_DIR } from '../../../config/env.js';
import { agencycth, cess, cvd, notifcountry, tariffvalue } from '../../../utils/customs/dutyListTables.js';
import { addColumnIfMissing, createIndexIfMissing, tableExists } from '../../../utils/db/sqlServer.js';

/*
 * Customs duty lists, mounted at /api/tariff/dutylists:
 *   add          anti-dumping duty rows      table AddDutyRates (loaded from iCAFFE; the import item screen reads it)
 *   cvd          countervailing duty rows    table CvdDutyRates
 *   cess         export cess rows            table ExportCessRates
 *   tariffvalue  tariff values (36/2001)     table TariffValueRates
 *   agencycth    agencies that clear a CTH   table AgencyCthRows     (iCAFFE's Agencywise CTH master)
 *   notifcountry countries of a notification table NotifCountryRows  (iCAFFE's Notification Country master)
 * Rows of all four are added, changed and switched off from the screen; a row is never deleted. The last three
 * tables are made on first use (only when missing), so the screen works before any loader ran. The anti-dumping
 * table comes with its load from iCAFFE: it is not made here, and it has no "source" column. CBIC rescinds or ends
 * an anti-dumping notification as a whole, so that list can also be switched a whole notification at a time.
 */
const TEXT = 's';
const NUMBER = 'n';
const column = (name, type, options = {}) => ({ name, type, ...options });

// The flag of an anti-dumping row, as iCAFFE's Antidumping Master lists it: S is a specific amount for a unit, A a
// rate on the value (ad valorem); H / L take the higher / lower of the two and "-" their difference.
const ADD_FLAGS = ['S', 'A', 'H', 'L', '-'];
const BOTH_SIDES_FLAGS = ['H', 'L', '-'];
// boxes of iCAFFE's master that the first load did not bring: they are added to the table when it is there
const ADD_EXTRA_COLUMNS = [
  ['factor', 'FLOAT NULL'],
  ['issueDate', 'NVARCHAR(10) NULL'],
];

/**
 * A row typed by hand has to carry what the import item screen takes from it: the notification date (the look-up
 * lists the newest notification first and greys the ones over five years old), the amount with its unit and
 * currency when the flag is S, the rate when it is A. Rows that came from iCAFFE are not held to this - some of
 * them have no date or no flag at all - so it is asked of new rows only.
 */
function newAntiDumpingRowProblem(values) {
  if (!values.notifDate) return 'notifDate is required: the item screen lists the newest notification first';
  if (!values.flag) return 'flag is required: S for an amount per unit, A for a rate %';
  if (values.flag === 'A') return values.rate === null ? 'rate is required for flag A' : null;
  if (BOTH_SIDES_FLAGS.includes(values.flag) && values.rate === null)
    return `rate is required for flag ${values.flag}: it takes the rate % and the amount per unit together`;
  if (values.amount === null) return `amount is required for flag ${values.flag} (0 when the duty is nil)`;
  if (!values.uqc) return `uqc is required for flag ${values.flag}`;
  if (!values.currency) return `currency is required for flag ${values.flag}`;
  return null;
}

function lookupFileOf(fileName) {
  try {
    return JSON.parse(fs.readFileSync(path.join(TARIFF_LOOKUP_DIR, fileName), 'utf8'));
  } catch {
    return {};
  }
}

// The rows the two look-up tables start with: what the Import item screen read from the files until now.
const agencyRowsOfFile = () =>
  Object.entries(lookupFileOf('agency_cth.json')).flatMap(([cth, agencies]) =>
    (Array.isArray(agencies) ? agencies : []).map((agency) => ({ agency: String(agency).toUpperCase(), cth })),
  );
const countryRowsOfFile = () =>
  Object.entries(lookupFileOf('notif_country.json')).flatMap(([notifNo, notification]) =>
    ((notification && notification.countries) || []).map((countryCode) => ({
      notifNo,
      countryCode: String(countryCode).toUpperCase(),
      subtype: String((notification && notification.subtype) || '').toUpperCase() || null,
    })),
  );

const KINDS = {
  add: {
    table: 'AddDutyRates',
    noSourceColumn: true,
    byNotification: true,
    order: 'notifDate DESC, notifNo DESC, TRY_CAST(serialNo AS INT), TRY_CAST(cthSlNo AS INT)',
    cols: [
      column('notifNo', TEXT, { req: true, max: 20 }),
      column('notifDate', TEXT, { date: true }),
      column('issueDate', TEXT, { date: true }),
      column('endDate', TEXT, { date: true }),
      column('serialNo', TEXT, { max: 10 }),
      column('cthSlNo', TEXT, { max: 10 }),
      column('cth', TEXT, { req: true, max: 8 }),
      column('specSeries', TEXT, { max: 10 }),
      column('originCountry', TEXT, { max: 2 }),
      column('exportCountry', TEXT, { max: 2 }),
      column('flag', TEXT, { oneOf: ADD_FLAGS }),
      column('rate', NUMBER),
      column('amount', NUMBER),
      column('uqc', TEXT, { max: 6 }),
      column('currency', TEXT, { max: 3 }),
      column('factor', NUMBER),
      column('memorandum', TEXT, { max: 500 }),
    ],
    search: ['notifNo', 'cth', 'originCountry', 'exportCountry', 'memorandum'],
    checkNew: newAntiDumpingRowProblem,
  },
  cvd: {
    table: 'CvdDutyRates',
    order: 'notifNo DESC, TRY_CAST(serialNo AS INT), TRY_CAST(itemSlNo AS INT), TRY_CAST(suppSlNo AS INT)',
    cols: [
      column('notifNo', TEXT, { req: true, max: 20 }),
      column('serialNo', TEXT, { max: 10 }),
      column('itemSlNo', TEXT, { max: 10 }),
      column('suppSlNo', TEXT, { max: 10 }),
      column('cth', TEXT, { req: true, max: 8 }),
      column('originCountry', TEXT, { max: 2 }),
      column('exportCountry', TEXT, { max: 2 }),
      column('rate', NUMBER),
      column('calcMethod', TEXT, { max: 40 }),
      column('description', TEXT, { max: 500 }),
      column('exporter', TEXT, { max: 300 }),
      column('producer', TEXT, { max: 300 }),
    ],
    search: ['notifNo', 'cth', 'originCountry', 'exportCountry', 'description', 'producer', 'exporter'],
    ddl: cvd.ddl,
    idx: cvd.idx,
  },
  cess: {
    table: 'ExportCessRates',
    order: 'ritc, TRY_CAST(serialNo AS INT)',
    cols: [
      column('ritc', TEXT, { max: 8 }),
      column('serialNo', TEXT, { max: 10 }),
      column('tariffValue', NUMBER),
      column('tariffUnit', TEXT, { max: 10 }),
      column('ratePercent', NUMBER),
      column('rateRs', NUMBER),
      column('unit', TEXT, { max: 10 }),
      column('description', TEXT, { max: 300 }),
    ],
    search: ['ritc', 'description'],
    ddl: cess.ddl,
    idx: cess.idx,
  },
  tariffvalue: {
    table: 'TariffValueRates',
    order: 'cth, TRY_CAST(serialNo AS INT)',
    cols: [
      column('notifNo', TEXT, { req: true, max: 20 }),
      column('serialNo', TEXT, { max: 10 }),
      column('cth', TEXT, { req: true, max: 8 }),
      column('description', TEXT, { req: true, max: 300 }),
      column('tariffValue', NUMBER, { req: true }),
      column('currency', TEXT, { max: 3 }),
      column('uqc', TEXT, { max: 6 }),
      column('effectiveDate', TEXT, { max: 10, date: true }),
    ],
    search: ['notifNo', 'cth', 'description'],
    ddl: tariffvalue.ddl,
    idx: tariffvalue.idx,
  },
  agencycth: {
    table: 'AgencyCthRows',
    order: 'cth, agency',
    cols: [column('agency', TEXT, { req: true, max: 10 }), column('cth', TEXT, { req: true, max: 8 })],
    search: ['cth', 'agency'],
    unique: ['agency', 'cth'],
    ddl: agencycth.ddl,
    idx: agencycth.idx,
    firstRows: agencyRowsOfFile,
  },
  notifcountry: {
    table: 'NotifCountryRows',
    order: 'notifNo, countryCode',
    cols: [
      column('notifNo', TEXT, { req: true, max: 20 }),
      column('countryCode', TEXT, { req: true, max: 2 }),
      column('countryName', TEXT, { max: 60 }),
      column('subtype', TEXT, { max: 20 }),
    ],
    search: ['notifNo', 'countryCode', 'countryName'],
    unique: ['notifNo', 'countryCode'],
    ddl: notifcountry.ddl,
    idx: notifcountry.idx,
    firstRows: countryRowsOfFile,
  },
};

const UPPER_CASE_COLUMNS = [
  'agency',
  'countryCode',
  'countryName',
  'subtype',
  'cth',
  'ritc',
  'originCountry',
  'exportCountry',
  'currency',
  'uqc',
  'tariffUnit',
  'unit',
  'flag',
];
const CODE_COLUMNS = ['cth', 'ritc'];
const CODE_PATTERN = /^\d{2,8}$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
const NOT_LOADED_MESSAGE = 'This list has not been loaded into the database yet';

const failed = (ErrorClass, message) => new ErrorClass(message, { body: { error: message } });

let tablesReady = null;

/**
 * An index only makes the search quicker. A table that was copied from SQLite has its text columns without a length
 * and MS SQL cannot index those: the list must open all the same, so the refusal is logged and nothing more.
 */
async function createIndexOrCarryOn(table, column) {
  try {
    await createIndexIfMissing(`${table.toLowerCase()}_${column.toLowerCase()}`, table, column);
  } catch (error) {
    console.warn(`[duty lists] no index on ${table}.${column}:`, error.original?.message || error.message);
  }
}

// MS SQL takes 2,100 values in one statement: 300 rows of up to 7 columns stay under it
const FIRST_ROWS_PER_INSERT = 300;

/**
 * A look-up table that is still empty gets the rows of its file, marked ICAFFE - once: a table with any row (even
 * one switched off) is left alone, so lines taken off on the screen do not come back.
 */
async function fillFromFileWhenEmpty(kind) {
  const [{ n }] = await sequelize.query(`SELECT count(*) n FROM ${kind.table}`, { type: QueryTypes.SELECT });
  if (n > 0) return;
  const stamp = nowSql();
  const rows = kind
    .firstRows()
    .map((row) => ({ ...row, source: 'ICAFFE', isActive: 1, createdAt: stamp, updatedAt: stamp }));
  if (!rows.length) return;
  const names = Object.keys(rows[0]);
  for (let start = 0; start < rows.length; start += FIRST_ROWS_PER_INSERT) {
    const batch = rows.slice(start, start + FIRST_ROWS_PER_INSERT);
    await sequelize.query(
      `INSERT INTO ${kind.table} (${names.join(', ')}) VALUES ${batch.map(() => `(${names.map(() => '?').join(', ')})`).join(', ')}`,
      { replacements: batch.flatMap((row) => names.map((name) => row[name])) },
    );
  }
  console.log(`[duty lists] ${kind.table}: ${rows.length} rows taken from the look-up file`);
}

async function createTables() {
  for (const kind of Object.values(KINDS)) {
    if (!kind.ddl) continue;
    await sequelize.query(kind.ddl);
    for (const indexColumn of kind.idx || []) await createIndexOrCarryOn(kind.table, indexColumn);
    if (kind.firstRows) await fillFromFileWhenEmpty(kind);
  }
  // nothing happens while the anti-dumping table is not loaded, or once it has the columns
  for (const [name, typeSql] of ADD_EXTRA_COLUMNS) await addColumnIfMissing(KINDS.add.table, name, typeSql);
}

/** The editable tables are created once, on first use; a failed attempt is tried again next time. */
function ensureTables() {
  if (!tablesReady) {
    tablesReady = (async () => {
      try {
        await createTables();
      } catch (error) {
        tablesReady = null;
        throw error;
      }
    })();
  }
  return tablesReady;
}

const hasTable = (table) => tableExists(table);

// the text stamp Sequelize writes (the tables keep dates as text)
const nowSql = () => new Date().toISOString().replace('T', ' ').replace('Z', ' +00:00');

/** The list of a kind; 404 { error: 'Unknown list' } when there is none. */
function kindOf(kindName) {
  const kind = KINDS[String(kindName || '').toLowerCase()];
  if (!kind) throw failed(NotFoundError, 'Unknown list');
  return kind;
}

/**
 * Before a row is written its table has to be there: three are made here, the anti-dumping one only by its load
 * from iCAFFE.
 */
async function readyTableOf(kind) {
  await ensureTables();
  if (!kind.ddl && !(await hasTable(kind.table))) throw failed(BadRequestError, NOT_LOADED_MESSAGE);
}

function cleanNumber(columnSpec, raw, values) {
  if (raw === '' || raw === null || raw === undefined) {
    if (columnSpec.req) return `${columnSpec.name} is required`;
    values[columnSpec.name] = null;
    return null;
  }
  const number = Number(String(raw).replace(/,/g, ''));
  if (!Number.isFinite(number) || number < 0) return `${columnSpec.name} must be a number, 0 or more`;
  values[columnSpec.name] = number;
  return null;
}

function cleanText(columnSpec, raw, values) {
  let text = String(raw === null || raw === undefined ? '' : raw).trim();
  if (UPPER_CASE_COLUMNS.includes(columnSpec.name)) text = text.toUpperCase();
  if (!text && columnSpec.req) return `${columnSpec.name} is required`;
  if (columnSpec.max && text.length > columnSpec.max)
    return `${columnSpec.name} is too long (${columnSpec.max} characters at most)`;
  if (CODE_COLUMNS.includes(columnSpec.name) && text && !CODE_PATTERN.test(text))
    return `${columnSpec.name.toUpperCase()} must be 2 to 8 digits`;
  if (columnSpec.date && text && !ISO_DAY.test(text)) return `${columnSpec.name} must be a date, YYYY-MM-DD`;
  if (columnSpec.oneOf && text && !columnSpec.oneOf.includes(text))
    return `${columnSpec.name} must be ${columnSpec.oneOf.join(' or ')}`;
  values[columnSpec.name] = text || null;
  return null;
}

/** One row from the form: trimmed, codes upper-cased, numbers as numbers; 400 with the first problem. */
function cleanRow(kind, body) {
  const values = {};
  for (const columnSpec of kind.cols) {
    const raw = body[columnSpec.name];
    const problem =
      columnSpec.type === NUMBER ? cleanNumber(columnSpec, raw, values) : cleanText(columnSpec, raw, values);
    if (problem) throw failed(BadRequestError, problem);
  }
  return values;
}

const columnNamesOf = (kind) => kind.cols.map((columnSpec) => columnSpec.name);

function rowId(idText) {
  const id = parseInt(idText, 10);
  if (!id) throw failed(BadRequestError, 'Bad id');
  return id;
}

/** GET /: total and active rows of each list. */
export async function listCounts() {
  await ensureTables();
  const counts = {};
  for (const [key, kind] of Object.entries(KINDS)) {
    if (!(await hasTable(kind.table))) {
      counts[key] = { total: 0, active: 0 };
      continue;
    }
    const [row] = await sequelize.query(
      `SELECT count(*) total, coalesce(sum(CASE WHEN isActive = 1 THEN 1 ELSE 0 END), 0) active FROM ${kind.table}`,
      { type: QueryTypes.SELECT },
    );
    counts[key] = { total: row.total, active: row.active };
  }
  return counts;
}

function searchConditions(kind, { inactive, q }) {
  const conditions = [];
  const replacements = [];
  if (String(inactive || '') !== '1') conditions.push('isActive = 1');
  const text = String(q || '').trim();
  if (text) {
    conditions.push(`(${kind.search.map((searchColumn) => `${searchColumn} LIKE ?`).join(' OR ')})`);
    // codes match from their start, other columns anywhere
    for (const searchColumn of kind.search)
      replacements.push(`${CODE_COLUMNS.includes(searchColumn) ? '' : '%'}${text}%`);
  }
  return { where: conditions.length ? ` WHERE ${conditions.join(' AND ')}` : '', replacements };
}

/** GET /:kind?q=&page=&limit=&inactive=1 -> { rows, total, page, limit } */
export async function listRows(kindName, query) {
  const kind = kindOf(kindName);
  await ensureTables();
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  if (!(await hasTable(kind.table))) return { rows: [], total: 0, page: 1, limit };
  const { where, replacements } = searchConditions(kind, query);
  const [{ n: total }] = await sequelize.query(`SELECT count(*) n FROM ${kind.table}${where}`, {
    replacements,
    type: QueryTypes.SELECT,
  });
  const rows = await sequelize.query(
    `SELECT id, ${columnNamesOf(kind).join(', ')}, isActive FROM ${kind.table}${where} ORDER BY ${kind.order} OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`,
    { replacements: [...replacements, (page - 1) * limit, limit], type: QueryTypes.SELECT },
  );
  return { rows, total, page, limit };
}

/** POST /:kind - a row typed by hand: active, and marked MANUAL where the table has a source column. */
export async function addRow(kindName, body) {
  const kind = kindOf(kindName);
  await readyTableOf(kind);
  const values = cleanRow(kind, body);
  const problem = kind.checkNew ? kind.checkNew(values) : null;
  if (problem) throw failed(BadRequestError, problem);
  if (kind.unique) {
    // a look-up line is there once; one that was switched off is switched on again instead of typed twice
    const [same] = await sequelize.query(
      `SELECT TOP 1 id, isActive FROM ${kind.table} WHERE ${kind.unique.map((name) => `${name} = ?`).join(' AND ')}`,
      { replacements: kind.unique.map((name) => values[name]), type: QueryTypes.SELECT },
    );
    if (same)
      throw failed(
        BadRequestError,
        `${kind.unique.map((name) => values[name]).join(' / ')} is already in the list${same.isActive ? '' : ' (switched off - switch it on)'}`,
      );
  }
  const stamp = nowSql();
  // what a new row gets besides the boxes of the form; the anti-dumping table has no column to mark it MANUAL
  const row = {
    ...values,
    ...(kind.noSourceColumn ? {} : { source: 'MANUAL' }),
    isActive: 1,
    createdAt: stamp,
    updatedAt: stamp,
  };
  const names = Object.keys(row);
  // the new id comes back from OUTPUT (SQLite gave it as the insert's result)
  const [{ id }] = await sequelize.query(
    `INSERT INTO ${kind.table} (${names.join(', ')}) OUTPUT INSERTED.id VALUES (${names.map(() => '?').join(', ')})`,
    { replacements: Object.values(row), type: QueryTypes.SELECT },
  );
  return { id, ...values, isActive: 1 };
}

const rowNotFound = () => failed(NotFoundError, 'Row not found');

const activeFlagOf = (flag) => (flag === true || flag === 1 || flag === '1' ? 1 : 0);

/** PUT /:kind/:id/active { isActive } */
export async function setRowActive(kindName, idText, isActiveFlag) {
  const kind = kindOf(kindName);
  await readyTableOf(kind);
  const id = rowId(idText);
  const isActive = activeFlagOf(isActiveFlag);
  // MS SQL gives the number of rows changed as the second value (SQLite gave { changes })
  const [, changedRows] = await sequelize.query(`UPDATE ${kind.table} SET isActive = ?, updatedAt = ? WHERE id = ?`, {
    replacements: [isActive, nowSql(), id],
  });
  if (changedRows === 0) throw rowNotFound();
  return { id, isActive };
}

/**
 * PUT /:kind/notification/active { notifNo, isActive } - every row of one notification off (or on again) in one
 * step, on a list that is kept by notification. Answers how many rows it changed: 0 when none was left to change.
 */
export async function setNotificationActive(kindName, notifNoText, isActiveFlag) {
  const kind = kindOf(kindName);
  if (!kind.byNotification) throw failed(BadRequestError, 'This list is switched row by row');
  await readyTableOf(kind);
  const notifNo = String(notifNoText === null || notifNoText === undefined ? '' : notifNoText).trim();
  if (!notifNo) throw failed(BadRequestError, 'notifNo is required');
  const isActive = activeFlagOf(isActiveFlag);
  const [, changedRows] = await sequelize.query(
    `UPDATE ${kind.table} SET isActive = ?, updatedAt = ? WHERE notifNo = ? AND isActive <> ?`,
    { replacements: [isActive, nowSql(), notifNo, isActive] },
  );
  return { notifNo, isActive, rows: changedRows };
}

/** PUT /:kind/:id - changes a row. */
export async function updateRow(kindName, idText, body) {
  const kind = kindOf(kindName);
  await readyTableOf(kind);
  const id = rowId(idText);
  const values = cleanRow(kind, body);
  const names = columnNamesOf(kind);
  const [, changedRows] = await sequelize.query(
    `UPDATE ${kind.table} SET ${names.map((name) => `${name} = ?`).join(', ')}, updatedAt = ? WHERE id = ?`,
    { replacements: [...names.map((name) => values[name]), nowSql(), id] },
  );
  if (changedRows === 0) throw rowNotFound();
  return { id, ...values };
}
