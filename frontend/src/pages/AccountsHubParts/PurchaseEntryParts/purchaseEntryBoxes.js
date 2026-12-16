// The boxes, lists and screen-side sums of the four purchase screens (Trade Invoice, Non Trade Invoice and their
// Reverse Charges versions, each with a Credit Note tab), in the order the iCAFFE screens have them. A box is
// { key, label, type, options, required, max, dec, upper } - the shape the accounting masters use. The server runs the
// full checks on Save (purchase-entry/purchaseInvoiceRules.js); what is here is what the screen needs while typing.
import { CURRENCIES, INR, STATUSES, SUPPLY_STATES, num, round2 } from '../VoucherEntryParts/voucherEntryBoxes';

export const BILL = 'bill';
export const CREDIT_NOTE = 'cn';
export const SEZ_WITHOUT_PAYMENT = 'SEZ supplies without payment';
export const SEZ_TYPES = ['SEZ supplies with payment', SEZ_WITHOUT_PAYMENT];
export const CHARGE_BASES = ['Gross Weight', 'Chargeable Weight', 'CBM', 'Container', 'Packages'];
export const GST_KEYS = ['sgst', 'cgst', 'igst'];
const CATEGORIES = ['Company', 'Branch', 'Division'];
const CHARGE_KINDS = [{ value: 'Service', label: 'Service' }, { value: 'Other', label: 'Other Charge' }];
const PAY_REC = [{ value: 'Pay', label: 'Pay.' }, { value: 'Rec', label: 'Rec.' }];

export const PURCHASE_SCREENS = {
  trade: { title: 'Trade Invoice', isTrade: true, isRcm: false },
  nontrade: { title: 'Non Trade Invoice', isTrade: false, isRcm: false },
  tradercm: { title: 'Trade Invoice (Reverse Charges)', isTrade: true, isRcm: true },
  nontradercm: { title: 'Non Trade Invoice (Reverse Charges)', isTrade: false, isRcm: true },
};

// ---------------------------------------------------------------- the boxes

const PARTY_BOXES = [
  { key: 'partyLedgerId', label: 'Select Party', type: 'party', required: true },
  { key: 'address', label: 'Address', type: 'address', required: true },
  { key: 'partyGstin', label: 'Party GSTIN', type: 'shown' },
  { key: 'stateName', label: 'State Name', type: 'shown' },
  { key: 'stateCode', label: 'State Cd.', type: 'shown' },
];
const INVOICE_BOXES = [
  { key: 'invoiceNo', label: 'Invoice No', type: 'text', max: 16, required: true },
  { key: 'invoiceDate', label: 'Invoice Date', type: 'date', required: true },
];
const COST_CENTRE = { key: 'costCentreId', label: 'Cost Center', type: 'costcentre' };

/** The boxes of the bill as a whole: an invoice, or (kind 'cn') the Credit Note tab. */
export const headerBoxes = (screen, kind) => {
  const { isTrade } = PURCHASE_SCREENS[screen];
  if (kind !== CREDIT_NOTE) {
    return [
      { key: 'voucherNumber', label: 'Voucher No', type: 'shown' }, { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'branch', label: 'Branch', type: 'branch', required: true },
      ...PARTY_BOXES, ...INVOICE_BOXES, { key: 'dueDate', label: 'Due Date', type: 'date', required: true }, COST_CENTRE, { key: 'sez', label: 'SEZ', type: 'select', options: SEZ_TYPES },
    ];
  }
  return [
    { key: 'voucherNumber', label: 'Credit Note No', type: 'shown' }, { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'branch', label: 'Branch', type: 'branch', required: true },
    ...PARTY_BOXES.map((box) => (box.key === 'address' ? { ...box, label: 'Party Address' } : box)), ...INVOICE_BOXES,
    { key: 'isWithoutPrevious', label: 'Without Previous Invoice', type: 'bool' },
    { key: 'previousVoucherId', label: 'Previous Invoice No', type: 'previous', required: true }, { key: 'previousInvoiceDate', label: 'Previous Invoice Date', type: 'shown' },
    ...(isTrade ? [{ key: 'performaNo', label: 'Performa Invoice No', type: 'text', max: 20 }] : []), COST_CENTRE,
  ];
};

