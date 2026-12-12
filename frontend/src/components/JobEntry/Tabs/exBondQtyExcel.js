// Ex-Bond quantity file: the short Excel of an ex-bond (BE type X) job - one row per item of the job with what the
// warehouse BE says about it, and one box to fill: "Exbond Qty".
//
//   Inv No | Item No | CTH | Item Description | Curr | Price | Value | Actual Qty | Available Qty | Exbond Qty | Balance Qty | Unit
//
// The download fills every column except Exbond Qty from the job. Read File takes back only three of them - Inv No,
// Item No and Exbond Qty - so a description or price changed in the file never reaches the job. Balance Qty is an
// Excel formula (Available - Exbond) and is not read either.
//
// Used by the Item tab: "Ex-Bond Qty Excel" (download) and "Read File" (which recognises the file by its
// "Exbond Qty" column).
import * as XLSX from 'xlsx';

const SHEET_NAME = 'ExBond_Qty';
const QUANTITY_TOLERANCE = 1e-6;
// the header row may sit under a title line or two that staff add on top
const HEADER_SEARCH_ROWS = 5;

const COLUMNS = [
  { key: 'invSrNo', header: 'Inv No', width: 8, aliases: ['Inv Sr No', 'Invoice Sr No', 'Invoice No'] },
  { key: 'itemSrNo', header: 'Item No', width: 8, aliases: ['Item Sr No', 'Item Sr. No'] },
  { key: 'cth', header: 'CTH', width: 11, aliases: [] },
  { key: 'desc', header: 'Item Description', width: 60, aliases: [] },
  { key: 'currency', header: 'Curr', width: 7, aliases: [] },
  { key: 'price', header: 'Price', width: 12, aliases: [] },
  { key: 'value', header: 'Value', width: 14, aliases: [] },
  { key: 'actualQty', header: 'Actual Qty', width: 12, aliases: [] },
  { key: 'availableQty', header: 'Available Qty', width: 14, aliases: ['WH Bal', 'WH Balance'] },
  { key: 'exBondQty', header: 'Exbond Qty', width: 12, aliases: ['Ex-Bond Qty', 'Exbond Quantity', 'Ex-Bond Quantity'] },
  { key: 'balanceQty', header: 'Balance Qty', width: 12, aliases: [] },
  { key: 'unit', header: 'Unit', width: 7, aliases: [] },
];
const columnIndex = (key) => COLUMNS.findIndex((column) => column.key === key);
const columnLetter = (key) => XLSX.utils.encode_col(columnIndex(key));

const normalizeHeader = (header) => String(header ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const numberOrNull = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const number = parseFloat(String(value).replace(/,/g, ''));
  return Number.isFinite(number) ? number : null;
};
// "1", "1.0" and "01" are the same serial number
const serialOf = (value) => {
  const text = String(value ?? '').trim();
  return /^\d+(\.0+)?$/.test(text) ? String(parseInt(text, 10)) : text;
};
const invoiceSrOf = (item) => serialOf(item.invSrNo || '1');
const itemSrOf = (item) => serialOf(item.itemSrNo || item.itemNo);
const quantityOf = (item) => numberOrNull(item.qty ?? item.quantity);
const priceOf = (item) => numberOrNull(item.price ?? item.unitPrice);
const bySerial = (first, second) => (parseInt(invoiceSrOf(first), 10) || 0) - (parseInt(invoiceSrOf(second), 10) || 0)
  || (parseInt(itemSrOf(first), 10) || 0) - (parseInt(itemSrOf(second), 10) || 0);
const round = (number, places) => +number.toFixed(places);

// ---------------------------------------------------------------------------------------------------------------
// download

