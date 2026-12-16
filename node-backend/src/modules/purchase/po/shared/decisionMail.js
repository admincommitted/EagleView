import {
  MAIL_COLORS,
  escapeHtml,
  mailBlock,
  mailButtons,
  mailDate,
  mailFacts,
  mailLayout,
  mailMoney,
  mailMoneyCell,
  mailNote,
  mailSection,
  mailTable,
} from '../../../../utils/mail/mailLayout.js';

// The mail to the person who raised a PO once the director approved, rejected or held it: what was decided, by
// which e-mail id / user and when, the director's remark, a shipment-style progress line, the PO and its items, and a
// button that opens the PO in EagleView. Outlook-safe like every EagleView mail (tables, inline styles, no images).

const FONT = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const DECISIONS = {
  Approved: {
    tone: 'success',
    solid: '#15803d',
    soft: '#dcfce7',
    text: '#14532d',
    mark: '&#10003;',
    word: 'Approved',
    headline: 'Your purchase order has been approved',
    next: 'You can go ahead and place the order with the vendor.',
  },
  Rejected: {
    tone: 'danger',
    solid: '#c62828',
    soft: '#fee2e2',
    text: '#7f1d1d',
    mark: '&#10005;',
    word: 'Rejected',
    headline: 'Your purchase order has been rejected',
    next: 'This PO is closed. If the purchase is still needed, raise a new PO with the changes the director asked for.',
  },
  Hold: {
    tone: 'warning',
    solid: '#b45309',
    soft: '#fef3c7',
    text: '#78350f',
    mark: '&#10074;&#10074;',
    word: 'On hold',
    headline: 'Your purchase order is on hold',
    next: 'The director has paused this PO. Change it in EagleView if needed - it then goes for approval again.',
  },
};

const lineTotalOf = (item) => {
  const base = Number(item.quantity) * Number(item.unitPrice);
  return base + base * (Number(item.gstRate || 0) / 100);
};

/** 02 Dec 2026, 11:05 am (India time) */
function mailDateTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

// the big coloured box on top: a round mark, what happened, who decided and when
function decisionBanner(look, decidedBy, decidedAt) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:separate;background:${look.soft};border:1px solid ${look.solid};border-radius:10px;">
    <tr>
      <td width="64" valign="middle" style="width:64px;padding:14px 0 14px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td width="44" height="44" align="center" valign="middle" bgcolor="${look.solid}" style="width:44px;height:44px;border-radius:22px;background:${look.solid};font-family:${FONT};font-size:20px;font-weight:700;color:#ffffff;line-height:44px;">${look.mark}</td>
        </tr></table>
      </td>
      <td valign="middle" style="padding:14px 16px 14px 12px;font-family:${FONT};">
        <div style="font-size:17px;font-weight:700;color:${look.text};">${escapeHtml(look.headline)}</div>
        <div style="font-size:12px;color:${look.text};margin-top:3px;">
          ${escapeHtml(look.word)} by <strong>${escapeHtml(decidedBy)}</strong>${decidedAt ? ` &middot; ${escapeHtml(mailDateTime(decidedAt))}` : ''}
        </div>
      </td>
    </tr>
  </table>`;
}

// Raised -> Sent for approval -> decision, like a shipment tracking bar: each step a thick coloured bar with its name
// and date under it (bars and text only - Outlook draws no round dots)
function progressLine(look, po) {
  const steps = [
    { label: 'PO raised', when: mailDate(po.date || po.createdAt), mark: '&#10003;' },
    { label: 'Sent for approval', when: mailDate(po.submittedAt || po.createdAt), mark: '&#10003;' },
    { label: look.word, when: mailDate(po.actionAt), mark: look.mark, final: true },
  ];
  const cells = steps
    .map((step, index) => {
      const colour = step.final ? look.solid : MAIL_COLORS.brand;
      const gap = index === steps.length - 1 ? 0 : 6;
      return `
      <td width="33%" valign="top" style="width:33%;padding:0 ${gap}px 0 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr>
          <td bgcolor="${colour}" height="5" style="height:5px;background:${colour};font-size:1px;line-height:1px;">&nbsp;</td>
        </tr><tr>
          <td style="padding:7px 0 0 0;font-family:${FONT};">
            <div style="font-size:12px;font-weight:700;color:${colour};">${step.mark}&nbsp; ${escapeHtml(step.label)}</div>
            <div style="font-size:11px;color:${MAIL_COLORS.muted};margin-top:1px;">${escapeHtml(step.when)}</div>
          </td>
        </tr></table>
      </td>`;
    })
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;"><tr>${cells}</tr></table>`;
}

