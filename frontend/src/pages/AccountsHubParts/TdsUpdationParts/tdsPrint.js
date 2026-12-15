// Print of TDS Payable Updation: the deductions of a quarter that a challan has paid, with that challan.
import { accountsApi } from '../accountsApi';
import { fmtDate, inr, todayIso } from '../ui';
import { escapeHtml } from '../printVoucher';

const CSS = `
  @page { size: A4 landscape; margin: 10mm }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; color: #000 }
  .co { text-align: center; font-size: 15px; font-weight: 700 } .ad { text-align: center; font-size: 10px; margin-top: 2px }
  .ti { text-align: center; font-size: 12.5px; font-weight: 700; margin: 10px 0 2px; text-decoration: underline }
  .meta { display: flex; justify-content: space-between; margin: 8px 0 }
  table { border-collapse: collapse; width: 100% } th, td { border: 1px solid #555; padding: 3px 5px; vertical-align: top }
  th { background: #e9eef3; text-align: left } .r { text-align: right; white-space: nowrap } .b td { font-weight: 700 }
  .note { font-size: 9.5px; margin-top: 8px; color: #333 }`;
const HEADS = ['Party Name', 'Voucher Number', 'Voucher Date', 'TDS Account Name', 'Challan No', 'Challan Date', 'BSR Code', 'Bank Challan', 'Payment Voucher'];

/** The page: `report` as the server answers it, `period` = { yearName, quarter }. */
export function submittedHtml(report, period, company) {
  const rows = report.rows.map((row) => '<tr>'
    + [row.partyName, row.voucherNumber, fmtDate(row.voucherDate), row.tdsLedgerName, row.challanNo, fmtDate(row.challanDate), row.bsrCode, row.bankChallanNo, row.paymentNo].map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')
    + `<td class="r">${inr(row.adjusted)}</td></tr>`).join('');
  const title = 'TDS Submitted - ' + period.yearName + ', Quarter ' + period.quarter;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${CSS}</style></head><body>
    <div class="co">${escapeHtml(company.name)}</div>${company.address ? `<div class="ad">${escapeHtml(company.address)}</div>` : ''}
    <div class="ti">${escapeHtml(title)}</div>
    <div class="meta"><span>Deductions from ${fmtDate(report.from)} to ${fmtDate(report.to)}</span><span>Printed on ${fmtDate(todayIso())}</span></div>
    <table><thead><tr>${HEADS.map((head) => `<th>${head}</th>`).join('')}<th class="r">TDS Adjusted</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="${HEADS.length + 1}">No deduction of this quarter has a challan yet</td></tr>`}</tbody>
    <tfoot><tr class="b"><td colspan="${HEADS.length}">Total (${report.rows.length})</td><td class="r">${inr(report.total)}</td></tr></tfoot></table>
    <div class="note">Interest of these challans: ${inr(report.interest)} &nbsp; Penalty: ${inr(report.penalty)}. A deduction shows here once a challan is saved against it in TDS Payable Updation.</div></body></html>`;
}

// prints a page from a frame of its own, so no pop-up window is needed
function printPage(html) {
  const frame = document.createElement('iframe');
  frame.title = 'TDS Submitted print';
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  frame.contentDocument.open();
  frame.contentDocument.write(html);
  frame.contentDocument.close();
  setTimeout(() => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch {
      // the frame was closed before printing
    }
    setTimeout(() => frame.remove(), 1500);
  }, 250);
}

export async function printSubmitted(report, period) {
  let company = { name: '', address: '' };
  try {
    company = await accountsApi.companyHead();
  } catch {
    // the paper still prints, without the company block
  }
  printPage(submittedHtml(report, period, company || { name: '', address: '' }));
}