// One file row of an item. Actual Qty is what the warehouse BE declared and Available Qty what is still in the
// warehouse; both are empty when the ex-bond is not linked to a warehouse BE in EagleView.
function fileRowOf(item, invoices) {
  const invoice = invoices[parseInt(invoiceSrOf(item), 10) - 1] || {};
  const price = priceOf(item);
  const actualQty = numberOrNull(item._whOriginalQty);
  // the value of the whole warehouse quantity, as the warehouse BE has it; without that quantity, the item's own value
  const value = actualQty !== null && price !== null ? round(actualQty * price, 2) : numberOrNull(item.value ?? item.assessableValue);
  return {
    invSrNo: parseInt(invoiceSrOf(item), 10) || invoiceSrOf(item),
    itemSrNo: parseInt(itemSrOf(item), 10) || itemSrOf(item),
    cth: String(item.cth || item.ritc || item.hsCode || ''),
    desc: String(item.desc || item.productDescription || ''),
    currency: String(invoice.currency || invoice.invoiceCurrency || '').toUpperCase(),
    price: price ?? '',
    value: value ?? '',
    actualQty: actualQty ?? '',
    availableQty: numberOrNull(item._whBalanceQty) ?? '',
    exBondQty: '',
    balanceQty: '',
    unit: String(item.unit || item.uqc || '').toUpperCase(),
  };
}

export function exBondQtySheet(items = [], invoices = []) {
  const fileRows = [...items].sort(bySerial).map((item) => fileRowOf(item, invoices));
  const sheet = XLSX.utils.aoa_to_sheet([COLUMNS.map((column) => column.header), ...fileRows.map((fileRow) => COLUMNS.map((column) => fileRow[column.key]))]);
  // Balance Qty = Available Qty - Exbond Qty, worked out by Excel as the quantity is typed
  fileRows.forEach((fileRow, index) => {
    if (fileRow.availableQty === '') return;
    const excelRow = index + 2;
    sheet[XLSX.utils.encode_cell({ r: index + 1, c: columnIndex('balanceQty') })] = {
      t: 'n', v: fileRow.availableQty, f: `${columnLetter('availableQty')}${excelRow}-${columnLetter('exBondQty')}${excelRow}`,
    };
  });
  sheet['!cols'] = COLUMNS.map((column) => ({ wch: column.width }));
  return sheet;
}

export function downloadExBondQtyWorkbook(items, invoices, jobNo) {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, exBondQtySheet(items, invoices), SHEET_NAME);
  const jobPart = String(jobNo || '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  XLSX.writeFile(workbook, `Import_ExBond_Qty${jobPart && jobPart !== 'DRAFT' ? '_' + jobPart : ''}.xlsx`);
}

// ---------------------------------------------------------------------------------------------------------------
// reader

// where each column of ours sits in a header row, or null when the row is not this file's header
function headerPositions(headerRow) {
  const names = headerRow.map(normalizeHeader);
  const positionOf = (column) => names.findIndex((name) => name !== '' && [column.header, ...column.aliases].some((accepted) => normalizeHeader(accepted) === name));
  const positions = Object.fromEntries(COLUMNS.map((column) => [column.key, positionOf(column)]));
  return positions.exBondQty >= 0 && positions.itemSrNo >= 0 ? positions : null;
}

/**
 * The rows of an Ex-Bond quantity file, or null when the workbook is not one (no sheet has the "Item No" and
 * "Exbond Qty" columns). Each row: { line (Excel row number), invoiceRef, itemSrNo, exBondQty (as typed), fileAvailableQty }.
 */
