// Old assets from Excel: the template's columns, and reading a filled sheet into rows for /assets/import.
// Dates may be typed as 22/12/2026, 2026-12-22 or come as Excel dates; anything else is sent as typed and the
// server names the row.
import { writeSheet } from './assetStock';

export const IMPORT_COLUMNS = [
  { key: 'assetName', header: 'Asset Name', sample: 'DELL LATITUDE 3420 LAPTOP' },
  { key: 'category', header: 'Category', sample: 'IT Assets' },
  { key: 'assetTag', header: 'Asset Code', sample: '' },
  { key: 'branch', header: 'Branch', sample: 'Head Office' },
  { key: 'purchaseValue', header: 'Value', sample: 52000 },
  { key: 'inwardDate', header: 'Inward Date', sample: '15/04/2024' },
  { key: 'warrantyExpiryDate', header: 'Warranty Till', sample: '14/04/2027' },
  { key: 'assignedTo', header: 'Assigned To', sample: 'RAHUL KUMAR' },
  { key: 'department', header: 'Department', sample: 'IT' },
  { key: 'assignedDate', header: 'Assigned On', sample: '15/04/2024' },
  { key: 'description', header: 'Description', sample: 'Serial No. 7XK2L93' },
];
const DATE_KEYS = ['inwardDate', 'warrantyExpiryDate', 'assignedDate'];
const EXCEL_DAY_ZERO = Date.UTC(1899, 11, 30);
const ONE_DAY_MS = 86400000;

export const downloadImportTemplate = () => writeSheet('Asset_Import_Template.xlsx', 'Assets',
  IMPORT_COLUMNS.map((column) => column.header), [IMPORT_COLUMNS.map((column) => column.sample)]);

const two = (number) => String(number).padStart(2, '0');

/** A sheet date as YYYY-MM-DD: an Excel day number, a Date, dd/mm/yyyy (or dd-mm-yyyy) or yyyy-mm-dd. */
export function isoDay(value) {
  if (value === null || value === undefined || value === '') return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`;
  if (typeof value === 'number') return new Date(EXCEL_DAY_ZERO + Math.round(value) * ONE_DAY_MS).toISOString().slice(0, 10);
  const typed = String(value).trim();
  let found = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  if (found) return `${found[1]}-${two(found[2])}-${two(found[3])}`;
  found = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed);
  if (found) return `${found[3]}-${two(found[2])}-${two(found[1])}`;
  return typed;
}

const headerKey = (title) => {
  const plain = String(title || '').trim().toLowerCase();
  const column = IMPORT_COLUMNS.find((entry) => entry.header.toLowerCase() === plain);
  return column ? column.key : null;
};

/** The rows of the first sheet, by the template's headers; empty lines are left out, each row keeps its line no. */
export async function readImportFile(file) {
  const XLSX = await import('xlsx');
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  const lines = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '' });
  if (!lines.length) return { rows: [], unknown: [] };
  const keys = lines[0].map(headerKey);
  if (!keys.includes('assetName')) throw new Error('The sheet has no "Asset Name" column: use the template');
  const unknown = lines[0].filter((title, index) => String(title).trim() && !keys[index]);
  const rows = [];
  lines.slice(1).forEach((line, index) => {
    if (!line.some((cell) => String(cell).trim() !== '')) return;
    const row = { line: index + 2 };
    keys.forEach((key, column) => {
      if (!key) return;
      const cell = line[column];
      row[key] = DATE_KEYS.includes(key) ? isoDay(cell) : String(cell ?? '').trim();
    });
    rows.push(row);
  });
  return { rows, unknown };
}
