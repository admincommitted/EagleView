// The boxes and screen-side sums of Remittance (On Account) - a foreign-currency receipt (Inward) or payment
// (Outward) set against the party's invoices or left on account - in the order the iCAFFE screen has them. A box is
// { key, label, type, options, required, max, dec }. The server runs the full checks on Save
// (remittance/remittanceOnAccountRules.js); what is here is what the screen needs while typing.
import { CURRENCIES, INR, num, round2 } from '../VoucherEntryParts/voucherEntryBoxes';

export const INWARD = 'Inward';
export const OUTWARD = 'Outward';
export const DIRECTIONS = [INWARD, OUTWARD];
export const ON_PARTY = 'Party';
const BORNE_BY = [ON_PARTY, 'Our Company'];
const FOREIGN = CURRENCIES.filter((currency) => currency !== INR);
export const BANK_GROUPS = 'Bank Accounts,Bank OD A/c';

export const HEADER_BOXES = [
  { key: 'voucherNumber', label: 'Voucher Number', type: 'shown' }, { key: 'date', label: 'Voucher Dt', type: 'date', required: true }, { key: 'branch', label: 'Branch', type: 'branch', required: true },
  { key: 'direction', label: 'Inward / Outward', type: 'select', options: DIRECTIONS, required: true }, { key: 'partyLedgerId', label: 'Party Name', type: 'ledger', required: true },
  { key: 'partyFc', label: 'Party Amount (FC)', type: 'shown' }, { key: 'partyInr', label: 'Party Amount (INR)', type: 'shown' },
  { key: 'currency', label: 'Currency', type: 'select', options: FOREIGN, required: true }, { key: 'exRate', label: 'Ex. Rt.', type: 'number', dec: [12, 4], required: true },
  { key: 'remAmountFc', label: 'Rem. Amount (FC)', type: 'number', dec: [14, 2], required: true }, { key: 'remInr', label: 'Rem. Amount (INR)', type: 'shown' },
  { key: 'bankLedgerId', label: 'Bank Book', type: 'book', required: true }, { key: 'chqNo', label: 'CQ/DD No', type: 'text', max: 25, required: true }, { key: 'chqDate', label: 'CQ/DD Dt', type: 'date' },
  { key: 'gainLossLedgerId', label: 'Forex Gain/Loss Account', type: 'ledger', required: true }, { key: 'gainLoss', label: 'Gain / Loss', type: 'shown' },
  { key: 'bankChargeLedgerId', label: 'Bank Charges Account', type: 'ledger' }, { key: 'bankChargeFc', label: 'Bank Charges (FC)', type: 'number', dec: [12, 2] }, { key: 'chargeInr', label: 'Bank Charges (INR)', type: 'shown' },
  { key: 'borneBy', label: 'Charges Borne By', type: 'select', options: BORNE_BY, required: true },
  { key: 'tdsLedgerId', label: 'TDS Account', type: 'ledger' }, { key: 'tdsRate', label: 'TDS Rate', type: 'number', dec: [5, 2] }, { key: 'tdsOnFc', label: 'TDS On Amt (FC)', type: 'number', dec: [14, 2] },
  { key: 'tdsOnInr', label: 'TDS On Amt (INR)', type: 'shown' }, { key: 'tdsFc', label: 'TDS Amt (FC)', type: 'shown' }, { key: 'tdsInr', label: 'TDS Amt (INR)', type: 'shown' },
];
export const LINE_BOXES = [
  { key: 'voucherId', label: 'Bill No', type: 'bill', required: true }, { key: 'billDate', label: 'Bill Dt', type: 'shown' }, { key: 'currency', label: 'Curr', type: 'shown' }, { key: 'billRate', label: 'Ex.Rt', type: 'shown' },
  { key: 'billFc', label: 'Bill Amt (FC)', type: 'shown' }, { key: 'billInr', label: 'Bill Amt (INR)', type: 'shown' }, { key: 'openFc', label: 'R/P (FC)', type: 'shown' }, { key: 'openInr', label: 'R/P (INR)', type: 'shown' },
  { key: 'tdsFc', label: 'TDS (FC)', type: 'number', dec: [12, 2] }, { key: 'paidFc', label: 'Paid (FC)', type: 'number', dec: [14, 2], required: true }, { key: 'tdsInr', label: 'TDS (INR)', type: 'shown' },
  { key: 'paidInr', label: 'Paid (INR)', type: 'shown' }, { key: 'gainLoss', label: 'Gain / Loss', type: 'shown' }, { key: 'docketNo', label: 'Docket No', type: 'text', max: 50, required: true },
];
export const CLOSING_BOXES = [
  { key: 'narration', label: 'Narration', type: 'text', max: 150, required: true, span: 2 }, { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 50 }, { key: 'verifiedDate', label: 'Verified Dt', type: 'date' },
];
export const SEARCH_BOXES = [
  { key: 'from', label: 'From', type: 'date' }, { key: 'to', label: 'To', type: 'date' }, { key: 'vno', label: 'Voucher No', type: 'text', max: 40 }, { key: 'ledgerId', label: 'Account', type: 'ledger' },
  { key: 'direction', label: 'Remittance', type: 'select', options: DIRECTIONS }, { key: 'amount', label: 'Amount', type: 'number', dec: [14, 2] }, { key: 'billNo', label: 'Bill No', type: 'text', max: 50 },
];