const distinctItemField = (items, key) =>
  [...new Set((items || []).map((item) => String(item[key] || '').trim()).filter(Boolean))].join(', ');

function itemsTable(items, po) {
  return mailTable({
    columns: [
      { label: 'Item' },
      { label: 'Department', width: 105 },
      { label: 'Employee', width: 105 },
      { label: 'Qty', align: 'center', width: 45 },
      { label: 'Rate', align: 'right', nowrap: true, width: 95 },
      { label: 'GST', align: 'center', width: 45 },
      { label: 'Amount', align: 'right', nowrap: true, width: 100 },
    ],
    rows: items.map((item) => [
      `<strong>${escapeHtml(item.itemName)}</strong>`,
      escapeHtml(item.department || '-'),
      escapeHtml(item.employeeName || '-'),
      escapeHtml(item.quantity),
      mailMoneyCell(item.unitPrice),
      `${escapeHtml(item.gstRate || 0)}%`,
      `<strong>${mailMoneyCell(lineTotalOf(item))}</strong>`,
    ]),
    footer: [['Grand total', '', '', '', '', '', mailMoneyCell(po.totalAmount)]],
  });
}

/**
 * The decision mail to the PO's creator.
 *   po        - the decided PO (status Approved / Rejected / Hold, actionAt, createdByName)
 *   vendor    - its vendor, items - its item rows
 *   decidedBy - the e-mail id (link) or user (EagleView screen) that decided
 *   note      - the director's remark ('' = none)
 *   poLink    - the PO's page in EagleView
 *   company   - ourGst() for the footer
 * Returns { subject, html }.
 */
export function poDecisionMail({ po, vendor, items, decidedBy, note, poLink, company }) {
  const look = DECISIONS[po.status] || DECISIONS.Hold;
  const amount = mailMoney(po.totalAmount);
  const greeting = po.createdByName ? `Hello ${po.createdByName},` : 'Hello,';
  const blocks = [
    mailBlock(
      `<div style="font-family:${FONT};font-size:14px;color:${MAIL_COLORS.text};margin-bottom:10px;">${escapeHtml(greeting)} here is the decision on purchase order <strong>${escapeHtml(po.poNumber)}</strong>.</div>` +
        decisionBanner(look, decidedBy, po.actionAt),
    ),
    note
      ? mailBlock(mailNote({ tone: look.tone, html: `<strong>Director's remark:</strong> ${escapeHtml(note)}` }))
      : '',
    mailSection('Approval progress', progressLine(look, po)),
    mailSection(
      'Purchase order',
      mailFacts(
        [
          { label: 'PO number', value: po.poNumber },
          { label: 'Amount', value: amount },
          { label: 'Vendor', value: vendor && vendor.vendorName },
          { label: 'Vendor GSTIN', value: vendor && vendor.gstNumber },
          { label: 'Department', value: distinctItemField(items, 'department') },
          { label: 'Employee', value: distinctItemField(items, 'employeeName') },
          { label: 'Branch', value: po.branch },
          { label: 'Category', value: po.category },
          { label: 'Priority', value: po.priority || 'Normal' },
          { label: 'Raised on', value: mailDate(po.date || po.createdAt) },
          { label: 'Raised by', value: po.createdByName || po.createdByEmail },
          { label: 'Purpose', value: po.justification, wide: true },
        ],
        3,
      ),
    ),
    mailSection('Items', itemsTable(items, po)),
    mailBlock(
      `<div style="font-family:${FONT};font-size:13px;line-height:1.5;color:${MAIL_COLORS.text};padding:2px 0 10px 0;"><strong>What next:</strong> ${escapeHtml(look.next)}</div>` +
        (poLink ? `<div style="text-align:center;padding:2px 0;">${mailButtons([{ label: 'Open PO in EagleView', href: poLink, tone: 'brand' }])}</div>` : ''),
    ),
  ];
  return {
    subject: `${look.word}: ${po.poNumber} - ${amount}${vendor ? ' - ' + vendor.vendorName : ''}`,
    html: mailLayout({
      title: `Purchase Order ${look.word}`,
      subtitle: `${po.poNumber} · ${amount}`,
      badge: { label: look.word, tone: look.tone },
      preheader: `${po.poNumber} ${look.word.toLowerCase()} by ${decidedBy}${note ? ': ' + note : ''}`,
      blocks,
      company,
      footerNote: 'You get this e-mail because you raised this purchase order in EagleView. Please do not reply to this e-mail.',
    }),
  };
}
