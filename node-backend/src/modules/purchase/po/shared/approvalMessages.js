import {
  escapeHtml,
  mailBlock,
  mailBrandHtml,
  mailButtons,
  mailDate,
  mailLayout,
  mailMoney,
  mailMoneyCell,
  mailNote,
  mailSection,
  mailSummary,
  mailTable,
} from '../../../../utils/mail/mailLayout.js';
import { actionLink } from './approvalLinks.js';

// The texts of the approval request to the director (e-mail / WhatsApp) and the pages an approval link opens.

const PRICE_SAME_TOLERANCE_PCT = 0.5;

const lineTotalOf = (item) => {
  const base = Number(item.quantity) * Number(item.unitPrice);
  return base + base * (Number(item.gstRate || 0) / 100);
};

/** How the price compares with the last approved purchase: { pct, tone, text } (null = first time bought). */
function priceChange(item, history) {
  if (!history || !history.lastPrice) return null;
  const pct = ((Number(item.unitPrice) - history.lastPrice) / history.lastPrice) * 100;
  if (Math.abs(pct) < PRICE_SAME_TOLERANCE_PCT) return { pct: 0, tone: 'muted', text: 'Same price as last time' };
  const rounded = Math.abs(pct).toFixed(1);
  return pct > 0
    ? { pct, tone: 'danger', text: `&#9650; ${rounded}% costlier than last time` }
    : { pct, tone: 'success', text: `&#9660; ${rounded}% cheaper than last time` };
}

const TONE_TEXT = { danger: '#b91c1c', success: '#15803d', muted: '#64748b' };

const distinctItemField = (items, key) =>
  [...new Set((items || []).map((item) => String(item[key] || '').trim()).filter(Boolean))].join(', ');

// the item name, then a small grey line with the last purchase and the price change
function itemCell(item, history) {
  const name = `<div style="font-weight:700;">${escapeHtml(item.itemName)}</div>`;
  if (!history) {
    return `${name}<div style="font-size:11px;color:#0369a1;margin-top:2px;font-weight:600;">First time bought - no earlier order</div>`;
  }
  const change = priceChange(item, history);
  const approved = history.lastStatus === 'Approved';
  const last = [
    `${approved ? 'Last bought' : 'Last ordered'} ${escapeHtml(mailDate(history.lastDate))}`,
    `@ ${escapeHtml(mailMoney(history.lastPrice))}`,
    history.lastVendor && `from ${escapeHtml(history.lastVendor)}`,
    history.lastPoNumber && `(${escapeHtml(history.lastPoNumber)}${approved ? '' : ' - ' + escapeHtml(history.lastStatus)})`,
  ]
    .filter(Boolean)
    .join(' ');
  const more = [
    `${history.timesBought} earlier order${history.timesBought === 1 ? '' : 's'}`,
    history.lowestPrice && history.timesBought > 1 && `lowest ${escapeHtml(mailMoney(history.lowestPrice))}`,
  ]
    .filter(Boolean)
    .join(' &middot; ');
  return `${name}
    <div style="font-size:11px;color:#64748b;margin-top:2px;line-height:1.45;">${last} &middot; ${more}</div>
    ${change ? `<div style="font-size:11px;font-weight:700;margin-top:2px;color:${TONE_TEXT[change.tone]};">${change.text}</div>` : ''}`;
}

// one line on top of the items: how many cost more / less than last time, how many are new
function priceSummary(items, historyByName) {
  let costlier = 0;
  let cheaper = 0;
  let firstTime = 0;
  let extraVsLast = 0;
  for (const item of items) {
    const history = historyByName[item.itemName];
    if (!history) {
      firstTime += 1;
      continue;
    }
    const change = priceChange(item, history);
    if (change && change.pct > 0) costlier += 1;
    if (change && change.pct < 0) cheaper += 1;
    extraVsLast += (Number(item.unitPrice) - history.lastPrice) * Number(item.quantity);
  }
  const parts = [];
  if (costlier) parts.push(`<strong>${costlier}</strong> item${costlier === 1 ? '' : 's'} costlier than last time`);
  if (cheaper) parts.push(`<strong>${cheaper}</strong> cheaper`);
  if (firstTime) parts.push(`<strong>${firstTime}</strong> bought for the first time`);
  if (!parts.length) parts.push('All items at the same price as last time');
  const difference =
    Math.abs(extraVsLast) >= 1
      ? ` At last time's prices this order would be ${escapeHtml(mailMoney(Math.abs(extraVsLast)))} ${extraVsLast > 0 ? 'cheaper' : 'costlier'}.`
      : '';
  return mailNote({ tone: costlier ? 'warning' : 'success', html: '<strong>Price check:</strong> ' + parts.join(', ') + '.' + difference });
}

