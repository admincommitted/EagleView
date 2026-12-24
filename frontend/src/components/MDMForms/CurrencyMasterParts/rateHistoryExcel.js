import * as XLSX from 'xlsx';

export const dashDay = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('-');
export const whenText = (iso) => {
  const date = new Date(iso || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const ACTION_LABELS = { EDIT: 'Changed by hand', ADD: 'Added', DELETE: 'Deleted', CBIC: 'CBIC sync', MARKET: 'Market rate sync' };

const blank = (value) => value ?? '';

const RATE_HEADERS = ['Currency', 'Name', 'Import Rate', 'Export Rate', 'In Force From', 'Notification No'];
const CHANGE_HEADERS = ['When', 'Changed By', 'Currency', 'What', 'Import Rate Before', 'Import Rate After', 'Export Rate Before', 'Export Rate After', 'Effective Before', 'Effective After', 'Notification Before', 'Notification After', 'Note'];

function save(fileName, sheetName, headers, rows) {
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  sheet['!cols'] = headers.map((header, column) => ({ wch: Math.min(40, Math.max(header.length, ...rows.map((row) => String(row[column]).length)) + 2) }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, sheetName);
  XLSX.writeFile(book, fileName);
}

export const saveRatesExcel = (rows) => save('cbic_rate_history.xlsx', 'CBIC Rates', RATE_HEADERS, rows.map((row) => [
  row.currencyCode, blank(row.currencyName), row.importRate, row.exportRate, dashDay(row.effectiveDate), blank(row.notificationNo),
]));

export const saveChangesExcel = (rows) => save('currency_rate_changes.xlsx', 'Rate Changes', CHANGE_HEADERS, rows.map((row) => [
  whenText(row.createdAt), blank(row.changedBy), row.currencyCode, ACTION_LABELS[row.action] || row.action,
  blank(row.oldImportRate), blank(row.newImportRate), blank(row.oldExportRate), blank(row.newExportRate),
  dashDay(row.oldEffectiveDate), dashDay(row.newEffectiveDate), blank(row.oldNotificationNo), blank(row.newNotificationNo), blank(row.note),
]));
