// The boxes and screen-side sums of Remittance (Clubbing & Posting): the invoices of a tie-up agent are clubbed under
// one Remittance No (step 1), the remittance of the net amount is posted (step 2), and the banker's papers are printed
// (step 3) - in the order the iCAFFE page has them. The server runs the full checks
// (remittance/remittanceClubbingRules.js); what is here is what the screen needs while typing.
import { num, round2 } from '../VoucherEntryParts/voucherEntryBoxes';

export const RECEIVABLE = 'R';
export const PAYABLE = 'P';
export const GST_KEYS = ['sgst', 'cgst', 'igst'];
export const BANKER_REPORTS = ['Clubbing', 'Covering Letter'];

export const QUERY_BOXES = [
  { key: 'from', label: 'From Date', type: 'date' }, { key: 'to', label: 'To Date', type: 'date' }, { key: 'ledgerId', label: 'Tie Up Agent', type: 'ledger' },
  { key: 'remittanceNo', label: 'Remittance No', type: 'text', max: 40 }, { key: 'vno', label: 'Voucher No', type: 'text', max: 40 }, { key: 'billNo', label: 'Bill No', type: 'text', max: 50 },
];
export const CLUB_PARTY_BOXES = [
  { key: 'partyLedgerId', label: 'Party', type: 'ledger', required: true }, { key: 'creditorLedgerId', label: "Agent's Creditor Account", type: 'ledger' }, { key: 'branch', label: 'Branch', type: 'branch', required: true },
  { key: 'from', label: 'From Date', type: 'date' }, { key: 'to', label: 'To Date', type: 'date' }, { key: 'invoiceNo', label: 'Invoice No', type: 'text', max: 50 },
];
export const CLUB_BOXES = [
  { key: 'remittanceNo', label: 'Remittance No', type: 'shown' }, { key: 'date', label: 'Date', type: 'date', required: true }, { key: 'isRoundOff', label: 'Round Off', type: 'bool' },
  { key: 'receivableFc', label: 'Receivable (FC)', type: 'shown' }, { key: 'tdsReceivableFc', label: 'TDS Receivable (FC)', type: 'shown' }, { key: 'tdsReceivableInr', label: 'TDS Receivable (INR)', type: 'shown' },
  { key: 'payableFc', label: 'Payable (FC)', type: 'shown' }, { key: 'tdsPayableFc', label: 'TDS Payable (FC)', type: 'shown' }, { key: 'tdsPayableInr', label: 'TDS Payable (INR)', type: 'shown' },
  { key: 'debitAmount', label: 'Debit Amount', type: 'shown' }, { key: 'creditAmount', label: 'Credit Amount', type: 'shown' }, { key: 'totalDeduction', label: 'Total Deduction', type: 'shown' },
  { key: 'fcAmount', label: 'FC Amt', type: 'shown' }, { key: 'total', label: 'Total', type: 'shown' },
  { key: 'narration', label: 'Narration', type: 'text', max: 150, required: true, span: 2 }, { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 50 }, { key: 'asOnDate', label: 'As On Date', type: 'date' },
];
export const POSTING_BOXES = [
  { key: 'voucherNumber', label: 'Voucher No', type: 'shown' }, { key: 'date', label: 'Voucher Date', type: 'date', required: true }, { key: 'currency', label: 'Curr', type: 'shown' },
  { key: 'exRate', label: 'Ex Rate', type: 'number', dec: [12, 4], required: true }, { key: 'invoiceInr', label: 'Invoice Amt (INR)', type: 'shown' }, { key: 'invoiceFc', label: 'Invoice Amt (FC)', type: 'shown' },
  { key: 'remittedFc', label: 'Remitted Amt (FC)', type: 'number', dec: [14, 2], required: true }, { key: 'remittedInr', label: 'Remitted Amt', type: 'shown' }, { key: 'gainLoss', label: 'GAIN/LOSS', type: 'shown' },
  { key: 'gainLossLedgerId', label: 'Gain/Loss Account', type: 'ledger', required: true }, { key: 'bankLedgerId', label: 'Bank Book', type: 'book', required: true },
  { key: 'bankChargeFc', label: 'Bank Charges (FC)', type: 'number', dec: [12, 2] }, { key: 'chargeInr', label: 'Bank Charges', type: 'shown' }, { key: 'bankChargeLedgerId', label: 'Bank Charges Account', type: 'ledger' },
  { key: 'chqNo', label: 'CQ/DD No', type: 'text', max: 25, required: true }, { key: 'chqDate', label: 'CQ/DD Date', type: 'date', required: true }, { key: 'sac', label: 'SAC', type: 'text', max: 8, digits: true },
];
const tdsBoxes = (name) => [
  { key: 'ledgerId', label: name + ' Account', type: 'ledger' }, { key: 'exRate', label: name + ' Ex Rate', type: 'number', dec: [12, 4] },
  { key: 'amountFc', label: name + ' Amount (FC)', type: 'shown' }, { key: 'amountInr', label: name + ' Amount (INR)', type: 'shown' },
];
export const TDS_RECEIVABLE_BOXES = tdsBoxes('TDS Receivable');
export const TDS_PAYABLE_BOXES = tdsBoxes('TDS Payable');
export const POSTING_CLOSING_BOXES = [
  { key: 'narration', label: 'Narration', type: 'text', max: 150, required: true, span: 2 }, { key: 'verifiedBy', label: 'Verified By', type: 'text', max: 50 }, { key: 'verifiedDate', label: 'Verified Date', type: 'date' },
];
export const BANKER_BOXES = [
  { key: 'bankerLedgerId', label: 'Banker', type: 'book', required: true }, { key: 'reportType', label: 'Report Type', type: 'select', options: BANKER_REPORTS, required: true },
];

