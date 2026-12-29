// Invoice tab: the rules of three buttons iCAFFE has on its invoice form - Copy Invoice From Other Job and Read
// Excel (Delete Multiple Invoice needs none of its own). Kept free of the screen so the tests can run them.

const text = (value) => String(value ?? '').trim();
const listOf = (value) => (Array.isArray(value) ? value : []);
const number = (value) => parseFloat(text(value).replace(/,/g, '')) || 0;
const MAX_INVOICE_NO = 17;

const invoiceNoOf = (invoice) => text(invoice?.no || invoice?.invoiceNo);
const sameNo = (one, other) => text(one).toUpperCase() === text(other).toUpperCase();

// ---- Copy Invoice From Other Job

/**
 * The invoices of the other job as the window lists them. As in iCAFFE each copied invoice gets its own Invoice No,
 * Invoice Date and Invoice Value: the number and the date are typed (the old number would be the same invoice twice),
 * the value starts as the old one.
 */
export function copyRowsOf(job) {
  return listOf(job?.invoices).map((invoice, index) => ({
    key: index,
    serial: index + 1,
    oldNo: invoiceNoOf(invoice),
    oldDate: text(invoice.date || invoice.invoiceDate),
    no: '',
    date: '',
    value: text(invoice.value ?? invoice.invoiceValue),
    currency: text(invoice.currency).toUpperCase(),
    buyer: text(invoice.buyer || invoice.buyerName),
    itemCount: listOf(invoice.items).length,
  }));
}

/** '' or why the ticked invoices cannot be copied yet. existing: the invoices already in this job. */
export function copyProblem(rows, pickedKeys, existing) {
  const picked = listOf(rows).filter((row) => listOf(pickedKeys).includes(row.key));
  if (!picked.length) return 'Please select at least one invoice';
  if (picked.some((row) => !text(row.no) || !text(row.date) || !text(row.value))) {
    return 'Please fill Invoice No, Invoice Date and Invoice Value for all selected invoices';
  }
  const badValue = picked.find((row) => !(number(row.value) > 0));
  if (badValue) return `Invalid Invoice Value for Inv Sr No ${badValue.serial}`;
  const tooLong = picked.find((row) => text(row.no).length > MAX_INVOICE_NO);
  if (tooLong) return `Invoice No ${text(tooLong.no)} is longer than ${MAX_INVOICE_NO} characters`;
  const taken = picked.find((row, index) => listOf(existing).some((invoice) => sameNo(invoiceNoOf(invoice), row.no))
    || picked.some((other, otherIndex) => otherIndex < index && sameNo(other.no, row.no)));
  if (taken) return `Invoice No ${text(taken.no).toUpperCase()} is already in this job`;
  return '';
}

/**
 * The copies. For every ticked row: the invoice of the other job under its new number, date and value, and - with
 * All Items - its items, which keep everything about the goods. The e-Sanchit documents of the items come along only
 * when asked for (they belong to the shipment they were uploaded for), and so do the licence rows.
 * firstSerial / firstInvoiceId: the serial and the id the first copy gets; newItemId(): an id for each copied item.
 * Comes back with { invoices, items, licenceRows }.
 */
export function copiedInvoices({ job, rows, pickedKeys, firstSerial, firstInvoiceId, newItemId, withItems, withDocs, withLicences }) {
  const sources = listOf(job?.invoices);
  const copies = { invoices: [], items: [], licenceRows: [] };
  listOf(rows).filter((row) => listOf(pickedKeys).includes(row.key)).forEach((row, position) => {
    const source = sources[row.key];
    if (!source) return;
    const { id: sourceId, exportJobId, items: sourceItems, ...invoice } = source;
    const no = text(row.no).toUpperCase();
    const serial = firstSerial + position;
    copies.invoices.push({ ...invoice, id: firstInvoiceId + position, no, invoiceNo: no, date: row.date, invoiceDate: row.date, value: text(row.value), invoiceValue: text(row.value) });
    if (!withItems) return;
    listOf(sourceItems).forEach((sourceItem, itemIndex) => {
      const { id: itemId, exportInvoiceId, ...item } = sourceItem;
      const copy = { ...item, id: newItemId(), invSr: serial };
      if (!withDocs) {
        copy.eSanchitList = [];
        copy.suppDocs = 'N';
      }
      copies.items.push(copy);
      if (!withLicences) return;
      const itemNo = text(sourceItem.itemSr || sourceItem.itemNo || itemIndex + 1);
      listOf(job.licenseItems)
        .filter((licence) => (itemId != null && licence.itemId === itemId) || (text(licence.invNo || 1) === String(row.serial) && text(licence.itemNo) === itemNo))
        .forEach(({ id: licenceId, exportJobId: licenceJobId, ...licence }) => copies.licenceRows.push({ ...licence, itemId: copy.id, invNo: String(serial), itemNo }));
    });
  });
  return copies;
}

// ---- Read Excel

