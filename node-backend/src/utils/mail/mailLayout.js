// The one look of every e-mail EagleView sends: a coloured header bar (product name, title, status badge), white
// content blocks, and a footer with the company details. Each mail only builds its body from the blocks below, so
// all mails look the same and clearly come from the same system.
//
// E-mail programs (Gmail, Outlook) drop <style> sheets and modern CSS, so everything here is table-based HTML with
// inline styles and web-safe fonts. Every value put into a mail goes through escapeHtml().
// Outlook on Windows draws mails with Word, which ignores max-width, padding on links and gradients. So the card is
// width:760px (Word keeps that) with max-width:100% (phones and webmail shrink it to the screen), plus a fixed
// 760 table only Outlook sees (<!--[if mso]>) in case a mail server keeps those comments; number columns have fixed
// widths, money never breaks across lines (mailMoneyCell), and the buttons get their size from thick borders.

export const MAIL_COLORS = {
  brand: '#0369a1', // the app's theme colour (--theme)
  brandDark: '#0b4f7a', // section headings (--head)
  brandSoft: '#e0f2fe',
  page: '#eef3f8',
  card: '#ffffff',
  line: '#d7e3ee',
  text: '#0f172a',
  muted: '#64748b',
  faint: '#94a3b8',
  stripe: '#f6f9fc',
};

const TONES = {
  brand: { solid: '#0369a1', soft: '#e0f2fe', text: '#075985' },
  success: { solid: '#15803d', soft: '#dcfce7', text: '#166534' },
  danger: { solid: '#c62828', soft: '#fee2e2', text: '#991b1b' },
  warning: { solid: '#b45309', soft: '#fef3c7', text: '#92400e' },
  muted: { solid: '#475569', soft: '#f1f5f9', text: '#334155' },
};

const FONT = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MAIL_WIDTH = 760;

const toneOf = (tone) => TONES[tone] || TONES.brand;

/** Text made safe for HTML (names, remarks ... typed by users). */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Rs. 1,23,456.00 */
export const mailMoney = (value) =>
  `Rs. ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Rs. 1,234.00 for a table cell: escaped, and "Rs." stays on the same line as the figure. */
export const mailMoneyCell = (value) => escapeHtml(mailMoney(value)).replace(/ /g, '&nbsp;');

/** 30 Nov 2026 */
export function mailDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

/** A small rounded status label, e.g. PENDING / APPROVED. */
export function mailBadge(label, tone = 'brand') {
  const colours = toneOf(tone);
  return `<span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${colours.soft};color:${colours.text};font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">${escapeHtml(label)}</span>`;
}

/** The EagleView 360 logo of the app header (components/AppHeader/BrandLogo.jsx): bold white "EagleView" and "360"
 *  in a light rounded box - built from text, so no picture has to load and no mail program blocks it. */
export function mailBrandHtml() {
  return `<span style="font-family:${FONT};font-size:22px;line-height:1;font-weight:900;letter-spacing:-0.5px;color:#ffffff;white-space:nowrap;">EagleView&nbsp;<span style="display:inline-block;font-size:17px;font-weight:900;color:#ffffff;padding:2px 8px;border:1px solid rgba(255,255,255,0.45);border-radius:8px;background:rgba(255,255,255,0.18);vertical-align:1px;">360</span></span>`;
}

/** A block without a heading line (e.g. the action buttons). */
export function mailBlock(bodyHtml) {
  return `
  <tr><td style="padding:14px 24px 0 24px;">${bodyHtml}</td></tr>`;
}

/** A block with a heading line: mailSection('Items', html). */
export function mailSection(title, bodyHtml) {
  return `
  <tr><td style="padding:14px 24px 0 24px;">
    <div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${MAIL_COLORS.brandDark};padding-bottom:5px;border-bottom:2px solid ${MAIL_COLORS.brandSoft};margin-bottom:8px;">${escapeHtml(title)}</div>
    ${bodyHtml}
  </td></tr>`;
}

