// The boxes and screen-side sums of CSR Posting in the order of the iCAFFE page: party type, month and fortnight;
// the party with its address and invoice no; the amount lines, each with its account beside it; TDS Party, Posting
// Date and Due to Airline. The server runs the full checks (hub/csr-posting/csrPostingRules.js).
import { num, round2 } from '../VoucherEntryParts/voucherEntryBoxes';

export const PARTY_TYPES = ['Airline', 'IATA Agent'];
// a financial year runs April to March
export const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
export const FORTNIGHTS = ['1st Fortnight', '2nd Fortnight'];
const FIRST_MONTH = 4;
const MONTHS_IN_YEAR = 12;

/**
 * The fortnight as the server names it ('2026-11-1'), from the month and fortnight picked and the first day of the
 * financial year of the top bar; '' until both are picked. January to March fall in the next calendar year.
 */
export const periodOf = (month, fortnight, yearStart) => {
  const monthIndex = MONTHS.indexOf(month);
  const half = FORTNIGHTS.indexOf(fortnight);
  if (monthIndex < 0 || half < 0) return '';
  const monthNumber = ((monthIndex + FIRST_MONTH - 1) % MONTHS_IN_YEAR) + 1;
  const year = Number(String(yearStart).slice(0, 4)) + (monthNumber < FIRST_MONTH ? 1 : 0);
  return year + '-' + String(monthNumber).padStart(2, '0') + '-' + (half + 1);
};

export const TOP_BOXES = [
  { key: 'partyType', label: 'Party Type', type: 'select', options: PARTY_TYPES, required: true }, { key: 'month', label: 'For Month', type: 'select', options: MONTHS, required: true },
  { key: 'fortnight', label: 'Fortnight', type: 'select', options: FORTNIGHTS, required: true }, { key: 'branch', label: 'Branch', type: 'branch', required: true },
];
export const PARTY_BOXES = [
  { key: 'partyLedgerId', label: 'Party Account', type: 'ledger', required: true }, { key: 'address', label: 'Party Address', type: 'address', span: 2 },
  { key: 'partyGstin', label: 'GSTN', type: 'shown' }, { key: 'stateName', label: 'State Name', type: 'shown' }, { key: 'stateCode', label: 'State Code', type: 'shown' },
  { key: 'partyInvoiceNo', label: 'Party Invoice No', type: 'text', max: 50 },
];
const amount = (key, label) => ({ key, label, type: 'number', dec: [12, 2] });
const account = (key, label, required) => ({ key, label, type: 'ledger', required });
export const AMOUNT_BOXES = [
  { key: 'totalPrepaid', label: 'Total Prepaid Rs.', type: 'shown' }, account('prepaidLedgerId', 'Total Prepaid Account', true),
  amount('dueAgentCc', 'Less Due Agent (CC) Rs.'), account('dueAgentLedgerId', 'Due Agent (CC) Account'),
  amount('freightDifference', 'Less Freight Difference Of Rs.'), account('freightDifferenceLedgerId', 'Freight Difference Account'),
];
const tdsBoxes = (tick, label, stem) => [
  { key: tick, label, type: 'bool' }, amount(stem + 'On', label.replace(/^(Add|Less) /, '') + ' On Amount'), { key: stem + 'Rate', label: 'Rate %', type: 'number', dec: [5, 2] },
  { key: stem + 'Amount', label: 'TDS Amount', type: 'shown' }, account(stem + 'LedgerId', label.replace(/^(Add|Less) /, '') + ' Account'),
];
export const TDS_COMM_BOXES = tdsBoxes('isTdsOnComm', 'Add TDS On Comm.', 'tdsComm');
export const TDS_CONTRACT_BOXES = tdsBoxes('isTdsOnContract', 'Less TDS On Contract', 'tdsContract');
// the GST boxes of a block: igstAmount / igstLedgerId on the airline's bill, daIgstAmount / daIgstLedgerId on the due-agent charges
const gstKey = (prefix, head, part) => (prefix ? prefix + head : head.charAt(0).toLowerCase() + head.slice(1)) + part;
const GST_HEADS = ['Igst', 'Sgst', 'Cgst'];
const gstBoxes = (tick, label, prefix) => [
  { key: tick, label, type: 'bool' },
  ...GST_HEADS.flatMap((head) => [amount(gstKey(prefix, head, 'Amount'), head.toUpperCase() + ' Rs.'), account(gstKey(prefix, head, 'LedgerId'), head.toUpperCase() + ' Account')]),
];
export const GST_BOXES = gstBoxes('isGst', 'Add GST', '');
export const GST_DUE_AGENT_BOXES = gstBoxes('isGstOnDueAgent', 'Add GST On Due Agent Rs.', 'da');
export const CLOSING_BOXES = [
  { key: 'tdsParty', label: 'TDS Party', type: 'tdsparty', max: 100 }, { key: 'postingDate', label: 'Posting Date', type: 'date', required: true }, { key: 'dueToAirline', label: 'Due to Airline', type: 'shown' },
];
/** The tick an amount or rate box belongs to: it is locked until the tick is on. The accounts beside the lines stay open. */
export const TICK_OF = Object.fromEntries([TDS_COMM_BOXES, TDS_CONTRACT_BOXES, GST_BOXES, GST_DUE_AGENT_BOXES].flatMap((boxes) => boxes.slice(1).filter((box) => box.type !== 'ledger').map((box) => [box.key, boxes[0].key])));
export const ACCOUNT_KEYS = [AMOUNT_BOXES, TDS_COMM_BOXES, TDS_CONTRACT_BOXES, GST_BOXES, GST_DUE_AGENT_BOXES].flat().filter((box) => box.type === 'ledger').map((box) => box.key);

