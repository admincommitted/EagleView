// The Excel files of the Consumable Stock screen.
import { writeSheet } from '../PurchaseParts/assetStock';
import { ukDate } from '../PurchaseParts/purchaseFormat';
import { IN_TYPES, TYPE_TEXT } from './consumableApi';

const day = (value) => (value ? ukDate(value) : '');
const today = () => new Date().toISOString().slice(0, 10);

export const stockToExcel = (rows) => writeSheet(`Consumable_Stock_${today()}.xlsx`, 'Stock',
  ['Sr No', 'Item', 'Category', 'Branch', 'Unit', 'In', 'Out', 'In Stock', 'Minimum', 'Avg Rate', 'Value', 'Low'],
  rows.map((row, index) => [index + 1, row.name, row.category || '', row.branch || '', row.unit, row.inQty, row.outQty, row.balance, row.minLevel,
    row.rate, row.value, row.low ? 'LOW' : '']));

export const entriesToExcel = (rows) => writeSheet(`Consumable_Entries_${today()}.xlsx`, 'Entries',
  ['Sr No', 'Ref No', 'Date', 'Type', 'Item', 'Unit', 'In', 'Out', 'Branch', 'Employee', 'Department', 'Vendor', 'Bill No', 'PO No', 'Rate', 'Amount', 'Purpose', 'Remarks', 'Done By'],
  rows.map((row, index) => [index + 1, row.refNo || '', day(row.entryDate), TYPE_TEXT[row.type] || row.type, row.itemName, row.unit,
    IN_TYPES.includes(row.type) ? row.qty : '', IN_TYPES.includes(row.type) ? '' : row.qty, row.branch, row.issuedTo || '', row.department || '',
    row.vendorName || '', row.billNo || '', row.poNumber || '', Number(row.rate) || 0, Number(row.amount) || 0, row.purpose || '', row.remarks || '', row.doneBy || '']));

export const ledgerToExcel = (ledger) => writeSheet(`Consumable_Ledger_${today()}.xlsx`, 'Ledger',
  ['Date', 'Ref No', 'Type', 'Branch', 'Party / Employee', 'In', 'Out', 'Balance', 'Remarks'],
  [['', '', 'Opening', '', '', '', '', ledger.opening, ''],
    ...ledger.rows.map((row) => [day(row.entryDate), row.refNo || '', TYPE_TEXT[row.type] || row.type, row.branch,
      row.issuedTo || row.department || row.vendorName || '', row.inQty || '', row.outQty || '', row.balance, row.remarks || ''])]);

export const consumptionToExcel = (rows, groupTitle) => writeSheet(`Consumption_${today()}.xlsx`, 'Consumption',
  ['Sr No', groupTitle, 'Item', 'Unit', 'Qty', 'Value', 'Slips'],
  rows.map((row, index) => [index + 1, row.group, row.item, row.unit, row.qty, row.value, row.slips]));
