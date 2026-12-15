// The other prints of the voucher screens, beside the laser print of printVoucher.js: several vouchers in one print or
// one Word file, the dot matrix print (plain text, 80 columns), the advice sent to the party, and the cheque.
import { VOUCHER_PRINT_CSS, escapeHtml, inWords, markup, voucherBody } from '../printVoucher';

const LINE_WIDTH = 80;
const AMOUNT_WIDTH = 15;
const NAME_WIDTH = LINE_WIDTH - 2 * AMOUNT_WIDTH;
const PRINT_NOW = '<script>window.onload = function () { window.print(); };</script>';
const PAGE_BREAK = '<div style="page-break-after: always"></div>';
const money = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const slashDate = (date) => {
  const [year, month, day] = String(date || '').slice(0, 10).split('-');
  return day ? `${day}/${month}/${year}` : '';
};
const pageOf = (title, css, body, script = PRINT_NOW) => `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${css}</style></head><body>${body}${script}</body></html>`;

// a print window with the page written into it; false when the browser blocks pop-ups
function openPage(html) {
  const printWindow = window.open('', '_blank', 'width=900,height=1000');
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}

// ---------------------------------------------------------------- several vouchers: one print, or one Word file

const vouchersBody = (vouchers, company) => vouchers.map((voucher) => voucherBody(voucher, company)).join(PAGE_BREAK);

/** The vouchers ticked in a search, each on its own page of one print. */
export const printVouchers = (vouchers, company) => openPage(pageOf(vouchers.length + ' vouchers', VOUCHER_PRINT_CSS, vouchersBody(vouchers, company)));

/** The same pages as a Word file: Word opens a web page saved with the .doc ending. */
export function downloadWord(vouchers, fileName, company) {
  const html = pageOf(fileName, VOUCHER_PRINT_CSS, vouchersBody(vouchers, company), '');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' }));
  link.download = fileName + '.doc';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

// ---------------------------------------------------------------- dot matrix: plain text, 80 columns

const rule = '-'.repeat(LINE_WIDTH);
const centred = (text) => ' '.repeat(Math.max(0, Math.floor((LINE_WIDTH - text.length) / 2))) + text;
const twoColumns = (left, right) => left.padEnd(LINE_WIDTH / 2).slice(0, LINE_WIDTH / 2) + right;
const amountCell = (amount) => (amount ? money(amount) : '').padStart(AMOUNT_WIDTH);
// a long name runs on to the next lines, indented
const wrapped = (text, width, indent) => {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [''];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last && (last + ' ' + word).length > width) lines.push(indent + word);
    else lines[lines.length - 1] = last ? last + ' ' + word : word;
  }
  return lines;
};

/** The voucher as the dot matrix printer gets it: 80 columns of plain text. */
export function dotMatrixText(voucher, company) {
  const lines = voucher.lines || [];
  const totalOf = (side) => lines.filter((line) => line.dc === side).reduce((sum, line) => sum + Number(line.amount || 0), 0);
  const rows = lines.flatMap((line) => {
    const name = wrapped((line.dc === 'Cr' ? '   To ' : 'By ') + (line.ledgerName || line.name || ''), NAME_WIDTH - 1, '      ');
    const first = name[0].padEnd(NAME_WIDTH) + amountCell(line.dc === 'Dr' ? line.amount : 0) + amountCell(line.dc === 'Cr' ? line.amount : 0);
    const remarks = line.remarks ? wrapped(line.remarks, NAME_WIDTH - 7, '').map((text) => '      ' + text) : [];
    return [first, ...name.slice(1), ...remarks];
  });
  return [
    centred(company || 'COMMITTED CARGO CARE LIMITED'), centred(String(voucher.typeName || '').toUpperCase() + ' VOUCHER'), rule,
    twoColumns('Voucher No : ' + (voucher.voucherNumber || ''), 'Date   : ' + slashDate(voucher.date)),
    twoColumns('Ref/Chq No : ' + (voucher.refNo || '-'), 'Branch : ' + (voucher.branchCode || '-')),
    twoColumns('Job No     : ' + (voucher.jobNo || '-'), 'Status : ' + (voucher.status || 'Pending')), rule,
    'Particulars'.padEnd(NAME_WIDTH) + 'Debit (Rs)'.padStart(AMOUNT_WIDTH) + 'Credit (Rs)'.padStart(AMOUNT_WIDTH), rule, ...rows, rule,
    'Total'.padEnd(NAME_WIDTH) + amountCell(totalOf('Dr')) + amountCell(totalOf('Cr')), rule,
    ...wrapped(inWords(totalOf('Dr')), LINE_WIDTH, ''), ...wrapped('Narration : ' + (voucher.narration || '-'), LINE_WIDTH, '            '), '', '', '',
    'Prepared by'.padEnd(28) + 'Checked by'.padEnd(28) + 'Authorised signatory',
  ].join('\n');
}

const DOT_MATRIX_CSS = '@page { size: A4; margin: 8mm; } pre { font-family: "Courier New", Courier, monospace; font-size: 12px; line-height: 1.25; margin: 0; }';
export const printDotMatrix = (voucher, company) => openPage(pageOf('Voucher ' + (voucher.voucherNumber || ''), DOT_MATRIX_CSS, markup('pre', escapeHtml(dotMatrixText(voucher, company)))));

// ---------------------------------------------------------------- the advice to the party