// under the amount: the quantities added up ("3 items (2 different)" for 2 keyboards + 1 laptop); a quantity with a
// fraction (kg, litres) cannot be counted as items, so then it says "Total qty 2.5 - 2 different items"
function itemCountText(items) {
  const lines = items.length;
  const totalQty = items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const different = lines === 1 ? '' : ` (${lines} different)`;
  if (!Number.isInteger(totalQty)) return escapeHtml(`Total qty ${Number(totalQty.toFixed(3))} - ${lines} different item${lines === 1 ? '' : 's'}`);
  return escapeHtml(`${totalQty} item${totalQty === 1 ? '' : 's'}${totalQty === lines ? '' : different}`);
}

function itemsTable(items, historyByName, po) {
  const rows = items.map((item) => [
    itemCell(item, historyByName[item.itemName]),
    escapeHtml(item.department || '-'),
    escapeHtml(item.employeeName || '-'),
    escapeHtml(item.quantity),
    mailMoneyCell(item.unitPrice),
    `${escapeHtml(item.gstRate || 0)}%`,
    `<strong>${mailMoneyCell(lineTotalOf(item))}</strong>`,
  ]);
  return mailTable({
    columns: [
      { label: 'Item & last purchase' },
      { label: 'Department', width: 105 },
      { label: 'Employee', width: 105 },
      { label: 'Qty', align: 'center', width: 45 },
      { label: 'Rate', align: 'right', nowrap: true, width: 95 },
      { label: 'GST', align: 'center', width: 45 },
      { label: 'Amount', align: 'right', nowrap: true, width: 100 },
    ],
    rows,
    footer: [['Grand total', '', '', '', '', '', mailMoneyCell(po.totalAmount)]],
  });
}

/**
 * The approval request e-mail (new PO, and the reminder when it is sent again).
 *   po, vendor, items       - the PO, its vendor and its item rows
 *   historyByName           - { itemName: { lastPrice, lastDate, lastVendor, lastPoNumber, timesBought, lowestPrice } }
 *   linkBase, directorEmail - for the signed Approve / Reject / Hold links (of the PO's current approval round)
 *   company                 - ourGst() (footer)
 *   kind                    - 'new', 'reminder' (sent again) or 'updated' (the PO was modified)
 * Returns { subject, html }.
 */