const AMOUNT_BOXES = [
  { key: 'quantity', label: 'Quantity', type: 'number', dec: [13, 4], required: true },
  { key: 'rate', label: 'Rate', type: 'number', dec: [11, 2], required: true },
  { key: 'amount', label: 'Amount', type: 'shown' },
];
const SUPPLY_BOX = { key: 'placeOfSupply', label: 'Place Of Supply', type: 'select', options: SUPPLY_STATES };
const SAC_BOX = { key: 'sac', label: 'SAC', type: 'text', max: 6, digits: true };

/** The boxes of one line, in their order. A Trade line is a charge against a docket; a Non Trade line is an account. */
export const lineBoxes = (screen, kind) => {
  if (!PURCHASE_SCREENS[screen].isTrade) {
    return [
      { key: 'itemName', label: 'Item', type: 'item' }, { key: 'ledgerId', label: 'Account Name', type: 'ledger', required: true }, SAC_BOX, ...AMOUNT_BOXES,
      { ...SUPPLY_BOX, label: 'Place of Supply' }, { key: 'docketNo', label: 'Docket No', type: 'text', max: 50 }, COST_CENTRE,
    ];
  }
  const isBill = kind !== CREDIT_NOTE;
  return [
    { key: 'chargeKind', label: 'Service / Other Charge', type: 'select', options: CHARGE_KINDS, required: true },
    ...(isBill ? [{ key: 'payRec', label: 'Pay. / Rec.', type: 'select', options: PAY_REC, required: true }] : []),
    { key: 'chargeName', label: 'Charge', type: 'charge', required: true }, SAC_BOX, SUPPLY_BOX, { key: 'unit', label: 'Unit', type: 'text', max: 6 },
    { key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, required: true }, { key: 'isFc', label: 'FC', type: 'bool' }, { key: 'exRate', label: 'Ex.Rate', type: 'number', dec: [12, 4] },
    ...AMOUNT_BOXES, { key: 'fcAmount', label: 'Amt. (FC)', type: 'shown' },
    ...(isBill ? [{ key: 'isHold', label: 'Hold Payment', type: 'bool' }] : []),
    { key: 'sgstAmount', label: 'SGST Amt', type: 'number', dec: [11, 2] }, { key: 'cgstAmount', label: 'CGST Amt', type: 'number', dec: [11, 2] }, { key: 'igstAmount', label: 'IGST Amt', type: 'number', dec: [11, 2] },
    ...(isBill ? [
      { key: 'isMaster', label: 'Master', type: 'bool' }, { key: 'isHbl', label: 'HBL', type: 'bool' }, { key: 'basis', label: 'Basis', type: 'select', options: CHARGE_BASES },
      { key: 'category', label: 'Category', type: 'select', options: CATEGORIES }, { key: 'brDiv', label: 'Br/Div', type: 'text', max: 30 },
    ] : []),
    { key: 'docketNo', label: 'Docket No', type: 'text', max: 50, required: true }, { key: 'narration', label: isBill ? 'Charge Narration' : 'Narration', type: 'text', max: 250, span: 2 }, COST_CENTRE,
  ];
};

