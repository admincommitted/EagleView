// The banker's papers of a clubbed remittance that are printed from here: the statement of the clubbing and the
// covering letter. (A2 Form, Form 15CB and the bank's own annexures follow fixed formats of the bank and are not made.)
import { escapeHtml, inWords, markup } from '../printVoucher';

const COMPANY = 'COMMITTED CARGO CARE LIMITED';
const money = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const slashDate = (date) => {
  const [year, month, day] = String(date || '').slice(0, 10).split('-');
  return day ? `${day}/${month}/${year}` : '';
};
const CSS = `
  @page { size: A4; margin: 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #111; line-height: 1.5; }
  .co { font-size: 18px; font-weight: 800; text-align: center; } .vt { font-size: 14px; font-weight: 700; text-align: center; margin: 4px 0 14px; letter-spacing: 1px; border-bottom: 2px solid #111; padding-bottom: 8px; }
  .meta { display: flex; justify-content: space-between; margin-bottom: 12px; } table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #555; padding: 5px 8px; } th { background: #eee; text-align: left; }
  .n { text-align: right; white-space: nowrap; } tfoot td { font-weight: 800; } .box { margin-top: 14px; } .sign { margin-top: 60px; text-align: right; }`;

/**
 * The statement of the clubbing: every invoice with its amount in FC, the TDS on it and its value in rupees, and the
 * net FC amount. `club` is { remittanceNo, date, agentName, bankerName, lines, totals }.
 */
export function clubbingStatementBody(club) {
  const { totals } = club;
  const cell = (text, isNumber) => markup('td', escapeHtml(text), isNumber ? 'class="n"' : '');
  const rows = club.lines.map((line) => markup('tr',
    cell(line.side === 'P' ? 'Payable' : 'Receivable') + cell(line.billNo) + cell(slashDate(line.billDate)) + cell(line.currency) + cell(line.billRate, true) + cell(money(line.openFc), true)
    + cell(Number(line.tdsFc) ? money(line.tdsFc) : '', true) + cell(money(Number(line.openFc) * Number(line.billRate)), true))).join('');
  return `<div class="co">${COMPANY}</div><div class="vt">STATEMENT OF CLUBBING</div>
<div class="meta"><div><b>Remittance No:</b> ${escapeHtml(club.remittanceNo)}<br><b>Tie Up Agent:</b> ${escapeHtml(club.agentName)}<br><b>Banker:</b> ${escapeHtml(club.bankerName)}</div>
<div><b>Date:</b> ${slashDate(club.date)}<br><b>Currency:</b> ${escapeHtml(totals.currency)}<br><b>${totals.direction} remittance:</b> ${escapeHtml(totals.currency)} ${money(Math.abs(totals.fcAmount))}</div></div>
<table><thead><tr>${['Receivable / Payable', 'Invoice No', 'Invoice Date', 'Curr', 'Ex Rate', 'Amount (FC)', 'TDS (FC)', 'Amount (INR)'].map((heading, index) => markup('th', heading, index > 3 ? 'class="n"' : '')).join('')}</tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr><td colspan="5">Receivable ${money(totals.receivableFc)} less Payable ${money(totals.payableFc)}, TDS ${money(totals.totalDeduction)}</td><td class="n">${money(Math.abs(totals.fcAmount))}</td><td></td><td class="n">${money(Math.abs(totals.total))}</td></tr></tfoot></table>
<div class="sign">For ${COMPANY}<br><br><br>Authorised signatory</div>`;
}

/** The covering letter to the banker for the remittance of the clubbing. */
export function coveringLetterBody(club) {
  const { totals } = club;
  const amount = escapeHtml(totals.currency) + ' ' + money(Math.abs(totals.fcAmount));
  const isInward = totals.direction === 'Inward';
  return `<div class="co">${COMPANY}</div><div class="vt">COVERING LETTER</div>
<div>Date: ${slashDate(club.date)}</div>
<div class="box">To,<br>The Manager,<br><b>${escapeHtml(club.bankerName)}</b></div>
<div class="box"><b>Sub: ${isInward ? 'Inward' : 'Outward'} remittance of ${amount} - ${escapeHtml(club.agentName)} - Remittance No ${escapeHtml(club.remittanceNo)}</b></div>
<div class="box">Dear Sir / Madam,</div>
<div class="box">${isInward
    ? 'We are to receive ' + amount + ' from our overseas tie-up agent ' + escapeHtml(club.agentName) + ' against the invoices in the enclosed statement of clubbing. Kindly credit the proceeds to our account with you.'
    : 'Kindly remit ' + amount + ' to our overseas tie-up agent ' + escapeHtml(club.agentName) + ' against the invoices in the enclosed statement of clubbing, to the debit of our account with you.'}</div>
<div class="box">The amount is the net of ${club.lines.length} invoice(s): receivable ${money(totals.receivableFc)}, payable ${money(totals.payableFc)}, tax deducted at source ${money(totals.totalDeduction)} (${escapeHtml(totals.currency)}). Its value in rupees at the rates of the invoices is ${inWords(Math.abs(totals.total))}.</div>
<div class="box">Enclosed: statement of clubbing, copies of the invoices.</div>
<div class="sign">Yours faithfully,<br>For ${COMPANY}<br><br><br>Authorised signatory</div>`;
}

/** Prints one of the banker's papers; false when the browser blocks pop-ups. */
export function printBankerReport(reportType, club) {
  const body = reportType === 'Covering Letter' ? coveringLetterBody(club) : clubbingStatementBody(club);
  const printWindow = window.open('', '_blank', 'width=900,height=1000');
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(reportType + ' ' + club.remittanceNo)}</title><style>${CSS}</style></head><body>${body}<script>window.onload = function () { window.print(); };</script></body></html>`);
  printWindow.document.close();
  return true;
}