export function poApprovalMail({ po, vendor, items, historyByName, linkBase, directorEmail, company, kind = 'new' }) {
  const amount = mailMoney(po.totalAmount);
  const round = po.approvalRound || 1;
  const link = (action) => actionLink(linkBase, po.id, action, directorEmail, round);
  const reminder = kind === 'reminder';
  const updated = kind === 'updated';
  const priorityTone = /high|urgent/i.test(po.priority || '') ? 'danger' : 'brand';
  const blocks = [
    updated
      ? mailBlock(mailNote({ tone: 'warning', html: '<strong>This PO was changed.</strong> This request replaces the earlier one - the buttons of the earlier e-mail no longer work.' }))
      : '',
    mailBlock(
      mailSummary({
        highlight: {
          label: reminder ? 'Waiting for your decision' : 'Amount to approve',
          value: amount,
          note: itemCountText(items),
          tone: reminder ? 'warning' : 'brand',
        },
        facts: [
          { label: 'Vendor', value: vendor && vendor.vendorName },
          { label: 'Vendor GSTIN', value: vendor && vendor.gstNumber },
          { label: 'Department', value: distinctItemField(items, 'department') },
          { label: 'Employee', value: distinctItemField(items, 'employeeName') },
          { label: 'Date', value: mailDate(po.date || po.createdAt) },
          { label: 'Branch', value: po.branch },
          { label: 'Category', value: po.category },
          {
            label: 'Priority',
            html: `<span style="color:${priorityTone === 'danger' ? '#b91c1c' : '#0369a1'};">${escapeHtml(po.priority || 'Normal')}</span>`,
          },
          { label: 'Quotation', html: po.quoteFilePath ? 'Attached in EagleView' : 'Not attached' },
          { label: 'Remarks', value: po.justification, wide: true },
        ],
      }),
    ),
    mailSection('Items', priceSummary(items, historyByName) + '<div style="height:8px;"></div>' + itemsTable(items, historyByName, po)),
    mailBlock(
      `<div style="text-align:center;padding:4px 0;">${mailButtons([
        { label: 'Approve', href: link('Approve'), tone: 'success' },
        { label: 'Reject', href: link('Reject'), tone: 'danger' },
        { label: 'Hold', href: link('Hold'), tone: 'warning' },
      ])}</div>`,
    ),
  ];
  let subjectPrefix = '';
  if (reminder) subjectPrefix = 'Reminder: ';
  if (updated) subjectPrefix = 'Updated: ';
  let badge = { label: 'Pending', tone: 'warning' };
  if (reminder) badge = { label: 'Reminder', tone: 'warning' };
  if (updated) badge = { label: 'Updated', tone: 'brand' };
  return {
    subject: `${subjectPrefix}Approval needed - ${po.poNumber} - ${amount}`,
    html: mailLayout({
      title: 'Purchase Order Approval',
      subtitle: `${po.poNumber} · ${amount}`,
      badge,
      preheader: `${po.poNumber}: ${amount} to ${vendor ? vendor.vendorName : 'vendor'} - approve, reject or hold`,
      blocks,
      company,
    }),
  };
}

export const approvalWhatsappItemLine = (item) => {
  const meta = [item.department && `Dept: ${item.department}`, item.employeeName && `Emp: ${item.employeeName}`].filter(Boolean).join(', ');
  return `▫️ *${item.itemName}*${meta ? ` [${meta}]` : ''} (Qty: ${item.quantity} @ ₹${Number(item.unitPrice).toFixed(2)})`;
};

const whatsappTitle = (kind) => {
  if (kind === 'reminder') return '🔁 REMINDER: ';
  if (kind === 'updated') return '✏️ UPDATED: ';
  return '⚠️ ';
};

export const approvalWhatsappText = ({ po, vendor, itemsString, backendUrl, directorPhone, kind = 'new' }) =>
  `*${whatsappTitle(kind)}PURCHASE ORDER APPROVAL*\n\n*📌 PO Number:* ${po.poNumber}\n*🏢 Vendor:* ${vendor ? vendor.vendorName : 'N/A'}\n*💰 Total Amount:* ₹${Number(po.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\n*📝 Remarks:* ${po.justification || 'N/A'}\n\n*📦 ORDER ITEMS:*\n${itemsString}\n\n--------------------------------------\n*⚡ ACTION REQUIRED*\n\n✅ *APPROVE:*\n👉 ${actionLink(backendUrl, po.id, 'Approve', directorPhone, po.approvalRound || 1)}\n\n❌ *REJECT:*\n👉 ${actionLink(backendUrl, po.id, 'Reject', directorPhone, po.approvalRound || 1)}\n\n⏸️ *HOLD:*\n👉 ${actionLink(backendUrl, po.id, 'Hold', directorPhone, po.approvalRound || 1)}\n--------------------------------------`;

// ---- the pages the Approve / Reject / Hold links open (a browser page, so a <style> sheet is fine) -------------

const ACTION_LOOK = {
  Approve: { verb: 'Approve', done: 'Approved', colour: '#15803d', soft: '#dcfce7', mark: '&#10003;' },
  Reject: { verb: 'Reject', done: 'Rejected', colour: '#c62828', soft: '#fee2e2', mark: '&#10005;' },
  Hold: { verb: 'Put on hold', done: 'On hold', colour: '#b45309', soft: '#fef3c7', mark: '&#10073;&#10073;' },
};

