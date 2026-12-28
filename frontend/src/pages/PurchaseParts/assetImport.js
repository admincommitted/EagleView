// Old assets from Excel: the template's columns (the common ones, then the chosen category's own boxes), and reading a
// filled sheet into rows for /assets/import. Dates may be typed as 22/12/2026, 2026-12-22 or come as Excel dates;
// anything else is sent as typed and the server names the row.
import { writeSheet } from './assetStock';
import { monthNameDate } from '../../utils/monthNameDate';

export const IMPORT_COLUMNS = [
  { key: 'assetName', header: 'Asset Name', sample: 'DELL LATITUDE 3420' },
  { key: 'assetTag', header: 'Asset Code', sample: '' },
  { key: 'brand', header: 'Brand', sample: 'DELL' },
  { key: 'model', header: 'Model', sample: 'LATITUDE 3420' },
  { key: 'serialNo', header: 'Serial No', sample: '7XK2L93' },
  { key: 'branch', header: 'Branch', sample: 'Head Office' },
  { key: 'location', header: 'Location', sample: '2nd Floor, Accounts' },
  { key: 'purchaseValue', header: 'Value', sample: 52000 },
  { key: 'inwardDate', header: 'Inward Date', sample: '15/04/2024' },
  { key: 'vendorName', header: 'Vendor', sample: 'ABC Computers' },
  { key: 'billNo', header: 'Bill No', sample: 'INV-2291' },
  { key: 'warrantyExpiryDate', header: 'Warranty Till', sample: '14/04/2027' },
  { key: 'ownership', header: 'Own / Rent / Lease', sample: 'OWN' },
  { key: 'rentVendor', header: 'Rent Vendor', sample: '' },
  { key: 'rentAmount', header: 'Rent per Month', sample: '' },
  { key: 'rentTill', header: 'Rent Till', sample: '' },
  { key: 'quantity', header: 'Quantity', sample: 1 },
  { key: 'assignedTo', header: 'Assigned To', sample: 'RAHUL KUMAR' },
  { key: 'department', header: 'Department', sample: 'IT' },
  { key: 'assignedDate', header: 'Assigned On', sample: '15/04/2024' },
  { key: 'description', header: 'Description', sample: '' },
];
const DATE_KEYS = ['inwardDate', 'warrantyExpiryDate', 'assignedDate', 'rentTill'];
const EXCEL_DAY_ZERO = Date.UTC(1899, 11, 30);
const ONE_DAY_MS = 86400000;

const sampleOf = (field) => ({ date: '31/03/2027', number: 1, select: (field.options || [])[0] || '', yesno: 'Yes' }[field.type] ?? '');

/** The template: common columns, then the category's boxes (one sample row). */
export const downloadImportTemplate = (category) => {
  const fields = category ? category.fields : [];
  return writeSheet(`Asset_Import_${category ? category.code : 'Template'}.xlsx`, 'Assets',
    [...IMPORT_COLUMNS.map((column) => column.header), ...fields.map((field) => field.label)],
    [[...IMPORT_COLUMNS.map((column) => column.sample), ...fields.map(sampleOf)]]);
};

const two = (number) => String(number).padStart(2, '0');

/** A sheet date as YYYY-MM-DD: an Excel day number, a Date, dd/mm/yyyy (or dd-mm-yyyy), yyyy-mm-dd or 31-Mar-2027. */
export function isoDay(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`;
  if (typeof value === 'number') return new Date(EXCEL_DAY_ZERO + Math.round(value) * ONE_DAY_MS).toISOString().slice(0, 10);
  const typed = String(value).trim();
  let found = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  if (found) return `${found[1]}-${two(found[2])}-${two(found[3])}`;
  found = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed);
  if (found) return `${found[3]}-${two(found[2])}-${two(found[1])}`;
  return monthNameDate(typed) || typed;
}

const plain = (title) => String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** The rows of the first sheet by the template's headers (the category's boxes go into details); empty lines left out. */
export async function readImportFile(file, category) {
  const XLSX = await import('xlsx');
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  const lines = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
  if (!lines.length) return { rows: [], unknown: [] };
  const fields = category ? category.fields : [];
  const columns = lines[0].map((title) => {
    const common = IMPORT_COLUMNS.find((entry) => plain(entry.header) === plain(title));
    if (common) return { key: common.key };
    const field = fields.find((entry) => plain(entry.label) === plain(title));
    return field ? { field } : null;
  });
  if (!columns.some((column) => column && column.key === 'assetName')) throw new Error('The sheet has no "Asset Name" column: use the template');
  const unknown = lines[0].filter((title, index) => String(title).trim() && !columns[index]);
  const rows = [];
  lines.slice(1).forEach((line, index) => {
    if (!line.some((cell) => String(cell).trim() !== '')) return;
    const row = { line: index + 2, details: {} };
    columns.forEach((column, position) => {
      if (!column) return;
      const cell = line[position];
      if (column.field) row.details[column.field.key] = column.field.type === 'date' ? isoDay(cell) : String(cell ?? '').trim();
      else row[column.key] = DATE_KEYS.includes(column.key) ? isoDay(cell) : String(cell ?? '').trim();
    });
    rows.push(row);
  });
  return { rows, unknown };
}
