// The two papers of Bank Reconciliation: Print (the statement with the cheques behind it) and Print Summary (the
// statement alone).
import { accountsApi } from '../accountsApi';
import { fmtDate, inr, todayIso } from '../ui';
import { escapeHtml } from '../printVoucher';

const CSS = `
  @page { size: A4; margin: 12mm }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000 }
  .co { text-align: center; font-size: 15px; font-weight: 700 } .ad { text-align: center; font-size: 10px; margin-top: 2px }
  .ti { text-align: center; font-size: 12.5px; font-weight: 700; margin: 10px 0 2px; text-decoration: underline }
  .meta { display: flex; justify-content: space-between; font-size: 10.5px; margin: 8px 0 }
  table { border-collapse: collapse; width: 100% } th, td { border: 1px solid #555; padding: 3px 5px; vertical-align: top }
  th { background: #e9eef3; text-align: left } .r { text-align: right; white-space: nowrap } .b td { font-weight: 700 }
  .st { margin-bottom: 12px } .st td { border-left: 0; border-right: 0 } .hd { font-weight: 700; margin: 10px 0 3px }
  .note { font-size: 9.5px; margin-top: 8px; color: #333 }`;

// a balance of the books says Dr when the bank holds our money; the same balance on the bank's own statement is CR
const bookSide = (value) => inr(Math.abs(value)) + (value < 0 ? ' Cr' : ' Dr');
const bankSide = (value) => inr(Math.abs(value)) + (value < 0 ? ' DR' : ' CR');
const line = (label, value, strong) => `<tr${strong ? ' class="b"' : ''}><td>${escapeHtml(label)}</td><td class="r">${escapeHtml(value)}</td></tr>`;

function differenceLine(statement) {
  if (statement.difference === null) return '';
  if (Math.abs(statement.difference) < 0.005) return line('Difference', 'Nil - the books agree with the bank statement', true);
  return line('Difference (bank statement shows ' + (statement.difference > 0 ? 'more' : 'less') + ')', inr(Math.abs(statement.difference)), true);
}

function chequeTable(title, cheques) {
  if (!cheques.length) return '';
  const total = cheques.reduce((sum, cheque) => sum + Number(cheque.amount || 0), 0);
  const rows = cheques.map((cheque) => '<tr>' + [fmtDate(cheque.voucherDate), cheque.voucherNumber, cheque.accountName, cheque.chequeNo, fmtDate(cheque.chequeDate)].map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')
    + `<td class="r">${inr(cheque.amount)}</td></tr>`).join('');
  return `<div class="hd">${escapeHtml(title)}</div><table><thead><tr><th>Voucher Date</th><th>Voucher No</th><th>Account Name</th><th>CH/DD NO</th><th>Cheq. Date</th><th class="r">Amount</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr class="b"><td colspan="5">Total (${cheques.length})</td><td class="r">${inr(total)}</td></tr></tfoot></table>`;
}

/**
 * The page of a reconciliation statement. `paper` = { bank, from, to, statement (recoStatementOf), currency,
 * openLines (every cheque up to the To date the bank had not cleared by then), withCheques }.
 */
export function recoStatementHtml(paper, company) {
  const { statement, openLines } = paper;
  const issued = openLines.filter((cheque) => cheque.dc === 'Cr');
  const deposited = openLines.filter((cheque) => cheque.dc === 'Dr');
  const title = paper.withCheques ? 'Bank Reconciliation Statement' : 'Bank Reconciliation Statement - Summary';
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${CSS}</style></head><body>
    <div class="co">${escapeHtml(company.name)}</div>${company.address ? `<div class="ad">${escapeHtml(company.address)}</div>` : ''}
    <div class="ti">${escapeHtml(title)}</div>
    <div class="meta"><span>Bank : ${escapeHtml(paper.bank.name)}</span><span>From ${fmtDate(paper.from)} To ${fmtDate(paper.to)}</span><span>Printed on ${fmtDate(todayIso())}</span></div>
    <table class="st"><tbody>
      ${line('Balance as per Books as on ' + fmtDate(paper.to), bookSide(statement.bookBalance))}
      ${line('Add : Cheques Issued but not Presented (' + issued.length + ')', inr(statement.notPresented))}
      ${line('Less : Cheques Deposited but not Credited (' + deposited.length + ')', inr(statement.notCredited))}
      ${line('Balance as per Bank', bankSide(statement.asPerBank), true)}
      ${statement.statementBalance === null ? '' : line('Closing Balance as Per Bank Statement (' + paper.currency + ')', bankSide(statement.statementBalance))}
      ${differenceLine(statement)}
    </tbody></table>
    ${paper.withCheques ? chequeTable('Cheques Issued but not Presented', issued) + chequeTable('Cheques Deposited but not Credited', deposited) : ''}
    <div class="note">A cheque counts as not cleared on ${fmtDate(paper.to)} when it has no Clear Date, or one after that day.</div></body></html>`;
}

// prints a page from a frame of its own, so no pop-up window is needed
function printPage(html) {
  const frame = document.createElement('iframe');
  frame.title = 'Bank Reconciliation print';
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

export async function printRecoStatement(paper) {
  let company = { name: '', address: '' };
  try {
    company = await accountsApi.companyHead();
  } catch {
    // the statement still prints, without the company block
  }
  printPage(recoStatementHtml(paper, company || { name: '', address: '' }));
}