/** Label / value pairs in columns: rows = [{ label, value, html, wide }] - html is NOT escaped; wide = a whole line. */
export function mailFacts(rows, columns = 2) {
  const shown = rows.filter((row) => row && (row.html || (row.value !== undefined && row.value !== null && row.value !== '')));
  const cells = shown
    .map(
      (row) => `
      <td valign="top" width="${Math.floor(100 / columns)}%" style="padding:3px 8px 3px 0;"${row.wide ? ` colspan="${columns}"` : ''}>
        <div style="font-family:${FONT};font-size:10px;color:${MAIL_COLORS.muted};text-transform:uppercase;letter-spacing:0.5px;">${escapeHtml(row.label)}</div>
        <div style="font-family:${FONT};font-size:13px;color:${MAIL_COLORS.text};font-weight:600;margin-top:1px;">${row.html || escapeHtml(row.value)}</div>
      </td>`,
    );
  const lines = [];
  let line = [];
  const closeLine = () => {
    if (!line.length) return;
    while (line.length < columns) line.push(`<td width="${Math.floor(100 / columns)}%"></td>`);
    lines.push(`<tr>${line.join('')}</tr>`);
    line = [];
  };
  shown.forEach((row, index) => {
    if (row.wide) {
      closeLine();
      lines.push(`<tr>${cells[index]}</tr>`);
      return;
    }
    line.push(cells[index]);
    if (line.length === columns) closeLine();
  });
  closeLine();
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${lines.join('')}</table>`;
}

/** One big figure with its caption, e.g. the amount of a PO. */
export function mailHighlight({ label, value, note, tone = 'brand' }) {
  const colours = toneOf(tone);
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${colours.soft};border-radius:10px;">
    <tr><td style="padding:10px 14px;">
      <div style="font-family:${FONT};font-size:10px;color:${colours.text};text-transform:uppercase;letter-spacing:0.8px;font-weight:700;">${escapeHtml(label)}</div>
      <div style="font-family:${FONT};font-size:22px;color:${colours.solid};font-weight:800;margin-top:2px;white-space:nowrap;">${escapeHtml(value)}</div>
      ${note ? `<div style="font-family:${FONT};font-size:11px;color:${colours.text};margin-top:2px;">${note}</div>` : ''}
    </td></tr>
  </table>`;
}

/**
 * A data table: columns = [{ label, align, nowrap, width }] (nowrap: money / numbers stay on one line; width in px for a
 * number column - the column without one takes the rest), rows = [[cell html]] (cells are NOT escaped - escape the
 * values you put in), footer = [[cell html]] for total lines.
 */
