// Print Grid of the Approval System: the list as it stands on the screen.
import { fmtDate, inr, todayIso } from '../ui';
import { escapeHtml } from '../printVoucher';

const CSS = `
  @page { size: A4 landscape; margin: 9mm }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5px; color: #000 }
  .ti { font-size: 13px; font-weight: 700; margin-bottom: 2px } .meta { margin-bottom: 8px }
  table { border-collapse: collapse; width: 100% } th, td { border: 1px solid #555; padding: 2px 4px; vertical-align: top }
  th { background: #e9eef3; text-align: left } .r { text-align: right; white-space: nowrap }`;

const cellOf = (column, row) => (column.type === 'date' ? fmtDate(row[column.key]) : column.type === 'money' ? (row[column.key] ? inr(row[column.key]) : '') : row[column.key]);

/** The page: `columns` as the grid has them ({ key, label, type }), `title` the sub type and period searched. */
export function gridHtml(title, columns, rows) {
  const body = rows.map((row) => '<tr>' + columns.map((column) => `<td${column.type === 'money' ? ' class="r"' : ''}>${escapeHtml(cellOf(column, row) ?? '')}</td>`).join('') + '</tr>').join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${CSS}</style></head><body>
    <div class="ti">Approval System - ${escapeHtml(title)}</div><div class="meta">${rows.length} vouchers. Printed on ${fmtDate(todayIso())}</div>
    <table><thead><tr>${columns.map((column) => `<th${column.type === 'money' ? ' class="r"' : ''}>${escapeHtml(column.label)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></body></html>`;
}

// prints a page from a frame of its own, so no pop-up window is needed
export function printGridPage(html) {
  const frame = document.createElement('iframe');
  frame.title = 'Approval System print';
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
