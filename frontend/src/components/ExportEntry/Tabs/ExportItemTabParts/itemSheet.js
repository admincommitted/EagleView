import * as XLSX from 'xlsx';
import { itemsFromIcaffeRows } from '../ExportQueryTabParts/icaffeExportExcel';
import { invoiceSerialOf } from './itemForm';

/**
 * Items from an Excel / CSV sheet: iCAFFE's item file (Inv Serial No, Goods Description1, Scheme Code, Ritc, Quantity,
 * Unit of Qty, Rate Value ... RODTEP_FLG) or a short one (InvSr, Scheme, RITC, Description, Qty, Unit, Rate). Rows of an
 * invoice the job does not have are left out (skipped); item numbers run per invoice after the items already there.
 */
export async function readItemsSheet(file, existingItems, invoiceCount) {
  const book = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '' });
  const lastSerial = {};
  existingItems.forEach((item) => {
    const serial = invoiceSerialOf(item);
    lastSerial[serial] = Math.max(lastSerial[serial] || 0, parseInt(item.itemSr, 10) || 0);
  });
  return itemsFromIcaffeRows(rows, invoiceCount, lastSerial);
}