export function mailTable({ columns, rows, footer = [] }) {
  const widthOf = (cellIndex) => (columns[cellIndex]?.width ? ` width="${columns[cellIndex].width}"` : '');
  const head = columns
    .map(
      (column, cellIndex) =>
        `<th align="${column.align || 'left'}"${widthOf(cellIndex)} style="padding:7px 10px;background:${MAIL_COLORS.brand};color:#ffffff;font-family:${FONT};font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;white-space:nowrap;">${escapeHtml(column.label)}</th>`,
    )
    .join('');
  const body = rows
    .map(
      (cells, rowIndex) =>
        `<tr style="background:${rowIndex % 2 ? MAIL_COLORS.stripe : '#ffffff'};">${cells
          .map(
            (cell, cellIndex) =>
              `<td align="${columns[cellIndex]?.align || 'left'}"${widthOf(cellIndex)} valign="top" style="padding:7px 10px;border-bottom:1px solid ${MAIL_COLORS.line};font-family:${FONT};font-size:13px;color:${MAIL_COLORS.text};${columns[cellIndex]?.nowrap ? 'white-space:nowrap;' : ''}">${cell}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  const foot = footer
    .map(
      (cells) =>
        `<tr>${cells
          .map(
            (cell, cellIndex) =>
              `<td align="${columns[cellIndex]?.align || 'left'}" style="padding:8px 10px;background:${MAIL_COLORS.brandSoft};font-family:${FONT};font-size:14px;font-weight:700;color:${MAIL_COLORS.brandDark};white-space:nowrap;">${cell}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border:1px solid ${MAIL_COLORS.line};">
    <thead><tr>${head}</tr></thead>
    <tbody>${body}</tbody>
    ${foot ? `<tfoot>${foot}</tfoot>` : ''}
  </table>`;
}

/** A coloured note box: tone = brand / success / danger / warning / muted. text is escaped, html is not. */
export function mailNote({ title, text, html, tone = 'brand' }) {
  const colours = toneOf(tone);
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background:${colours.soft};border-left:4px solid ${colours.solid};border-radius:6px;">
    <tr><td style="padding:8px 12px;font-family:${FONT};font-size:12px;line-height:1.5;color:${colours.text};">
      ${title ? `<div style="font-weight:700;margin-bottom:3px;">${escapeHtml(title)}</div>` : ''}
      ${html || escapeHtml(text)}
    </td></tr>
  </table>`;
}

/** Big action buttons side by side (stack on a narrow phone): buttons = [{ label, href, tone }]. */
export function mailButtons(buttons) {
  const cells = buttons
    .map((button) => {
      const colours = toneOf(button.tone);
      return `
        <td style="padding:4px 6px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td align="center" bgcolor="${colours.solid}" style="border-radius:6px;">
              <a href="${escapeHtml(button.href)}" target="_blank" style="display:inline-block;background:${colours.solid};border-top:10px solid ${colours.solid};border-bottom:10px solid ${colours.solid};border-left:28px solid ${colours.solid};border-right:28px solid ${colours.solid};font-family:${FONT};font-size:14px;line-height:18px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:6px;"><font color="#ffffff">${escapeHtml(button.label)}</font></a>
            </td>
          </tr></table>
        </td>`;
    })
    .join('');
  return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto;"><tr>${cells}</tr></table>`;
}

/** The amount (left) and its details (right) side by side in one block: facts as for mailFacts. */
export function mailSummary({ highlight, facts, columns = 3 }) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>
      <td valign="top" width="230" style="width:230px;padding-right:14px;">${mailHighlight(highlight)}</td>
      <td valign="top">${mailFacts(facts, columns)}</td>
    </tr>
  </table>`;
}

/** A plain text link line, e.g. "Open the PO in EagleView". */
export const mailLink = (label, href) =>
  `<a href="${escapeHtml(href)}" target="_blank" style="font-family:${FONT};font-size:13px;color:${MAIL_COLORS.brand};font-weight:600;text-decoration:none;">${escapeHtml(label)} &rarr;</a>`;

/** A paragraph of plain text. */
export const mailText = (text, { muted = false, size = 14 } = {}) =>
  `<p style="margin:0 0 10px 0;font-family:${FONT};font-size:${size}px;line-height:1.6;color:${muted ? MAIL_COLORS.muted : MAIL_COLORS.text};">${escapeHtml(text)}</p>`;

function companyLines(company) {
  if (!company) return '';
  // the city / PIN are added only when the address lines do not already hold them
  const street = [company.addr1, company.addr2].filter(Boolean).join(', ');
  const extra = [company.city, company.pin].filter((part) => part && !street.toUpperCase().includes(String(part).toUpperCase()));
  const address = [street, ...extra].filter(Boolean).join(', ');
  const lines = [
    company.legalName && `<strong style="color:${MAIL_COLORS.text};">${escapeHtml(company.legalName)}</strong>`,
    address && escapeHtml(address),
    company.gstin && `GSTIN ${escapeHtml(company.gstin)}${company.name ? ` &middot; ${escapeHtml(company.name)} (${escapeHtml(company.code)})` : ''}`,
  ].filter(Boolean);
  return lines.join('<br>');
}

/**
 * The whole mail.
 *   title     - the big heading in the header bar ("Purchase Order Approval")
 *   subtitle  - one line under it ("PO-2026-0001 · Rs. 5,546.00")
 *   badge     - { label, tone } shown at the right of the header
 *   preheader - the grey preview text Gmail / Outlook show next to the subject
 *   blocks    - the body: strings from mailSection(...) (each is a <tr>)
 *   company   - ourGst() result (name / address / GSTIN in the footer)
 *   footerNote - the small line at the very bottom
 */
export function mailLayout({ title, subtitle, badge, preheader = '', blocks = [], company, footerNote }) {
  const note = footerNote || 'This is an automated message from EagleView. Please do not reply to this e-mail.';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<title>${escapeHtml(title)}</title>
<!--[if mso]><style>table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;border-collapse:collapse;}body,table,td,div,p,a,span{font-family:'Segoe UI',Arial,sans-serif !important;}</style><![endif]-->
</head>
<body style="margin:0;padding:0;background:${MAIL_COLORS.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;background:${MAIL_COLORS.page};">
  <tr><td align="center" style="padding:16px 10px;">
    <!--[if mso]><table role="presentation" width="${MAIL_WIDTH}" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td width="${MAIL_WIDTH}"><![endif]-->
    <table role="presentation" width="${MAIL_WIDTH}" cellpadding="0" cellspacing="0" style="width:${MAIL_WIDTH}px;max-width:100%;background:${MAIL_COLORS.card};border-radius:14px;overflow:hidden;border:1px solid ${MAIL_COLORS.line};">
      <tr><td bgcolor="${MAIL_COLORS.brand}" style="background:${MAIL_COLORS.brand};background-image:linear-gradient(135deg,#0369a1 0%,#0b4f7a 100%);padding:14px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td valign="middle">
            <div>${mailBrandHtml()}</div>
            <div style="font-family:${FONT};font-size:17px;font-weight:700;color:#ffffff;margin-top:8px;">${escapeHtml(title)}${subtitle ? `<span style="font-size:13px;font-weight:400;color:#e0f2fe;"> &nbsp;&middot;&nbsp; ${escapeHtml(subtitle)}</span>` : ''}</div>
          </td>
          ${badge ? `<td valign="middle" align="right" style="padding-left:12px;">${mailBadge(badge.label, badge.tone)}</td>` : ''}
        </tr></table>
      </td></tr>
      ${blocks.join('\n')}
      <tr><td style="padding:16px 24px 0 24px;"></td></tr>
      <tr><td style="background:${MAIL_COLORS.stripe};border-top:1px solid ${MAIL_COLORS.line};padding:12px 24px;font-family:${FONT};font-size:12px;line-height:1.6;color:${MAIL_COLORS.muted};">
        ${companyLines(company)}
        <div style="margin-top:${company ? '10px' : '0'};color:${MAIL_COLORS.faint};font-size:11px;">${escapeHtml(note)}</div>
      </td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr>
</table>
</body>
</html>`;
}