/** The columns of the invoice sheet (this screen's own Download Sample): heading, the box it fills, how it is read. */
export const INVOICE_SHEET_COLUMNS = [
  ['INVOICE NO', 'no', 'upper'], ['INVOICE DATE', 'date', 'date'], ['INVOICE VALUE', 'value', 'number'], ['CURRENCY', 'currency', 'upper'],
  ['EXCHANGE RATE', 'exchRate', 'number'], ['PAYMENT NATURE', 'pymtNature', 'upper'], ['PAYMENT PERIOD', 'pymtPeriod', 'number'], ['CONTRACT NO', 'contractNo', 'text'],
  ['NATURE OF CONTRACT', 'contract', 'upper'],
  ['FREIGHT RATE', 'freightRate', 'number'], ['FREIGHT CURRENCY', 'freightCurr', 'upper'], ['FREIGHT AMOUNT', 'freightAmount', 'number'],
  ['INSURANCE RATE', 'insuranceRate', 'number'], ['INSURANCE CURRENCY', 'insuranceCurr', 'upper'], ['INSURANCE AMOUNT', 'insuranceAmount', 'number'],
  ['PACKING AMOUNT', 'packingAmount', 'number'], ['DISCOUNT RATE', 'discountRate', 'number'], ['DISCOUNT AMOUNT', 'discountAmount', 'number'],
  ['OTHER DEDUCTION AMOUNT', 'otherAmount', 'number'], ['COMMISSION RATE', 'commissionRate', 'number'], ['COMMISSION AMOUNT', 'commissionAmount', 'number'],
  ['COMMISSION ON', 'commType', 'upper'], ['IGST BASED ON', 'igstBasedOn', 'upper'], ['TERM PLACE', 'termPlace', 'upper'],
  ['BUYER NAME', 'buyer', 'upper'], ['BUYER ADDRESS1', 'buyerAddress1', 'upper'], ['BUYER ADDRESS2', 'buyerAddress2', 'upper'],
  ['BUYER ADDRESS3', 'buyerAddress3', 'upper'], ['BUYER ADDRESS4', 'buyerAddress4', 'upper'],
];

/** One filled line for the sample sheet, in the order of the columns. */
export const INVOICE_SHEET_SAMPLE = [
  'EXP/26-27/001', '20-12-2026', 12500, 'USD', '', 'AP', 0, 'PO-4521', 'CIF', '', 'USD', 350, 0.1, '', '', '', '', '', '', '', '', 'FOB', 'CIF', 'MADRID',
  '', '', '', '', '',
];

const CONTRACTS = ['FOB', 'CI', 'CIF', 'CF'];
const headingKey = (heading) => text(heading).toUpperCase().replace(/[^A-Z0-9]/g, '');
const sheetNumber = (value) => (text(value) === '' ? '' : text(value).replace(/,/g, ''));

/**
 * The invoices of a sheet, each ready for the checks every invoice of the form goes through. Headings are found
 * whatever their spacing or case; an empty line is passed over. A cell left empty leaves its box empty, except:
 * the contract of a sheet row that names none is FOB, IGST is based on CIF and the commission is on the FOB, as a new
 * invoice of the form starts; a row with a buyer name is an invoice whose buyer is not the consignee.
 * toDate turns a sheet date into yyyy-mm-dd. Comes back as [{ rowNo, formData, natureOfContract, igstBasedOn,
 * consigneeSame, buyerDetails, problem }] - problem says what the row itself gets wrong (an unknown contract).
 */
export function invoiceSheetRows(sheetRows, toDate = text) {
  return listOf(sheetRows).map((sheetRow, index) => {
    const cells = Object.fromEntries(Object.entries(sheetRow || {}).map(([heading, value]) => [headingKey(heading), value]));
    const read = {};
    INVOICE_SHEET_COLUMNS.forEach(([heading, key, kind]) => {
      const cell = cells[headingKey(heading)];
      if (cell === undefined || text(cell) === '') return;
      if (kind === 'date') read[key] = toDate(cell);
      else if (kind === 'number') read[key] = sheetNumber(cell);
      else read[key] = kind === 'upper' ? text(cell).toUpperCase() : text(cell);
    });
    if (!Object.keys(read).length) return null;
    const { contract, igstBasedOn, buyer, buyerAddress1, buyerAddress2, buyerAddress3, buyerAddress4, ...formData } = read;
    const natureOfContract = contract || 'FOB';
    const basis = igstBasedOn === 'MAN' ? 'MANUAL' : igstBasedOn || 'CIF';
    let problem = '';
    if (!CONTRACTS.includes(natureOfContract)) problem = `Nature of contract "${natureOfContract}" must be FOB, CI, CIF or CF`;
    else if (!['CIF', 'FOB', 'MANUAL'].includes(basis)) problem = `IGST Based On "${igstBasedOn}" must be CIF, FOB or MANUAL`;
    else if (formData.commType && !['FOB', 'CIF'].includes(formData.commType)) problem = `Commission On "${formData.commType}" must be FOB or CIF`;
    return {
      rowNo: index + 2, // the sheet's own line: the headings are line 1
      formData: { commType: 'FOB', ...formData, ...(buyer ? { buyer } : {}) },
      natureOfContract,
      igstBasedOn: basis,
      consigneeSame: buyer ? 'N' : 'Y',
      buyerDetails: { name: buyer || '', address1: buyerAddress1 || '', address2: buyerAddress2 || '', address3: buyerAddress3 || '', address4: buyerAddress4 || '', city: '' },
      problem,
    };
  }).filter(Boolean);
}
