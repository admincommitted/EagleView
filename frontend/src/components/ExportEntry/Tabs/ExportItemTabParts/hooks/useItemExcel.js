import { useState } from 'react';
import toast from 'react-hot-toast';
import { checkedSheetItems, sheetLineText } from '@/utils/itemSheetRules';
import { useExportContext } from '../../../ExportContext';
import { ICAFFE_SAMPLES, dbkRowsFromItems, downloadIcaffeSample } from '../../ExportQueryTabParts/icaffeExportExcel';
import { invoiceSerialOf } from '../itemForm';
import { readItemsSheet } from '../itemSheet';

const MAX_LINES_SHOWN = 60;

// The Item Excel of the Items tab, as iCAFFE has it: Download Sample, Download Sample DBK, Validate Excel and Read
// Excel. Validate Excel only says what is wrong with the lines of a file; Read Excel takes the lines that pass and
// lists the others. A taken line with a DBK Sr No gets its drawback row in Scheme / DBK.
export default function useItemExcel({ items, setItems, exportData, schemesList }) {
  const { setDbkItems } = useExportContext();
  const [isItemExcelOpen, setIsItemExcelOpen] = useState(false);
  const [excelResult, setExcelResult] = useState(null);

  const downloadItemSample = async (kind) => {
    try {
      await downloadIcaffeSample(ICAFFE_SAMPLES.find((sample) => sample.kind === kind));
    } catch (error) {
      toast.error(`Could not make the sample: ${error.message}`);
    }
  };

  // every line of the file with its verdict, or null when the file could not be read
  const checkedLinesOf = async (file) => {
    try {
      const entries = await readItemsSheet(file);
      if (!entries.length) {
        toast.error('No item line found. The first sheet needs the headings of the sample (Inv Serial No, Goods Description1, Scheme Code, Ritc ...).');
        return null;
      }
      const schemeCodes = new Set((schemesList || []).map((scheme) => String(scheme.code)));
      return checkedSheetItems(entries, { job: exportData, invoiceCount: (exportData?.invoices || []).length, schemeCodes });
    } catch (error) {
      toast.error(`Could not read the file: ${error.message}`);
      return null;
    }
  };
  const resultOf = (kind, file, rows, taken) => {
    const refused = rows.filter((row) => row.problems.length);
    const noted = rows.filter((row) => row.notes.length);
    return {
      kind, file: file.name, total: rows.length, okCount: rows.length - refused.length, taken,
      refusedCount: refused.length, refused: refused.slice(0, MAX_LINES_SHOWN).map((row) => sheetLineText(row, row.problems)),
      notes: noted.slice(0, MAX_LINES_SHOWN).map((row) => sheetLineText(row, row.notes)),
    };
  };

  const validateItemExcel = async ([file]) => {
    if (!file) return;
    const rows = await checkedLinesOf(file);
    if (rows) setExcelResult(resultOf('validate', file, rows, 0));
  };

  const readItemExcel = async ([file]) => {
    if (!file) return;
    const rows = await checkedLinesOf(file);
    if (!rows) return;
    // item numbers run on in each invoice after the items already there
    const lastSerial = {};
    items.forEach((item) => {
      const serial = invoiceSerialOf(item);
      lastSerial[serial] = Math.max(lastSerial[serial] || 0, parseInt(item.itemSr, 10) || 0);
    });
    const stamp = Date.now();
    const taken = rows.filter((row) => !row.problems.length).map((row, index) => {
      const invSr = parseInt(row.item.invSr, 10) || 1;
      lastSerial[invSr] = (lastSerial[invSr] || 0) + 1;
      const scheme = (schemesList || []).find((one) => String(one.code) === String(row.item.scheme));
      return { ...row.item, id: stamp + index, invSr, itemSr: lastSerial[invSr], scheme: scheme ? `${scheme.code} - ${scheme.desc}` : row.item.scheme };
    });
    if (taken.length) {
      setItems((previous) => [...previous, ...taken]);
      const dbkRows = dbkRowsFromItems(taken).map((row) => ({ ...row, itemId: taken.find((item) => String(item.invSr) === row.invNo && String(item.itemSr) === row.itemNo)?.id }));
      if (dbkRows.length) setDbkItems((previous) => [...(previous || []), ...dbkRows]);
      toast.success(`${taken.length} item(s) added from ${file.name}`);
    }
    setExcelResult(resultOf('read', file, rows, taken.length));
  };

  const openItemExcel = () => { setExcelResult(null); setIsItemExcelOpen(true); };
  return { isItemExcelOpen, openItemExcel, closeItemExcel: () => setIsItemExcelOpen(false), excelResult, downloadItemSample, validateItemExcel, readItemExcel };
}
