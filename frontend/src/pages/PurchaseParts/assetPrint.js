// Printed papers of Asset Management: QR labels to stick on the assets, the handover slip an employee signs when
// given assets, and the exit clearance list of what an employee still holds.
import qrcode from 'qrcode-generator';
import { escapeHtml, printHtml } from '@/components/FreightForwarding/AirExportParts/printHtml';
import { getUser } from '@/services/session';
import { poNumberOf } from './assetStock';
import { INVOICE_HEAD, letterHead } from './letterHead';
import { purchaseApi } from './purchaseApi';
import { rupees, ukDate } from './purchaseFormat';

const COMPANY = INVOICE_HEAD.name;

const todayText = () => ukDate(new Date());
const showDay = (value) => (value ? ukDate(value) : '');
const userName = () => {
  const user = getUser();
  return user.fullName || user.name || user.username || '';
};
const two = (number) => String(number).padStart(2, '0');
const nowText = () => {
  const now = new Date();
  return `${todayText()} ${two(now.getHours())}:${two(now.getMinutes())}`;
};
// a reference for the printed paper, e.g. HS-20261222-1325, so a signed copy can be told apart from a reprint
const refNo = (prefix) => {
  const now = new Date();
  return `${prefix}-${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
};

// Settings > Company Profile, read once; where it is empty the tax invoice details are used
let companyHead = null;
async function headOfCompany() {
  if (companyHead) return companyHead;
  let company = {};
  try {
    company = (await purchaseApi.companyProfile())?.data || {};
  } catch {
    // no profile: the invoice details below
  }
  companyHead = letterHead(company);
  return companyHead;
}

/** Where a scanned label leads: the Asset Management page, which opens that asset's history. */
export const assetLink = (asset, origin = window.location.origin) =>
  `${origin}/asset-management?asset=${encodeURIComponent(asset.assetTag || asset.id)}`;

/** A QR code as an SVG tag that takes the size its CSS gives it. */
export function qrSvg(text) {
  const code = qrcode(0, 'M');
  code.addData(text);
  code.make();
  return code.createSvgTag({ cellSize: 2, margin: 4, scalable: true });
}

const page = (title, css, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}${css}</style></head><body>${body}</body></html>`;

// ---- QR labels -------------------------------------------------------------------------------------------------

const LABEL_CSS = `@page{size:A4;margin:8mm}
.sheet{display:grid;grid-template-columns:repeat(3,1fr);gap:3mm}
.label{display:flex;gap:2.5mm;align-items:center;border:1px dashed #999;border-radius:2mm;padding:2.5mm;height:30mm;box-sizing:border-box;break-inside:avoid;overflow:hidden}
.label svg{width:24mm;height:24mm;flex:none}
.co{font-size:6.5pt;font-weight:700;letter-spacing:.2px}.tag{font-size:12pt;font-weight:700;margin:1mm 0}
.name{font-size:7.5pt;font-weight:700;line-height:1.2;max-height:2.4em;overflow:hidden}.small{font-size:6.5pt;color:#333;margin-top:1mm}`;

const labelHtml = (asset, origin) => `<div class="label">${qrSvg(assetLink(asset, origin))}<div>
<div class="co">${COMPANY}</div><div class="tag">${escapeHtml(asset.assetTag || 'NO TAG')}</div>
<div class="name">${escapeHtml(asset.assetName)}</div>
<div class="small">${escapeHtml(poNumberOf(asset) || '')}${asset.inwardDate ? ' &middot; ' + showDay(asset.inwardDate) : ''}</div></div></div>`;

/** The label sheet: three labels a row on A4, each with a QR code that opens the asset on scanning. */
export const labelsHtml = (assets, origin = window.location.origin) =>
  page('Asset Labels', LABEL_CSS, `<div class="sheet">${assets.map((asset) => labelHtml(asset, origin)).join('')}</div>`);

export const printAssetLabels = (assets) => printHtml(labelsHtml(assets));

// ---- handover slip and exit clearance --------------------------------------------------------------------------

const SLIP_CSS = `@page{size:A4;margin:14mm}body{font-size:10pt}
.hd{text-align:center;border-bottom:1.5px solid #000;padding-bottom:2mm}.co{font-size:15pt;font-weight:700}.ad{font-size:8.5pt;margin-top:.8mm}
.ti{font-size:12pt;font-weight:700;text-align:center;margin:4mm 0 5mm;text-decoration:underline}
.blank{display:inline-block;min-width:38mm;border-bottom:1px solid #000}.foot{margin-top:10mm;font-size:7.5pt;color:#444}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:1.5mm 8mm;margin-bottom:5mm}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #444;padding:1.6mm 2mm;text-align:left;vertical-align:top}
th{background:#e9eef3}.r{text-align:right}.box{width:5mm;height:5mm;border:1px solid #444;display:inline-block}
.note{margin:6mm 0 16mm;line-height:1.5}.signs{display:flex;justify-content:space-between;gap:10mm}
.sign{flex:1;border-top:1px solid #000;padding-top:1.5mm;text-align:center}`;

// a pair with value null is a line to fill in by hand (employee code, mobile and the like)
const metaHtml = (pairs) => `<div class="meta">${pairs.map(([label, value]) =>
  `<div><b>${label}:</b> ${value === null ? '<span class="blank"></span>' : escapeHtml(value || '-')}</div>`).join('')}</div>`;

const headHtml = (head) => `<div class="hd"><div class="co">${escapeHtml(head.name)}</div>
<div class="ad">${escapeHtml([head.line1, head.line2].filter(Boolean).join(', '))}</div>
<div class="ad">${[['Phone', head.phone], ['Email', head.email], ['GSTIN', head.gstin], ['CIN', head.cin]]
    .filter(([, value]) => value).map(([label, value]) => `${label}: ${escapeHtml(value)}`).join(' &nbsp;|&nbsp; ')}</div></div>`;

const footHtml = () => `<div class="foot">Printed by ${escapeHtml(userName() || '-')} on ${nowText()} from EagleView 360</div>`;

const signsHtml = (names) => `<div class="signs">${names.map((name) => `<div class="sign">${escapeHtml(name)}</div>`).join('')}</div>`;

const totalValue = (assets) => assets.reduce((sum, asset) => sum + (Number(asset.purchaseValue) || 0), 0);

/** Handover slip: the assets given, to whom and when, with a line for the employee to sign. */
export function handoverHtml({ assets, assignedTo, department, date }, head = letterHead({})) {
  const rows = assets.map((asset, index) => `<tr><td>${index + 1}</td><td><b>${escapeHtml(asset.assetTag || '')}</b></td>
<td>${escapeHtml(asset.assetName)}</td><td>${escapeHtml(poNumberOf(asset))}</td><td></td><td class="r">${asset.purchaseValue ? rupees(asset.purchaseValue) : ''}</td></tr>`).join('');
  return page('Asset Handover Slip', SLIP_CSS, `${headHtml(head)}<div class="ti">ASSET HANDOVER SLIP</div>
${metaHtml([['Slip No.', refNo('HS')], ['Date', date ? ukDate(date) : todayText()], ['Employee', assignedTo], ['Employee Code', null],
    ['Department', department], ['Designation', null], ['Mobile', null], ['Number of assets', String(assets.length)]])}
<table><thead><tr><th>Sr.</th><th>Asset Code</th><th>Asset</th><th>PO No.</th><th>Serial No. / Condition</th><th class="r">Value</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><th colspan="5">Total</th><th class="r">${rupees(totalValue(assets))}</th></tr></tfoot></table>
<p class="note">I have received the above asset(s) in good working condition. I will take proper care of them and return them
to the company when asked, or before my last working day.</p>
${signsHtml(['Received by (Employee)', 'Handed over by' + (userName() ? ' - ' + userName() : ''), 'Approved by'])}${footHtml()}`);
}

export const printHandoverSlip = async (details) => printHtml(handoverHtml(details, await headOfCompany()));

/** Exit clearance: every asset an employee still holds, with a box to tick as each comes back. */
export function clearanceHtml(employee, assets, head = letterHead({})) {
  const rows = assets.map((asset, index) => `<tr><td>${index + 1}</td><td><b>${escapeHtml(asset.assetTag || '')}</b></td>
<td>${escapeHtml(asset.assetName)}</td><td>${escapeHtml(asset.assignedDepartment || '')}</td><td>${showDay(asset.assignedDate)}</td>
<td style="text-align:center"><span class="box"></span></td><td></td></tr>`).join('');
  const list = assets.length
    ? `<table><thead><tr><th>Sr.</th><th>Asset Code</th><th>Asset</th><th>Department</th><th>Given On</th><th>Returned</th><th>Remarks</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p><b>No company assets are with this employee.</b></p>';
  const departments = [...new Set(assets.map((asset) => asset.assignedDepartment).filter(Boolean))].join(', ');
  return page('Asset Clearance', SLIP_CSS, `${headHtml(head)}<div class="ti">ASSET CLEARANCE (EXIT)</div>
${metaHtml([['Ref No.', refNo('EC')], ['Date', todayText()], ['Employee', employee], ['Employee Code', null],
    ['Department', departments], ['Last Working Day', null], ['Assets held', String(assets.length)], ['Value', rupees(totalValue(assets))]])}
${list}
<p class="note">All the assets listed above have been returned in working condition, except as noted in Remarks.</p>
${signsHtml(['Employee', 'Checked by (Admin / IT)', 'Approved by'])}${footHtml()}`);
}

export const printClearance = async (employee, assets) => printHtml(clearanceHtml(employee, assets, await headOfCompany()));
