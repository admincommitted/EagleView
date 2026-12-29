import * as XLSX from 'xlsx';
import { sheetItemEntries } from '../ExportQueryTabParts/icaffeExportExcel';

/**
 * The item lines of an Excel / CSV file: iCAFFE's item file (Inv Serial No, Goods Description1, Scheme Code, Ritc,
 * Quantity, Unit of Qty, Rate Value ... RODTEP_FLG), read from its first sheet. Gives back [{ rowNo, item }].
 */
export async function readItemsSheet(file) {
  const book = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  return sheetItemEntries(XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '' }));
}