/** The GST output accounts of a Non Trade line under reverse charge, beside the input ones. */
export const OUTPUT_BOXES = [
  { key: 'sgstOutLedgerId', label: 'SGST (Output)', type: 'ledger', head: 'sgst' }, { key: 'cgstOutLedgerId', label: 'CGST (Output)', type: 'ledger', head: 'cgst' },
  { key: 'igstOutLedgerId', label: 'IGST (Output)', type: 'ledger', head: 'igst' },
];
/** GST of a foreign-currency charge in that currency, shown when FC is ticked. */
export const FC_GST_BOXES = [
  { key: 'sgstFc', label: 'SGST Amt (FC)', type: 'shown' }, { key: 'cgstFc', label: 'CGST Amt (FC)', type: 'shown' }, { key: 'igstFc', label: 'IGST Amt (FC)', type: 'shown' },
];
/** TDS the vendor keeps back on what it owes us (a Rec. line of a Trade Invoice). */
export const RECEIVABLE_BOXES = [
  { key: 'ledgerId', label: 'TDS Receivable Account', type: 'ledger' }, { key: 'onAmount', label: 'TDS Receivable On Amt', type: 'number', dec: [14, 2] },
  { key: 'rate', label: 'TDS Receivable Rate', type: 'number', dec: [5, 2] }, { key: 'amount', label: 'TDS Receivable Amount', type: 'number', dec: [14, 2] },
];
export const TDS_BOXES = [
  { key: 'ledgerId', label: 'TDS Account', type: 'ledger' }, { key: 'onAmount', label: 'TDS On Amt', type: 'number', dec: [14, 2] },
  { key: 'rate', label: 'TDS Rate', type: 'number', dec: [5, 2] }, { key: 'amount', label: 'TDS Amount', type: 'number', dec: [14, 2] },
];
export const closingBoxes = (screen, kind) => [
  { key: 'narration', label: 'Narration', type: 'text', max: kind === CREDIT_NOTE && !PURCHASE_SCREENS[screen].isTrade ? 1000 : 250, required: true, span: 2 },
  { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 50 }, { key: 'verifiedDate', label: 'On Date', type: 'date' },
];
export const searchBoxes = (screen) => [
  { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' },
  { key: 'dc', label: 'Dr / Cr', type: 'select', options: ['Dr', 'Cr'] }, { key: 'dcAmount', label: 'Amount', type: 'number', dec: [13, 2] },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES },
  { key: 'billType', label: 'Bill Type', type: 'select', options: [{ value: BILL, label: PURCHASE_SCREENS[screen].isTrade ? 'Trade Invoice' : 'Non Trade Invoice' }, { value: CREDIT_NOTE, label: 'Credit Note' }] },
  ...(PURCHASE_SCREENS[screen].isTrade ? [] : [{ key: 'ledgerId', label: 'Account', type: 'ledger' }]),
  { key: 'invoiceNo', label: 'Invoice No', type: 'text', max: 16 }, { key: 'vno', label: 'Voucher No', type: 'text', max: 40 },
];

// ---------------------------------------------------------------- blank forms

export const blankTds = () => ({ ledgerId: '', onAmount: '', rate: '', amount: '' });
export const blankHeader = () => ({
  branch: '', date: '', partyLedgerId: '', address: '', partyGstin: '', stateName: '', stateCode: '', invoiceNo: '', invoiceDate: '', dueDate: '', costCentreId: '', sez: '', invoiceAmount: '',
  discount: '', tdsReceivable: blankTds(),
  isWithoutPrevious: '0', previousVoucherId: '', previousInvoiceNo: '', previousInvoiceDate: '', performaNo: '', tds: [blankTds(), blankTds()], hasTds2: '0', narration: '', verifiedBy: '', verifiedDate: '', isRoundOff: '0',
});
const GST_BLANKS = Object.fromEntries(GST_KEYS.flatMap((head) => [[head + 'Amount', ''], [head + 'LedgerId', ''], [head + 'Rate', ''], [head + 'OutLedgerId', '']]));
export const blankLine = (screen) => (PURCHASE_SCREENS[screen].isTrade
  ? { chargeKind: 'Service', payRec: 'Pay', chargeName: '', ledgerId: '', sac: '', placeOfSupply: '', unit: '', currency: INR, isFc: '0', exRate: '1', quantity: '1', rate: '', isHold: '0', gstRate: '', ...GST_BLANKS,
    isMaster: '0', isHbl: '0', basis: '', category: 'Company', brDiv: '', docketNo: '', narration: '', costCentreId: '' }
  : { itemName: '', ledgerId: '', sac: '', quantity: '1', rate: '', placeOfSupply: '', docketNo: '', costCentreId: '', ...GST_BLANKS });

// ---------------------------------------------------------------- sums

const isOn = (value) => Boolean(Number(value));
/** Amount of a line in rupees: Qty x Rate, times the Ex.Rate of a foreign-currency charge. */
export const lineAmount = (line) => round2(num(line.quantity) * num(line.rate) * (line.currency && line.currency !== INR ? num(line.exRate) : 1));
export const lineFcAmount = (line) => (line.currency && line.currency !== INR ? round2(num(line.quantity) * num(line.rate)) : 0);
const signOf = (line) => (line.payRec === 'Rec' ? -1 : 1);

/**
 * GST of a Trade Invoice line from the GST rate of its charge: IGST outside our own state (and for an SEZ supply with
 * payment), half each to CGST and SGST inside it; nothing for an unregistered vendor on the plain Trade Invoice or an
 * SEZ supply without payment.
 */