export const blankHeader = () => ({
  branch: '', date: '', direction: INWARD, partyLedgerId: '', currency: 'USD', exRate: '', remAmountFc: '', bankLedgerId: '', chqNo: '', chqDate: '', gainLossLedgerId: '', bankChargeLedgerId: '', bankChargeFc: '',
  borneBy: 'Our Company', tdsLedgerId: '', tdsRate: '', tdsOnFc: '', narration: '', verifiedBy: '', verifiedDate: '',
});
export const blankLine = () => ({ voucherId: '', billNo: '', billDate: '', currency: '', billRate: '', billFc: '', billInr: '', openFc: '', openInr: '', tdsFc: '', paidFc: '', docketNo: '' });

const sumOf = (rows, amountOf) => round2(rows.reduce((total, row) => total + amountOf(row), 0));
/** Gain (+) or loss (-) of one invoice line: the difference of the two rates on what it settles. */
export function lineGainLossOf(header, line) {
  const settledFc = num(line.paidFc) + num(line.tdsFc);
  const difference = round2(settledFc * num(header.exRate)) - round2(settledFc * num(line.billRate));
  return round2(header.direction === OUTWARD ? -difference : difference);
}
/** Every figure the screen shows locked, in FC and in rupees (the same sums the server posts by). */
export function remittanceTotalsOf(header, lines) {
  const rate = num(header.exRate);
  const isInward = header.direction !== OUTWARD;
  const isOnParty = header.borneBy === ON_PARTY;
  const remFc = round2(header.remAmountFc);
  const tdsFc = round2(num(header.tdsOnFc) * num(header.tdsRate) / 100);
  const chargeFc = round2(header.bankChargeFc);
  const partyFc = round2(remFc + tdsFc - (isInward && isOnParty ? chargeFc : 0));
  const bankFc = round2(isInward ? remFc - chargeFc : remFc + (isOnParty ? 0 : chargeFc));
  const paidOnInvoicesFc = sumOf(lines, (line) => num(line.paidFc));
  const tdsOnInvoicesFc = sumOf(lines, (line) => num(line.tdsFc));
  const settledFc = round2(paidOnInvoicesFc + tdsOnInvoicesFc);
  const settledInr = sumOf(lines, (line) => round2((num(line.paidFc) + num(line.tdsFc)) * num(line.billRate)));
  const onAccountFc = round2(partyFc - settledFc);
  const gainLoss = sumOf(lines, (line) => lineGainLossOf(header, line));
  return {
    remInr: round2(remFc * rate), tdsFc, tdsInr: round2(tdsFc * rate), tdsOnInr: round2(num(header.tdsOnFc) * rate), chargeInr: round2(chargeFc * rate), partyFc, partyInr: round2(settledInr + round2(onAccountFc * rate)),
    bankFc, bankInr: round2(bankFc * rate), paidOnInvoicesFc, paidOnInvoicesInr: sumOf(lines, (line) => round2(num(line.paidFc) * num(line.billRate))), tdsOnInvoicesFc,
    tdsOnInvoicesInr: sumOf(lines, (line) => round2(num(line.tdsFc) * num(line.billRate))), settledFc, settledInr, onAccountFc, onAccountInr: round2(onAccountFc * rate),
    gainLoss, forexGain: gainLoss > 0 ? gainLoss : 0, forexLoss: gainLoss < 0 ? -gainLoss : 0,
  };
}
/** What stops "+ Add", in the order of the boxes; nothing when the line can go in the grid. */
export function remittanceLineProblem(header, line, lines, editAt) {
  const owed = header.direction === OUTWARD ? 'payable' : 'receivable';
  if (!line.voucherId) return 'Select Bill No';
  if (lines.some((entry, index) => index !== editAt && String(entry.voucherId) === String(line.voucherId))) return 'Bill ' + line.billNo + ' is already in the list';
  if (line.currency !== header.currency) return 'Bill ' + line.billNo + ' is in ' + line.currency + ' - the remittance is in ' + header.currency;
  if (!(num(line.paidFc) > 0) && !(num(line.tdsFc) > 0)) return 'Enter Paid (FC)';
  if (num(line.paidFc) - num(line.openFc) > 0.005) return 'Paid (FC) cannot be above the ' + owed + ' (' + num(line.openFc).toFixed(2) + ')';
  if (num(line.paidFc) + num(line.tdsFc) - num(line.openFc) > 0.005) return 'Paid (FC) + TDS (FC) cannot be above the ' + owed + ' (' + num(line.openFc).toFixed(2) + ')';
  if (!String(line.docketNo || '').trim()) return 'Select Docket No';
  return null;
}