export const blankClubHeader = () => ({ partyLedgerId: '', creditorLedgerId: '', branch: '', from: '', to: '', invoiceNo: '', date: '', isRoundOff: '0', narration: '', verifiedBy: '', asOnDate: '' });
const GST_BLANKS = Object.fromEntries(GST_KEYS.flatMap((head) => [[head + 'LedgerId', ''], [head + 'Rate', ''], [head + 'Amount', '']]));
export const blankPosting = () => ({
  date: '', exRate: '', remittedFc: '', gainLossLedgerId: '', bankLedgerId: '', bankChargeFc: '', bankChargeLedgerId: '', chqNo: '', chqDate: '', sac: '', ...GST_BLANKS,
  tdsReceivable: { ledgerId: '', exRate: '' }, tdsPayable: { ledgerId: '', exRate: '' }, narration: '', verifiedBy: '', verifiedDate: '',
});

const sumOf = (rows, amountOf) => round2(rows.reduce((total, row) => total + amountOf(row), 0));
const isOn = (value) => Boolean(Number(value));
const inrOf = (line, amountFc) => round2(num(amountFc) * num(line.billRate));

/** The locked totals of the clubbing. FC Amt = (receivable - its TDS) - (payable - its TDS). */
export function clubTotalsOf(header, lines) {
  const of = (side) => lines.filter((line) => line.side === side);
  const receivableFc = sumOf(of(RECEIVABLE), (line) => num(line.openFc));
  const payableFc = sumOf(of(PAYABLE), (line) => num(line.openFc));
  const tdsReceivableFc = sumOf(of(RECEIVABLE), (line) => num(line.tdsFc));
  const tdsPayableFc = sumOf(of(PAYABLE), (line) => num(line.tdsFc));
  const debitAmount = sumOf(of(RECEIVABLE), (line) => inrOf(line, line.openFc));
  const creditAmount = sumOf(of(PAYABLE), (line) => inrOf(line, line.openFc));
  const tdsReceivableInr = sumOf(of(RECEIVABLE), (line) => inrOf(line, line.tdsFc));
  const tdsPayableInr = sumOf(of(PAYABLE), (line) => inrOf(line, line.tdsFc));
  const fcAmount = round2(receivableFc - tdsReceivableFc - (payableFc - tdsPayableFc));
  const beforeRounding = round2(debitAmount - tdsReceivableInr - (creditAmount - tdsPayableInr));
  return {
    currency: lines.length ? lines[0].currency : '', receivableFc, tdsReceivableFc, tdsReceivableInr, payableFc, tdsPayableFc, tdsPayableInr, debitAmount, creditAmount, totalDeduction: round2(tdsReceivableFc + tdsPayableFc),
    fcAmount, total: isOn(header.isRoundOff) ? Math.round(beforeRounding) : beforeRounding, direction: fcAmount < 0 ? 'Outward' : 'Inward',
  };
}

/** The locked figures of the posting (the same sums the server posts by). */
export function clubPostingTotalsOf(header, lines, posting) {
  const club = clubTotalsOf(header, lines);
  const isInward = club.direction === 'Inward';
  const rate = num(posting.exRate);
  const remittedInr = round2(num(posting.remittedFc) * rate);
  const chargeInr = round2(num(posting.bankChargeFc) * rate);
  const gstInr = sumOf(GST_KEYS, (head) => num(posting[head + 'Amount']));
  const tdsReceivableInr = round2(club.tdsReceivableFc * num(posting.tdsReceivable.exRate));
  const tdsPayableInr = round2(club.tdsPayableFc * num(posting.tdsPayable.exRate));
  const bankInr = round2(isInward ? remittedInr - chargeInr - gstInr : remittedInr + chargeInr + gstInr);
  const debits = (isInward ? bankInr : 0) + chargeInr + gstInr + tdsReceivableInr + club.creditAmount;
  const credits = (isInward ? 0 : bankInr) + tdsPayableInr + club.debitAmount;
  return {
    ...club, invoiceFc: Math.abs(club.fcAmount), invoiceInr: Math.abs(round2(club.debitAmount - club.tdsReceivableInr - (club.creditAmount - club.tdsPayableInr))), remittedInr, chargeInr, gstInr,
    postedTdsReceivableInr: tdsReceivableInr, postedTdsPayableInr: tdsPayableInr, bankInr, gainLoss: rate ? round2(debits - credits) : 0,
  };
}