export function tradeGstOf({ amount, gstRate, isRcm, isUnregistered, sez, partyStateCode, ownStateCode }) {
  const nothing = { sgstAmount: '', cgstAmount: '', igstAmount: '' };
  if ((isUnregistered && !isRcm) || sez === SEZ_WITHOUT_PAYMENT) return nothing;
  const gst = round2(num(amount) * num(gstRate) / 100);
  if (!gst) return nothing;
  const isOtherState = Boolean(sez) || (Boolean(partyStateCode) && Boolean(ownStateCode) && String(partyStateCode) !== String(ownStateCode));
  if (isOtherState) return { ...nothing, igstAmount: String(gst) };
  const half = round2(gst / 2);
  return { sgstAmount: String(round2(gst - half)), cgstAmount: String(half), igstAmount: '' };
}

/**
 * SGST / CGST / IGST, Total, the TDS, Round off Amt and Grand Total. Under reverse charge the Total is without GST.
 * Grand Total = Total - Discount - TDS - 2nd TDS + TDS Receivable. When every charge is in one foreign currency the
 * Total and Grand Total are given in that currency too (at the rate the charges work out to).
 */
export function purchaseTotalsOf(screen, header, lines) {
  const sumOf = (amountOf) => round2(lines.reduce((total, line) => total + signOf(line) * num(amountOf(line)), 0));
  const taxable = sumOf(lineAmount);
  const [sgst, cgst, igst] = GST_KEYS.map((head) => sumOf((line) => line[head + 'Amount']));
  const gst = round2(sgst + cgst + igst);
  const total = PURCHASE_SCREENS[screen].isRcm ? taxable : round2(taxable + gst);
  const tds1 = round2(header.tds[0].amount);
  const tds2 = isOn(header.hasTds2) ? round2(header.tds[1].amount) : 0;
  const discount = round2(header.discount);
  const tdsReceivable = round2(header.tdsReceivable && header.tdsReceivable.amount);
  const beforeRounding = round2(total - discount - tds1 - tds2 + tdsReceivable);
  const grandTotal = isOn(header.isRoundOff) ? Math.round(beforeRounding) : beforeRounding;
  const currencies = [...new Set(lines.map((line) => line.currency || INR))];
  const taxableFc = currencies.length === 1 && currencies[0] !== INR ? sumOf(lineFcAmount) : 0;
  const fc = taxableFc && taxable ? { currency: currencies[0], total: round2(total * taxableFc / taxable), grandTotal: round2(grandTotal * taxableFc / taxable) } : null;
  return { taxable, sgst, cgst, igst, gst, total, tds1, tds2, discount, tdsReceivable, roundOff: round2(grandTotal - beforeRounding), grandTotal, fc };
}

/** An amount of a foreign-currency line in that currency: rupees / Ex.Rate. */
export const inFc = (line, rupees) => (line.currency && line.currency !== INR && num(line.exRate) > 0 && num(rupees) ? round2(num(rupees) / num(line.exRate)) : 0);

/** What stops Add, in the order of the boxes; nothing when the line can go in the grid. */
export function purchaseLineProblem(screen, line) {
  const { isTrade, isRcm } = PURCHASE_SCREENS[screen];
  if (isTrade) {
    if (!String(line.chargeName || '').trim()) return 'Select Charge';
    if (!line.ledgerId) return 'Charge ' + line.chargeName + ' has no Expense Head - pick it from the list, or set the head in GST Charges';
    if (line.currency !== INR && !(num(line.exRate) > 0)) return 'Ex.Rate cannot be 0';
  } else if (!line.ledgerId) {
    return 'Select Account Name';
  }
  if (!(num(line.quantity) > 0)) return 'Enter Quantity';
  if (!(num(line.rate) > 0)) return 'Enter Rate';
  if (isTrade) {
    if (isOn(line.isMaster) && !line.basis) return 'Select Basis';
    if (!String(line.docketNo || '').trim()) return 'Select Docket No';
    return null;
  }
  for (const head of GST_KEYS) {
    if (!(num(line[head + 'Amount']) > 0)) continue;
    if (!line[head + 'LedgerId']) return 'Select ' + head.toUpperCase() + ' (Input) Account';
    if (isRcm && !line[head + 'OutLedgerId']) return 'Select ' + head.toUpperCase() + ' (Output) Account';
  }
  return null;
}

/** TDS Amount of a TDS row: On Amt x Rate / 100, to the rupee. */
export const tdsAmountOf = (tds) => (num(tds.onAmount) && num(tds.rate) ? String(Math.round(num(tds.onAmount) * num(tds.rate) / 100)) : '');