const pageShell = (title, inner) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #eef3f8;
    font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; }
  .card { width: 92%; max-width: 460px; background: #fff; border: 1px solid #d7e3ee; border-radius: 14px; overflow: hidden; }
  .head { background: linear-gradient(135deg, #0369a1 0%, #0b4f7a 100%); padding: 18px 22px; color: #fff; }
  .head h1 { margin: 10px 0 0; font-size: 19px; font-weight: 700; }
  .body { padding: 22px; }
  .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; margin-bottom: 16px; }
  .facts div span { display: block; font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: .5px; }
  .facts div b { font-size: 14px; }
  .mark { width: 72px; height: 72px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
    margin: 4px auto 14px; font-size: 32px; font-weight: 800; }
  .center { text-align: center; }
  p { margin: 0 0 12px; font-size: 14px; line-height: 1.6; color: #334155; }
  label { display: block; font-size: 12px; font-weight: 600; color: #0b4f7a; margin-bottom: 4px; }
  textarea { width: 100%; box-sizing: border-box; min-height: 74px; border: 1px solid #94a3b8; border-radius: 6px;
    padding: 8px 10px; font: inherit; font-size: 14px; resize: vertical; }
  button { width: 100%; margin-top: 14px; border: 0; border-radius: 8px; padding: 13px; font-size: 15px; font-weight: 700;
    color: #fff; cursor: pointer; }
  .small { font-size: 12px; color: #64748b; margin-top: 12px; }
</style>
</head>
<body><div class="card">${inner}</div></body>
</html>`;

const pageHead = (title) => `<div class="head">${mailBrandHtml()}<h1>${escapeHtml(title)}</h1></div>`;

const poFacts = (po) => {
  const department = distinctItemField(po.items, 'department');
  const employee = distinctItemField(po.items, 'employeeName');
  return `<div class="facts">
  <div><span>PO number</span><b>${escapeHtml(po.poNumber)}</b></div>
  <div><span>Amount</span><b>${escapeHtml(mailMoney(po.totalAmount))}</b></div>
  <div><span>Vendor</span><b>${escapeHtml((po.Vendor && po.Vendor.vendorName) || '-')}</b></div>
  <div><span>Status now</span><b>${escapeHtml(po.status)}</b></div>
  ${department ? `<div><span>Department</span><b>${escapeHtml(department)}</b></div>` : ''}
  ${employee ? `<div><span>Employee</span><b>${escapeHtml(employee)}</b></div>` : ''}
</div>`;
};

/** Opened from the e-mail: nothing is changed yet - the director confirms with the button (a POST). */
export function confirmActionPage(po, action) {
  const look = ACTION_LOOK[action];
  return pageShell(
    `${look.verb} ${po.poNumber}`,
    `${pageHead(`${look.verb} this purchase order?`)}
    <div class="body">
      ${poFacts(po)}
      <form method="post">
        <label for="remarks">Remark (optional)</label>
        <textarea id="remarks" name="remarks" maxlength="500" placeholder="A note for the purchase team"></textarea>
        <button type="submit" style="background:${look.colour};">${escapeHtml(look.verb)} ${escapeHtml(po.poNumber)}</button>
      </form>
      <p class="small center">Not you, or a different decision? Just close this page - nothing has changed yet.</p>
    </div>`,
  );
}

/** After the decision was saved. */
export function actionResultPage(po, action) {
  const look = ACTION_LOOK[action];
  return pageShell(
    `PO ${po.status}`,
    `${pageHead(`Purchase order ${look.done.toLowerCase()}`)}
    <div class="body center">
      <div class="mark" style="background:${look.soft};color:${look.colour};">${look.mark}</div>
      ${poFacts(po)}
      <p>Your decision is saved in EagleView. You can close this page.</p>
    </div>`,
  );
}

/** A link that cannot be used (expired, not valid, already decided ...). */
export function linkProblemPage(title, message) {
  return pageShell(
    title,
    `${pageHead(title)}<div class="body center">
      <div class="mark" style="background:#f1f5f9;color:#475569;">!</div>
      <p>${escapeHtml(message)}</p>
    </div>`,
  );
}

export const alreadyDecidedText = (po) => `PO ${po.poNumber} is already ${po.status}. No change made.`;
