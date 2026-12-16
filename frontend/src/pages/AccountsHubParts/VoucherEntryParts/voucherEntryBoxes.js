// The boxes, lists and screen-side sums of the Receipt, Payment and Journal Voucher screens, in the order the iCAFFE
// screens have them. A box is { key, label, type, options, required, max (length), dec [digits, decimals], upper } -
// the same shape the accounting masters use; `of` says whether it belongs to the voucher ('header') or to the account
// line being typed ('line'). The server runs the full checks on Save (voucher-entry/*Rules.js); what is here is what
// the screen needs while typing: the lists, the totals and the checks of Add.
import { STATES } from '../MastersDeskParts/mastersData';

export const AGAINST_REF = 'Against Ref.';
export const INR = 'INR';
export const BOOK_GROUPS = 'Bank Accounts,Cash-in-Hand,Bank OD A/c';
export const DIVISIONS = [['AE', 'Export Air'], ['AI', 'Import Air'], ['SE', 'Export Sea'], ['SI', 'Import Sea']];
export const CURRENCIES = [INR, 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CNY', 'AUD', 'CAD', 'CHF', 'HKD', 'SAR'];
export const STATUSES = ['Approved', 'Pending', 'Rejected'];
export const GST_HEADS = [['sgst', 'SGST'], ['cgst', 'CGST'], ['igst', 'IGST']];
// Place of Supply: the GST state code with the state's name
export const SUPPLY_STATES = STATES.map(([code, name]) => ({ value: code + ' - ' + name, label: code + ' - ' + name }));
const PAISA = 0.005;

export const num = (value) => {
  const parsed = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
export const round2 = (value) => Math.round(num(value) * 100) / 100;
export const sumOf = (list, amountOf) => round2((list || []).reduce((total, item) => total + num(amountOf(item)), 0));
const isOn = (value) => Boolean(Number(value));
const head = (boxes) => boxes.map((box) => ({ ...box, of: 'header' }));
const line = (boxes) => boxes.map((box) => ({ ...box, of: 'line' }));

// ---------------------------------------------------------------- Receipt and Payment

const VOUCHER_BOXES = head([
  { key: 'branch', label: 'Branch', type: 'branch', required: true },
  { key: 'voucherNumber', label: 'Voucher No', type: 'shown' },
  { key: 'date', label: 'Date', type: 'date', required: true },
  { key: 'costCentreId', label: 'Cost Center', type: 'costcentre' },
]);
const bookBoxes = (side) => head([
  { key: 'bookLedgerId', label: 'Cash/Bank Book (' + side + '.)', type: 'book', required: true },
  { key: 'bookBalance', label: 'Current Balance', type: 'shown' },
]);
const accountBoxes = (side) => line([
  { key: 'ledgerId', label: 'Account (' + side + '.)', type: 'ledger', required: true },
  { key: 'gstin', label: 'GSTIN', type: 'gstin' },
  { key: 'state', label: 'State', type: 'shown' },
]);
const chequeBoxes = (payBy) => head([
  { key: 'payBy', label: 'Payment By', type: 'select', options: payBy },
  { key: 'chqNo', label: 'CHQ/DD No', type: 'text', max: 25 },
  { key: 'chqDate', label: 'CHQ/DD Date', type: 'date' },
  { key: 'invoiceAmount', label: 'Invoice Amount', type: 'number', dec: [18, 3] },
]);
const referenceBoxes = (types) => line([
  { key: 'referenceType', label: 'Reference type', type: 'select', options: types, required: true },
  { key: 'docketNo', label: 'Docket No', type: 'text', max: 50 },
]);
const TDS_BOXES = line([
  { key: 'tdsRate', label: 'TDS Rate', type: 'number', dec: [5, 2] },
  { key: 'tdsLedgerId', label: 'TDS Account', type: 'ledger' },
  { key: 'tdsParty', label: 'TDS Party', type: 'text', max: 100 },
  { key: 'tdsAmount', label: 'TDS Amt', type: 'number', dec: [12, 2] },
  { key: 'isMultiTds', label: 'Multiple TDS', type: 'bool' },
]);
const CHARGE_BOXES = [
  ...line([
    { key: 'bankCharge', label: 'Bank Charge', type: 'number', dec: [12, 2] },
    { key: 'bankChargeLedgerId', label: 'Bank Charge A/C', type: 'ledger' },
  ]),
  ...head([
    { key: 'bankName', label: 'Bank Name', type: 'text', max: 50 },
    { key: 'shipperName', label: 'Shipper Name', type: 'text', max: 100 },
  ]),
];
const CLOSING_BOXES = head([
  { key: 'narration', label: 'Narration', type: 'text', max: 500, required: true, span: 2 },
  { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 15 },
  { key: 'verifiedDate', label: 'Verified Date', type: 'date' },
]);
const AMOUNT_BOX = { key: 'amount', label: 'Amount', type: 'number', dec: [13, 2], required: true, of: 'line' };
const searchBoxes = (extra) => [
  { key: 'dateBasis', label: 'Date', type: 'select', options: [{ value: 'voucher', label: 'Voucher Date' }, { value: 'chq', label: 'Chq-DD Date' }], required: true },
  { key: 'from', label: 'From', type: 'date' },
  { key: 'to', label: 'To', type: 'date' },
  { key: 'scope', label: 'Search In', type: 'select', options: [{ value: 'company', label: 'Company' }, { value: 'branch', label: 'Branch' }, { value: 'division', label: 'Division' }], required: true },
  { key: 'branch', label: 'Branch', type: 'branch' },
  { key: 'ledgerId', label: 'Account Name', type: 'ledger' },
  { key: 'voucherType', label: 'Voucher Type', type: 'select', options: ['Bank', 'Cash'] },
  { key: 'fyId', label: 'Financial Year', type: 'year' },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES },
  { key: 'vno', label: 'Voucher No', type: 'text', max: 40 },
  { key: 'bookLedgerId', label: 'Book', type: 'book' },
  { key: 'amount', label: 'Amount', type: 'number', dec: [13, 2] },
  { key: 'chqNo', label: 'Chq/DD No', type: 'text', max: 25 },
  { key: 'billNo', label: 'Bill No', type: 'text', max: 40 },
  { key: 'narration', label: 'Narration', type: 'text', max: 100 },
  ...extra,
];

const RECEIPT_TYPES = ['None', 'On Account', AGAINST_REF, 'Advance'];
const PAYMENT_TYPES = ['None', 'On Account', AGAINST_REF, 'Advance', 'TDS Payable', 'Excess Return'];

export const CASH_SCREENS = {
  receipt: {
    title: 'Receipt Voucher', partySide: 'Cr', bookSide: 'Dr', pending: 'receivable', balanceLabel: 'Receipt Balance', referenceTypes: RECEIPT_TYPES,
    boxes: [
      ...VOUCHER_BOXES, ...bookBoxes('Dr'), { key: 'referenceNo', label: 'Reference No', type: 'text', max: 50, of: 'header' },
      ...accountBoxes('Cr'),
      ...line([
        { key: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, required: true },
        { key: 'exRate', label: 'Ex. Rate', type: 'number', dec: [12, 2] },
        { key: 'fcAmount', label: 'FC Amt', type: 'number', dec: [18, 2] },
      ]),
      AMOUNT_BOX, ...chequeBoxes(['NEFT', 'CHQ-DD']), ...referenceBoxes(RECEIPT_TYPES), ...TDS_BOXES, ...CHARGE_BOXES,
    ],
    closing: CLOSING_BOXES,
    search: searchBoxes([]),
  },
  payment: {
    title: 'Payment Voucher', partySide: 'Dr', bookSide: 'Cr', pending: 'payable', balanceLabel: 'Payment Balance', referenceTypes: PAYMENT_TYPES,
    boxes: [
      ...VOUCHER_BOXES, ...bookBoxes('Cr'),
      ...head([
        { key: 'bankGstin', label: 'Bank GSTIN', type: 'text', max: 15, upper: true },
        { key: 'referenceNo', label: 'Reference No', type: 'text', max: 50 },
        { key: 'payTo', label: 'Pay To', type: 'text', max: 50 },
      ]),
      ...accountBoxes('Dr'), AMOUNT_BOX, ...chequeBoxes(['NEFT', 'CHQ-DD', 'PDC', 'Online']), ...referenceBoxes(PAYMENT_TYPES),
      { key: 'tdsOnAmount', label: 'TDS On Amt.', type: 'number', dec: [13, 2], of: 'line' }, ...TDS_BOXES, ...CHARGE_BOXES,
    ],
    closing: CLOSING_BOXES,
    search: searchBoxes([{ key: 'pdc', label: 'PDC', type: 'bool' }]),
  },
};

export const blankCashHeader = () => ({
  branch: '', date: '', costCentreId: '', bookLedgerId: '', referenceNo: '', payBy: 'NEFT', chqNo: '', chqDate: '', invoiceAmount: '', bankName: '', shipperName: '',
  narration: '', verifiedBy: '', verifiedDate: '', payTo: '', bankGstin: '',
});
export const blankCashLine = () => ({
  ledgerId: '', gstin: '', state: '', currency: INR, exRate: '', fcAmount: '', amount: '', referenceType: 'None', docketNo: '', tdsOnAmount: '', tdsSection: '', tdsRate: '',
  tdsLedgerId: '', tdsParty: '', tdsAmount: '', isMultiTds: 0, tdsRows: [], bankCharge: '', bankChargeLedgerId: '', bills: [], advanceGst: {}, challan: {}, bankBill: {},
  docketSplit: [], branchSplit: [], fixedDeposit: {},
});

// the windows of an account line: the grids are rows of boxes, the others a handful of boxes
export const TDS_ROWS = { key: 'tdsRows', label: 'Multiple TDS', type: 'rows', cols: [{ key: 'ledgerId', label: 'TDS Account', type: 'ledger', required: true }, { key: 'amount', label: 'Amount', type: 'number', dec: [12, 2], required: true }] };
export const DOCKET_SPLIT = { key: 'docketSplit', label: 'Docket-wise', type: 'rows', cols: [{ key: 'docketNo', label: 'Docket', type: 'text', max: 50, required: true }, { key: 'amount', label: 'Amount', type: 'number', dec: [10, 2], required: true }] };
export const branchSplitOf = (branches) => ({
  key: 'branchSplit', label: 'Branch-wise', type: 'rows',
  cols: [{ key: 'branchCode', label: 'Branch', type: 'select', options: branches.map((branch) => ({ value: branch.code, label: branch.name || branch.code })), required: true }, { key: 'amount', label: 'Amount', type: 'number', dec: [10, 2], required: true }],
});
export const CHALLAN_BOXES = [
  { key: 'tdsSection', label: 'TDS Section', type: 'text', max: 20, upper: true },
  { key: 'challanNo', label: 'Challan No', type: 'text', max: 10 },
  { key: 'challanDate', label: 'Challan Date', type: 'date' },
  { key: 'bsrCode', label: 'BSR Code', type: 'text', max: 10 },
];
export const BANK_BILL_BOXES = [
  { key: 'billNo', label: 'Bill No', type: 'text', max: 30 },
  { key: 'billDate', label: 'Bill Date', type: 'date' },
  { key: 'placeOfSupply', label: 'Place of Supply', type: 'select', options: SUPPLY_STATES },
  { key: 'sac', label: 'SAC', type: 'text', max: 6, digits: true },
];
export const FIXED_DEPOSIT_BOXES = [
  { key: 'fdNo', label: 'FD No', type: 'text', max: 50 },
  { key: 'fdDate', label: 'FD Date', type: 'date' },
  { key: 'fdAmount', label: 'FD Amount', type: 'number', dec: [15, 2] },
  { key: 'fdRate', label: 'FD Rate %', type: 'number', dec: [5, 2] },
  { key: 'maturityAmount', label: 'Maturity Amt', type: 'number', dec: [15, 2] },
  { key: 'maturityDate', label: 'Maturity Dt', type: 'date' },
  { key: 'autoRenewal', label: 'Auto Renewal', type: 'select', options: ['Y', 'N'], def: 'Y' },
  { key: 'anyBg', label: 'Any BG', type: 'select', options: ['Y', 'N'], def: 'N' },
  { key: 'bgAmount', label: 'BG Amount', type: 'number', dec: [15, 2] },
  { key: 'bgExpiryDate', label: 'BG Expiry Dt', type: 'date' },
  { key: 'bgParty', label: 'BG Party', type: 'text', max: 50 },
  { key: 'bgReference', label: 'BG Reference', type: 'text', max: 50 },
];

/** The TDS of a line: the one amount, or the rows of "multiple TDS". */
export const tdsOf = (entry) => (isOn(entry.isMultiTds) ? sumOf(entry.tdsRows, (row) => row.amount) : round2(entry.tdsAmount));
const billsOf = (entry) => (entry.referenceType === AGAINST_REF ? (entry.bills || []).filter((bill) => num(bill.paidAmount) > 0 || num(bill.tds) > 0) : []);
const gstOf = (block) => sumOf(GST_HEADS, ([key]) => (block || {})[key + 'Amount']);
/** What a bill is short by when Short Amt is ticked: |Due - (Paid + TDS)|. */
export const shortOf = (bill) => (isOn(bill.isShort) ? round2(Math.abs(num(bill.dueAmount) - num(bill.paidAmount) - num(bill.tds))) : 0);
/** The rupee amount of a line: FC Amt x Ex. Rate when it is in another currency. */
export const amountOf = (entry) => (entry.currency && entry.currency !== INR ? round2(num(entry.fcAmount) * num(entry.exRate)) : round2(entry.amount));

/** Book Total, Total TDS, Total Paid, TDS Balance and Receipt / Payment Balance. */
export function cashTotalsOf(screen, entries) {
  const amount = sumOf(entries, amountOf);
  const charges = sumOf(entries, (entry) => entry.bankCharge);
  const totalTds = sumOf(entries, tdsOf);
  const bills = entries.flatMap(billsOf);
  const totalPaid = sumOf(bills, (bill) => bill.paidAmount);
  return {
    bookTotal: screen === 'receipt' ? round2(amount - charges) : round2(amount + charges + sumOf(entries, (entry) => gstOf(entry.bankBill))),
    totalTds, totalPaid, tdsBalance: round2(totalTds - sumOf(bills, (bill) => bill.tds)), balance: round2(amount - totalPaid),
  };
}

function billsProblem(screen, entry) {
  const bills = billsOf(entry);
  if (!bills.length) return 'Fetch Due Bills and enter the Paid Amt of the bills';
  for (const bill of bills) {
    const name = bill.billNo || 'this bill';
    if (isOn(bill.isShort) && isOn(bill.isExcess)) return 'Short Amt and Excess Payment cannot both be ticked (bill ' + name + ')';
    if (num(bill.paidAmount) + num(bill.tds) - num(bill.dueAmount) > PAISA && !isOn(bill.isExcess)) return 'Paid Amt cannot be more than Due Amt (bill ' + name + ')';
  }
  const tds = tdsOf(entry);
  const billTds = sumOf(bills, (bill) => bill.tds);
  if (sumOf(bills, (bill) => bill.paidAmount) - amountOf(entry) > PAISA) return 'Total of the bills cannot be more than the Amount';
  if (billTds - tds > PAISA) return 'TDS of the bills cannot be more than the TDS Amt';
  if (screen === 'payment' && Math.abs(tds - billTds) > PAISA) return 'TDS Balance should be zero';
  return '';
}

/** The first thing that stops Add, in the order of the boxes (the same words the server uses on Save). */
export function cashLineProblem(screen, entry) {
  if (!entry.ledgerId) return 'Select Account';
  if (entry.currency && entry.currency !== INR && !(num(entry.exRate) > 0)) return 'Ex. Rate cannot be 0';
  const amount = amountOf(entry);
  if (!(amount > 0)) return 'Enter Amount';
  const tds = tdsOf(entry);
  if (isOn(entry.isMultiTds) ? (entry.tdsRows || []).some((row) => num(row.amount) > 0 && !row.ledgerId) : tds > 0 && !entry.tdsLedgerId) return 'Select TDS Account';
  if (tds > 0 && tds >= amount) return 'TDS Amt should be less than Amount';
  if (num(entry.bankCharge) > 0 && !entry.bankChargeLedgerId) return 'Select Bank Charge A/C';
  if (screen === 'receipt' && tds > 0 && entry.referenceType === 'On Account') return 'TDS not attached with on account voucher';
  if (entry.referenceType === AGAINST_REF) {
    const problem = billsProblem(screen, entry);
    if (problem) return problem;
  }
  for (const block of [entry.advanceGst, entry.bankBill]) {
    const missing = GST_HEADS.find(([key]) => num((block || {})[key + 'Amount']) > 0 && !block[key + 'LedgerId']);
    if (missing) return 'Select ' + missing[1] + ' Account';
  }
  if (gstOf(entry.bankBill) > 0 && !entry.bankBill.placeOfSupply) return 'Select Place of Supply';
  for (const [rows, name] of [[entry.docketSplit, 'Docket-wise'], [entry.branchSplit, 'Branch-wise']]) {
    const used = (rows || []).filter((row) => num(row.amount) > 0);
    if (used.length && Math.abs(sumOf(used, (row) => row.amount) - amount) > PAISA) return name + ' amounts should add up to the Amount';
  }
  return '';
}

// ---------------------------------------------------------------- Journal

export const JOURNAL_REFERENCE_TYPES = ['None', 'On Account', 'Advance', AGAINST_REF, 'New Ref.'];
export const JOURNAL_PRINT_OPTIONS = ['Ledger Printer', 'Dot Matrix', 'CR-DR Note'];
const YES_NO = [{ value: '1', label: 'YES' }, { value: '0', label: 'NO' }];
export const needsReference = (entry) => [AGAINST_REF, 'New Ref.'].includes(entry.referenceType);

export const JOURNAL_SCREEN = {
  title: 'Journal Voucher',
  search: [
    { key: 'branch', label: 'Branch', type: 'branch' },
    { key: 'referenceNo', label: 'Reference No', type: 'text', max: 50 },
    { key: 'ledgerId', label: 'Account Name', type: 'ledger' },
    { key: 'status', label: 'Status', type: 'select', options: STATUSES },
    { key: 'dc', label: 'Dr / Cr', type: 'select', options: ['Dr', 'Cr'] },
    { key: 'dcAmount', label: 'Amount', type: 'number', dec: [16, 2] },
    { key: 'from', label: 'From Date', type: 'date' },
    { key: 'to', label: 'To Date', type: 'date' },
    { key: 'vno', label: 'Voucher No', type: 'text', max: 40 },
    { key: 'narration', label: 'Narration', type: 'text', max: 100 },
  ],
  header: [
    { key: 'branch', label: 'Branch', type: 'branch', required: true },
    { key: 'voucherNumber', label: 'Voucher No', type: 'shown' },
    { key: 'date', label: 'Date', type: 'date', required: true },
    { key: 'currency', label: 'Curr', type: 'select', options: CURRENCIES, required: true },
    { key: 'exRate', label: 'Ex. Rate', type: 'number', dec: [12, 6] },
  ],
  line: [
    { key: 'ledgerId', label: 'PARTY', type: 'ledger', required: true, span: 2 },
    { key: 'amount', label: 'Amount (FC)', type: 'number', dec: [16, 3], required: true },
    { key: 'rupees', label: 'Amount', type: 'shown' },
    { key: 'dc', label: 'DR / CR', type: 'select', options: ['Dr', 'Cr'], required: true },
    { key: 'referenceType', label: 'Reference type', type: 'select', options: JOURNAL_REFERENCE_TYPES, required: true },
    { key: 'referenceNo', label: 'Reference No', type: 'reference', max: 50 },
    { key: 'billDate', label: 'Bill Date', type: 'date' },
    { key: 'billAmount', label: 'Bill Amt', type: 'number', dec: [12, 2] },
    { key: 'isTds', label: 'TDS applicable', type: 'select', options: YES_NO, required: true },
    { key: 'isGst', label: 'GST applicable', type: 'select', options: YES_NO, required: true },
    { key: 'docketNo', label: 'Docket No', type: 'text', max: 50 },
    { key: 'costCentreId', label: 'Cost Center', type: 'costcentre' },
    { key: 'address', label: 'Address', type: 'address' },
    { key: 'narration', label: 'Narration', type: 'text', max: 140, span: 2 },
  ],
  tds: [
    { key: 'tdsPartyName', label: 'TDS Party Name', type: 'text', max: 100, required: true },
    { key: 'tdsPartyAddress', label: 'TDS Party Address', type: 'text', max: 250 },
    { key: 'tdsRate', label: 'TDS Rate', type: 'number', dec: [5, 2] },
    { key: 'tdsOn', label: 'TDS On', type: 'number', dec: [13, 2] },
  ],
  gst: [
    { key: 'gstin', label: 'GSTIN', type: 'text', max: 15, upper: true },
    { key: 'stateCode', label: 'State code', type: 'shown' },
    { key: 'sac', label: 'SAC', type: 'text', max: 11 },
  ],
  closing: [
    { key: 'narration', label: 'Narration', type: 'text', max: 500, required: true, span: 2 },
    { key: 'printOption', label: 'Print', type: 'select', options: JOURNAL_PRINT_OPTIONS, required: true },
  ],
};

export const blankJournalHeader = () => ({ branch: '', date: '', currency: INR, exRate: '1', narration: '', printOption: JOURNAL_PRINT_OPTIONS[0] });
export const blankJournalLine = () => ({
  ledgerId: '', amount: '', dc: 'Dr', referenceType: 'None', referenceNo: '', againstVoucherId: '', billDate: '', billAmount: '', isTds: '0', tdsPartyName: '', tdsPartyAddress: '',
  tdsRate: '', tdsOn: '', isGst: '0', gstin: '', sac: '', docketNo: '', costCentreId: '', address: '', narration: '',
  ...Object.fromEntries(GST_HEADS.flatMap(([key]) => [[key + 'LedgerId', ''], [key + 'Rate', ''], [key + 'Amount', '']])),
});

const journalGst = (entry) => (isOn(entry.isGst) ? gstOf(entry) : 0);
const rupeesOf = (header, amount) => round2(num(amount) * (header.currency === INR ? 1 : num(header.exRate)));
export const journalRupees = (header, entry) => rupeesOf(header, num(entry.amount) + journalGst(entry));
/** Dr. total and Cr. total in rupees, the GST of a line on the line's own side. */
export const journalTotalsOf = (header, entries) => ({
  dr: sumOf(entries.filter((entry) => entry.dc === 'Dr'), (entry) => journalRupees(header, entry)),
  cr: sumOf(entries.filter((entry) => entry.dc === 'Cr'), (entry) => journalRupees(header, entry)),
});

/** The first thing that stops Add / Submit of a journal line, in the order of the boxes. */
export function journalLineProblem(entry) {
  if (!entry.ledgerId) return 'Select PARTY';
  if (!(num(entry.amount) > 0)) return 'Enter Amount';
  if (needsReference(entry) && !String(entry.referenceNo || '').trim()) return 'Enter Reference No';
  if (isOn(entry.isTds) && !String(entry.tdsPartyName || '').trim()) return 'Enter TDS Party Name';
  if (isOn(entry.isGst)) {
    if (entry.gstin && String(entry.gstin).length !== 15) return 'GSTIN should be 15 characters';
    const missing = GST_HEADS.find(([key]) => num(entry[key + 'Amount']) > 0 && !entry[key + 'LedgerId']);
    if (missing) return 'Select ' + missing[1] + ' Account';
    if (!(journalGst(entry) > 0)) return 'GST applicable: enter the GST amount';
  }
  return '';
}

// ---------------------------------------------------------------- shared

/** "DEL|AE" of the Branch box (a branch with its division) as the two the server keeps. */
export const branchParts = (value) => {
  const [branchCode = '', division = ''] = String(value || '').split('|');
  return { branchCode, division };
};
export const branchValue = (branchCode, division) => (branchCode && division ? branchCode + '|' + division : '');
export const branchChoices = (branches) => branches.flatMap((branch) => DIVISIONS.map(([code, name]) => ({ id: branch.code + '|' + code, name: [branch.code, branch.name, name].filter(Boolean).join(' - ') })));
