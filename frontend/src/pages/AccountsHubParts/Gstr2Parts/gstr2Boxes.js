// GSTR 2: the boxes of the search in the order of the iCAFFE page, and the columns of the grid and of the two prints.
// The comparison itself is done on the server (hub/gstr2/gstr2Rules.js).

export const NOT_JSON = 'Please upload a valid JSON file';
export const DATE_KINDS = ['Voucher Date', 'Invoice Date'];
export const VARIANCES = ['All', 'None', 'Total', 'Taxable Amount', 'CGST & SGST', 'IGST'];
export const VARIANCE_AMOUNTS = ['All', 'In Paisas Also', 'Only In Rupees'];

export const SEARCH_BOXES = [
  { key: 'dateKind', label: 'Date', type: 'select', options: DATE_KINDS, required: true }, { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
  { key: 'invoiceNo', label: 'Invoice No', type: 'text', max: 50 }, { key: 'gstNo', label: 'GST NO', type: 'text', max: 15 },
  { key: 'variance', label: 'Variance', type: 'select', options: VARIANCES, required: true }, { key: 'varianceAmt', label: 'Variance Amt', type: 'select', options: VARIANCE_AMOUNTS, required: true },
];
export const blankSearch = () => ({ dateKind: DATE_KINDS[0], from: '', to: '', invoiceNo: '', gstNo: '', variance: VARIANCES[0], varianceAmt: VARIANCE_AMOUNTS[0] });

export const PORTAL = 'As per GSTR 2';
export const BOOKS = 'As per Books';
export const VARIANCE = 'Variance';
const figure = (key, label, group) => ({ key, label, type: 'money', group });
const FIGURE_COLUMNS = [
  figure('pTaxable', 'Taxable', PORTAL), figure('pCgst', 'CGST', PORTAL), figure('pSgst', 'SGST', PORTAL), figure('pIgst', 'IGST', PORTAL), figure('pTotal', 'Total', PORTAL),
  figure('bTaxable', 'Taxable', BOOKS), figure('bCgst', 'CGST', BOOKS), figure('bSgst', 'SGST', BOOKS), figure('bIgst', 'IGST', BOOKS), figure('bTotal', 'Total', BOOKS),
  figure('vTaxable', 'Taxable', VARIANCE), figure('vCgstSgst', 'CGST & SGST', VARIANCE), figure('vIgst', 'IGST', VARIANCE), figure('vTotal', 'Total', VARIANCE),
];
/** The grid, and Print Grid: a document of the portal beside its bill, and what differs. */
export const GRID_COLUMNS = [
  { key: 'gstin', label: 'GST No' }, { key: 'partyName', label: 'Party Name' }, { key: 'invoiceNo', label: 'Invoice No' }, { key: 'invoiceDate', label: 'Invoice Dt', type: 'date' },
  { key: 'voucherNumber', label: 'Voucher No' }, { key: 'voucherDate', label: 'Voucher Dt', type: 'date' },
  ...FIGURE_COLUMNS,
  { key: 'status', label: 'Status' }, { key: 'remark', label: 'Remark' },
];
/** Print: one line per status. */
export const SUMMARY_COLUMNS = [{ key: 'status', label: 'Status' }, { key: 'count', label: 'Documents', type: 'int' }, ...FIGURE_COLUMNS];
export const FIGURE_KEYS = FIGURE_COLUMNS.map((column) => column.key);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A return period of the portal (112026) as a month: Nov-2026. */
export const periodLabel = (period) => {
  const match = /^(\d{2})(\d{4})$/.exec(String(period || ''));
  return match && MONTHS[Number(match[1]) - 1] ? MONTHS[Number(match[1]) - 1] + '-' + match[2] : String(period || '');
};