export const blankTop = () => ({ partyType: '', month: '', fortnight: '', branch: '' });
export const blankHeader = () => ({
  partyLedgerId: '', address: '', partyGstin: '', stateName: '', stateCode: '', partyInvoiceNo: '', dueAgentCc: '', freightDifference: '',
  isTdsOnComm: 0, tdsCommOn: '', tdsCommRate: '', isTdsOnContract: 0, tdsContractOn: '', tdsContractRate: '', isGst: 0, isGstOnDueAgent: 0,
  ...Object.fromEntries(['', 'da'].flatMap((prefix) => GST_HEADS.map((head) => [gstKey(prefix, head, 'Amount'), '']))), ...Object.fromEntries(ACCOUNT_KEYS.map((key) => [key, ''])),
  tdsParty: '', postingDate: '',
});

const isOn = (value) => Boolean(Number(value));
const sumOfHeads = (header, prefix) => round2(GST_HEADS.reduce((total, head) => total + num(header[gstKey(prefix, head, 'Amount')]), 0));

/**
 * The locked sums of the screen, worked out on every keystroke as on iCAFFE (both TDS amounts to the rupee):
 * Due to Airline = Total Prepaid - Due Agent (CC) - Freight Difference + TDS On Comm. - TDS On Contract + GST + GST On Due Agent.
 * The GST on the freight counts with or without its tick (the tick only opens its boxes); the GST on the due-agent
 * charges counts when it is ticked.
 */
export function csrTotalsOf(header, totalPrepaid) {
  const tdsComm = isOn(header.isTdsOnComm) ? Math.round((num(header.tdsCommOn) * num(header.tdsCommRate)) / 100) : 0;
  const tdsContract = isOn(header.isTdsOnContract) ? Math.round((num(header.tdsContractOn) * num(header.tdsContractRate)) / 100) : 0;
  const gst = sumOfHeads(header, '');
  const gstOnDueAgent = isOn(header.isGstOnDueAgent) ? sumOfHeads(header, 'da') : 0;
  const prepaid = round2(num(totalPrepaid));
  return { totalPrepaid: prepaid, tdsComm, tdsContract, gst, gstOnDueAgent, dueToAirline: round2(prepaid - num(header.dueAgentCc) - num(header.freightDifference) + tdsComm - tdsContract + gst + gstOnDueAgent) };
}

const HALF = 2;
const asAmount = (value) => (value ? value.toFixed(2) : '');
/**
 * The GST on the freight as iCAFFE works it out by itself: the rate of the freight charge on (Total Prepaid - Freight
 * Difference) - IGST for a party of another state, else half each as SGST and CGST.
 */
export function freightGstOf(totalPrepaid, freightDifference, rate, isOtherState) {
  const tax = round2(((num(totalPrepaid) - num(freightDifference)) * num(rate)) / 100);
  const half = round2(tax / HALF);
  return isOtherState ? { igstAmount: asAmount(tax), sgstAmount: '', cgstAmount: '' } : { igstAmount: '', sgstAmount: asAmount(half), cgstAmount: asAmount(half) };
}
/** The amount boxes of a GST block, emptied (the due-agent block when its tick goes off or the party is an airline). */
export const emptyGst = (prefix) => Object.fromEntries(GST_HEADS.map((head) => [gstKey(prefix, head, 'Amount'), '']));
