// Asset & Stock Management helpers: the units still to be received on a PO line, the screen filters and the Excel
// files of the Asset Directory and the Assignment History.
import { ukDate } from './purchaseFormat';

const text = (value) => String(value ?? '').trim();
const dayOf = (value) => (value ? String(value).slice(0, 10) : '');

// the assets already in stock for a PO line: made for it (poItemId) or, made before units were counted, the same
// item name on the same PO
const assetsOfLine = (item, po, assets) => {
  const linked = assets.filter((asset) => String(asset.poItemId || '') === String(item.id));
  const older = assets.filter((asset) => !asset.poItemId && String(asset.sourcePurchaseId || '') === String(po.id) && asset.assetName === item.itemName);
  return linked.length + older.length;
};

/** The GRN rows: every line of an approved PO that still has units to receive (10 ordered, 1 in stock = 9 to come). */
export function inwardRows(approvedPOs, assets) {
  return approvedPOs.flatMap((po) => (po.items || []).map((item) => {
    const units = Math.max(1, Math.round(Number(item.quantity) || 1));
    const inStock = Math.min(units, assetsOfLine(item, po, assets));
    return { item, po, units, inStock, toReceive: item.isReceived ? units - inStock : units };
  })).filter((row) => row.toReceive > 0);
}

export const ASSET_STATUS_OPTIONS = [
  { value: 'ALL', label: 'All' }, { value: 'IN_STOCK', label: 'In Stock' }, { value: 'ASSIGNED', label: 'Assigned' },
];
export const NO_ASSET_FILTERS = { from: '', to: '', status: 'ALL', department: '', search: '' };

// the day an asset came in (older assets without one: the day they were made)
export const inwardDayOf = (asset) => dayOf(asset.inwardDate || asset.createdAt);

const SEARCHED_KEYS = ['assetName', 'assetTag', 'assignedTo', 'assignedDepartment', 'description'];

/** The assets of a tab after the From / To (inward date), Status, Department and search boxes. */
export function filterAssets(assets, filters) {
  const search = text(filters.search).toLowerCase();
  const department = text(filters.department).toLowerCase();
  return assets.filter((asset) => {
    const day = inwardDayOf(asset);
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    if (filters.status && filters.status !== 'ALL' && asset.status !== filters.status) return false;
    if (department && text(asset.assignedDepartment).toLowerCase() !== department) return false;
    return !search || SEARCHED_KEYS.some((key) => text(asset[key]).toLowerCase().includes(search));
  });
}

const STATUS_TEXT = { IN_STOCK: 'In Stock', ASSIGNED: 'Assigned', DISCARDED: 'Discarded' };
/** The PO number an asset came in on, read from its "Received via PO: ..." description. */
export const poNumberOf = (asset) => {
  const found = /PO:\s*(\S+)/i.exec(String(asset.description || ''));
  return found ? found[1] : '';
};

/** Every asset (not discarded) that came in on the same PO as this one; just the asset itself when it has no PO. */
export const samePoAssets = (asset, assets) => (asset.sourcePurchaseId
  ? assets.filter((other) => other.id === asset.id || (other.status !== 'DISCARDED' && other.sourcePurchaseId === asset.sourcePurchaseId))
  : [asset]);

export const ACTION_TEXT = { INWARD: 'Received', ASSIGN: 'Assigned', TRANSFER: 'Transferred', RETURN: 'Returned', DISCARD: 'Discarded' };
const showDay = (value) => (value ? ukDate(value) : '');

async function writeSheet(fileName, sheetName, header, lines) {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([header, ...lines]);
  sheet['!cols'] = header.map((title, column) => ({ wch: Math.min(50, Math.max(title.length, ...lines.map((line) => String(line[column] ?? '').length)) + 2) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  XLSX.writeFile(book, fileName);
}

const today = () => new Date().toISOString().slice(0, 10);

export const assetsToExcel = (assets) => writeSheet(`Asset_Directory_${today()}.xlsx`, 'Assets',
  ['Sr No', 'Asset Code', 'Asset Name', 'Category', 'Branch', 'Inward Date', 'Value', 'Status', 'Assigned To', 'Department', 'Assigned Date', 'Description'],
  assets.map((asset, index) => [
    index + 1, asset.assetTag || '', asset.assetName || '', asset.category || '', asset.branch || '', showDay(inwardDayOf(asset)),
    Number(asset.purchaseValue) || 0, STATUS_TEXT[asset.status] || asset.status || '', asset.assignedTo || '', asset.assignedDepartment || '',
    showDay(asset.assignedDate), asset.description || '',
  ]));

export const historyToExcel = (rows) => writeSheet(`Asset_History_${today()}.xlsx`, 'History',
  ['Sr No', 'Date', 'Asset Code', 'Asset Name', 'Action', 'Employee', 'Department', 'Remarks', 'Done By'],
  rows.map((row, index) => [
    index + 1, showDay(row.actionDate), row.assetTag || '', row.assetName || '', ACTION_TEXT[row.action] || row.action, row.assignedTo || '',
    row.department || '', row.remarks || '', row.doneBy || '',
  ]));