export function readExBondQtyWorkbook(arrayBuffer) {
  // a look at the top rows only tells whether this is our file, so a big job workbook is not read twice in full
  const topRows = XLSX.read(arrayBuffer, { type: 'array', sheetRows: HEADER_SEARCH_ROWS });
  const isOurs = topRows.SheetNames.some((sheetName) => XLSX.utils.sheet_to_json(topRows.Sheets[sheetName], { header: 1, defval: '' }).some((line) => headerPositions(line)));
  if (!isOurs) return null;

  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  for (const sheetName of workbook.SheetNames) {
    const lines = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '', blankrows: true });
    for (let headerAt = 0; headerAt < Math.min(lines.length, HEADER_SEARCH_ROWS); headerAt++) {
      const positions = headerPositions(lines[headerAt] || []);
      if (!positions) continue;
      const cell = (line, key) => (positions[key] >= 0 ? line[positions[key]] : '');
      const rows = [];
      lines.slice(headerAt + 1).forEach((line, index) => {
        const invoiceRef = String(cell(line, 'invSrNo') ?? '').trim();
        const itemSrNo = String(cell(line, 'itemSrNo') ?? '').trim();
        if (!invoiceRef && !itemSrNo) return; // an empty line, or a total typed under the items
        rows.push({ line: headerAt + index + 2, invoiceRef, itemSrNo, exBondQty: cell(line, 'exBondQty'), fileAvailableQty: numberOrNull(cell(line, 'availableQty')) });
      });
      return { sheetName, rows };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// what the file changes on the job

// The Inv No box holds the invoice serial (1, 2 ...); an invoice number typed there is accepted too.
function invoiceSerialOf(invoiceRef, invoices) {
  if (!invoiceRef) return invoices.length <= 1 ? '1' : '';
  const serial = serialOf(invoiceRef);
  if (/^\d+$/.test(serial) && parseInt(serial, 10) >= 1 && parseInt(serial, 10) <= Math.max(invoices.length, 1)) return serial;
  const at = invoices.findIndex((invoice) => String(invoice.invNo || invoice.invoiceNo || '').trim().toUpperCase() === invoiceRef.toUpperCase());
  return at >= 0 ? String(at + 1) : '';
}

// "" = nothing typed, a number, or NaN for something that is not a quantity ("ten", "-5", "1 2")
function typedQuantity(value) {
  if (typeof value === 'number') return value >= 0 ? value : NaN;
  const text = String(value ?? '').replace(/,/g, '').trim();
  if (text === '') return '';
  return /^\d+(\.\d+)?$/.test(text) ? parseFloat(text) : NaN;
}

/**
 * Checks the file's rows against the job's items (`items` should carry the warehouse balance as it is now).
 * Nothing is applied here - the caller applies the plan only when `errors` is empty.
 *
 *   errors      what is wrong in the file, one line per row
 *   changes     [{ id, qty }] items whose quantity becomes the Exbond Qty
 *   same        items whose quantity is already the Exbond Qty
 *   withoutQty  ids of items whose Exbond Qty is empty or 0 (not part of this ex-bond)
 *   notInFile   items of the job the file does not mention
 */
export function planExBondQty(rows = [], items = [], invoices = []) {
  const errors = [];
  const changes = [];
  const withoutQty = [];
  let same = 0;
  const itemByKey = new Map(items.map((item) => [`${invoiceSrOf(item)}/${itemSrOf(item)}`, item]));
  const seen = new Set();

  rows.forEach((row) => {
    const where = `Row ${row.line}`;
    const invoiceSr = invoiceSerialOf(row.invoiceRef, invoices);
    if (!invoiceSr) { errors.push(`${where}: Inv No "${row.invoiceRef}" is not an invoice of this job`); return; }
    if (!row.itemSrNo) { errors.push(`${where}: Item No is empty`); return; }
    const key = `${invoiceSr}/${serialOf(row.itemSrNo)}`;
    const item = itemByKey.get(key);
    if (!item) { errors.push(`${where}: invoice ${invoiceSr} item ${row.itemSrNo} is not on this job`); return; }
    if (seen.has(key)) { errors.push(`${where}: invoice ${invoiceSr} item ${row.itemSrNo} is in the file twice`); return; }
    seen.add(key);

    const quantity = typedQuantity(row.exBondQty);
    if (Number.isNaN(quantity)) { errors.push(`${where}: Exbond Qty "${row.exBondQty}" is not a quantity`); return; }
    if (quantity === '' || quantity === 0) { withoutQty.push(item.id); return; }
    const available = numberOrNull(item._whBalanceQty);
    if (available !== null && quantity > available + QUANTITY_TOLERANCE) {
      const fileFigure = row.fileAvailableQty !== null && Math.abs(row.fileAvailableQty - available) > QUANTITY_TOLERANCE ? ` (the file shows ${row.fileAvailableQty} - the balance has changed since it was downloaded)` : '';
      errors.push(`${where}: Exbond Qty ${quantity} is more than the Available Qty ${available}${fileFigure}`);
      return;
    }
    const current = quantityOf(item);
    if (current !== null && Math.abs(current - quantity) <= QUANTITY_TOLERANCE) { same++; return; }
    changes.push({ id: item.id, qty: String(quantity) });
  });

  return { errors, changes, same, withoutQty, notInFile: items.length - seen.size };
}