const ADVICE_CSS = `
  @page { size: A4; margin: 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #111; }
  .co { font-size: 18px; font-weight: 800; text-align: center; } .vt { font-size: 14px; font-weight: 700; text-align: center; margin: 4px 0 14px; letter-spacing: 1px; border-bottom: 2px solid #111; padding-bottom: 8px; }
  .to { line-height: 1.6; margin-bottom: 12px; } .meta { display: flex; justify-content: space-between; line-height: 1.7; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #555; padding: 5px 8px; } th { background: #eee; text-align: left; } .n { text-align: right; white-space: nowrap; }
  tfoot td { font-weight: 800; } .box { margin-top: 12px; } .sign { margin-top: 60px; text-align: right; }`;

/**
 * The advice of one party of a Receipt or Payment: what was paid, how (cheque / NEFT, its number and date, the bank)
 * and against which bills. `advice` is { isPayment, voucherNumber, date, payBy, chqNo, chqDate, bookName, narration,
 * party: { name, address }, amount, tds, bills: [{ billNo, date, billAmount, tds, paidAmount }] }.
 */
export function adviceBody(advice, company) {
  const { party, bills } = advice;
  const cell = (text, isNumber) => markup('td', escapeHtml(text), isNumber ? 'class="n"' : '');
  const billRows = bills.map((bill) => markup('tr', cell(bill.billNo) + cell(slashDate(bill.date)) + cell(money(bill.billAmount), true) + cell(bill.tds ? money(bill.tds) : '', true) + cell(money(bill.paidAmount), true))).join('');
  const billTable = bills.length
    ? markup('table', markup('thead', markup('tr', ['Bill No', 'Bill Date', 'Bill Amount', 'TDS', advice.isPayment ? 'Paid Amount' : 'Received Amount'].map((heading, index) => markup('th', heading, index > 1 ? 'class="n"' : '')).join('')))
      + markup('tbody', billRows)
      + markup('tfoot', markup('tr', markup('td', 'Total', 'colspan="3"') + cell(advice.tds ? money(advice.tds) : '', true) + cell(money(advice.amount), true))))
    : `<div class="box">${advice.isPayment ? 'Paid' : 'Received'} on account${advice.tds ? ', TDS ' + money(advice.tds) : ''}.</div>`;
  return `<div class="co">${escapeHtml(company || 'COMMITTED CARGO CARE LIMITED')}</div><div class="vt">${advice.isPayment ? 'PAYMENT' : 'RECEIPT'} ADVICE</div>
<div class="to">To,<br><b>${escapeHtml(party.name)}</b>${party.address ? '<br>' + escapeHtml(party.address) : ''}</div>
<div class="meta"><div><b>Voucher No:</b> ${escapeHtml(advice.voucherNumber)}<br><b>${escapeHtml(advice.payBy || 'Chq/DD')} No:</b> ${escapeHtml(advice.chqNo || '-')}<br><b>Bank:</b> ${escapeHtml(advice.bookName || '-')}</div>
<div><b>Date:</b> ${slashDate(advice.date)}<br><b>Dated:</b> ${slashDate(advice.chqDate) || '-'}<br><b>Amount:</b> Rs. ${money(advice.amount)}</div></div>
<div class="box">${advice.isPayment ? 'We have paid you' : 'We have received from you'} <b>${inWords(advice.amount)}</b>${bills.length ? ' against the following bills:' : '.'}</div>
<div class="box">${billTable}</div>
${advice.narration ? `<div class="box"><b>Narration:</b> ${escapeHtml(advice.narration)}</div>` : ''}
<div class="sign">For ${escapeHtml(company || 'COMMITTED CARGO CARE LIMITED')}<br><br><br>Authorised signatory</div>`;
}

/** One advice a party, each on its own page. */
export const printAdvices = (advices, company) => openPage(pageOf('Advice ' + ((advices[0] || {}).voucherNumber || ''), ADVICE_CSS, advices.map((advice) => adviceBody(advice, company)).join(PAGE_BREAK)));

// ---------------------------------------------------------------- the cheque

// A CTS-2010 leaf is 202 x 92 mm. The places below suit most banks' leaves; a printer that feeds the leaf differently
// needs them moved.
const CHEQUE_CSS = `
  @page { size: 202mm 92mm; margin: 0; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #000; }
  .leaf { position: relative; width: 202mm; height: 92mm; overflow: hidden; }
  .leaf div { position: absolute; white-space: nowrap; }
  .date { left: 158mm; top: 8mm; letter-spacing: 3.1mm; font-size: 13px; }
  .payee { left: 22mm; top: 21mm; font-weight: 700; }
  .words { left: 30mm; top: 30mm; width: 120mm; white-space: normal !important; line-height: 8mm; }
  .amount { left: 162mm; top: 36mm; font-size: 14px; font-weight: 700; }
  .cross { left: 6mm; top: 6mm; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 1mm 3mm; transform: rotate(-35deg); transform-origin: left bottom; font-size: 10px; }
  .limit { left: 22mm; top: 44mm; font-size: 10px; }`;

/** The cheque of a payment: Normal (A/c Payee) or Not Over an amount. `cheque` is { payee, date, amount, notOver }. */
export function chequeBody(cheque) {
  const digits = slashDate(cheque.date).replace(/\//g, '');
  const words = inWords(cheque.amount).replace(/^Rupees /, '');
  return `<div class="leaf"><div class="cross">A/C PAYEE</div><div class="date">${escapeHtml(digits)}</div><div class="payee">${escapeHtml(cheque.payee)}</div>
<div class="words">${escapeHtml(words)}</div><div class="amount">**${money(cheque.amount)}/-</div>${Number(cheque.notOver) > 0 ? `<div class="limit">NOT OVER Rs. ${money(cheque.notOver)}/-</div>` : ''}</div>`;
}
export const printCheque = (cheque) => openPage(pageOf('Cheque ' + (cheque.payee || ''), CHEQUE_CSS, chequeBody(cheque)));
