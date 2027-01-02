// The rules of the Validity Alerts list (Settings > Validity Alerts): what a line may hold, on which days it is told,
// and what the Shipping Bill checks say about it. No database and no clock here, so every rule can be tested.
import { randomUUID } from 'node:crypto';

const DAY_MS = 86400000;
const MAX_LEAD_DAYS = 180;
const MAX_LEADS = 8;
const LIMITS = { name: 80, note: 300, link: 250, schemeCodes: 30, userIds: 100, mailTo: 20 };
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const LINK = /^https?:\/\/[^\s]+$/i;

export const DEFAULT_LEADS = [15, 7, 3, 1];
export const AUDIENCE_GROUPS = ['ALL', 'EXPORT', 'IMPORT', 'ACCOUNTS', 'ADMIN'];
// what a line is checked against when a Shipping Bill is validated: nothing, a RoDTEP claim, a RoSCTL claim, or the
// scheme codes typed on the line
export const SB_CHECKS = ['', 'RODTEP', 'ROSCTL', 'CODES'];
// Drawback / EPCG / special advance authorisation with RoSCTL (ICEGATE advisory 06/2021)
const ROSCTL_SCHEMES = ['60', '61', '64', '65'];

// the list as it is before anyone has saved it: both schemes run till this day (DGFT notification 41/2026-27 and the
// Ministry of Textiles notification 12015/12/2026-TTP(Pt.1), both of 30.09.2026)
const firstLine = (id, name, sbCheck, note, link) => ({
  id, name, validTill: '2026-12-31', leads: DEFAULT_LEADS, groups: ['EXPORT', 'ADMIN'], userIds: [], mailTo: '', sbCheck, schemeCodes: [], note, link, isActive: true,
});
export const FIRST_LIST = [
  firstLine('rodtep', 'RoDTEP scheme', 'RODTEP', 'Extended by DGFT Notification 41/2026-27 of 30-09-2026.', 'https://content.dgft.gov.in/Website/dgftprod/be0b7ef2-e1e3-48a1-adc8-529ba4de48c5/RODTEP%20NOTIFICATION.pdf'),
  firstLine('rosctl', 'RoSCTL scheme (garments, made-ups)', 'ROSCTL', 'Extended by the Ministry of Textiles notification of 30-09-2026.', 'https://www.texmin.gov.in/static/uploads/2026/10/365e8e7dceff2e5dc594810e14624bfb.pdf'),
];

// the setting the list is saved under; the Shipping Bill builder reads the list too (the last day of RoDTEP)
export const LIST_KEY = 'VALIDITY_LIST';

const text = (value) => String(value ?? '').trim();
const listOf = (value) => (Array.isArray(value) ? value : []);
const unique = (values) => [...new Set(values)];

export function isRealDay(value) {
  const day = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const time = Date.parse(day);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === day;
}
export const daysLeft = (validTill, today) => Math.round((Date.parse(validTill) - Date.parse(today)) / DAY_MS);

/** The lines of the list as it is saved (JSON text); the first list while nobody has saved one. */
export function linesOfSaved(value) {
  try {
    const list = value ? JSON.parse(value) : null;
    return Array.isArray(list) ? list : FIRST_LIST;
  } catch {
    return FIRST_LIST;
  }
}

/**
 * The last day the list gives a scheme (yyyy-mm-dd): the latest date of its switched-on lines with this Shipping
 * Bill check ('RODTEP', 'ROSCTL'); '' when the list has no such line.
 */
export function lastDayOf(lines, sbCheck) {
  const days = listOf(lines)
    .filter((line) => line && line.isActive && line.sbCheck === sbCheck && isRealDay(line.validTill))
    .map((line) => line.validTill)
    .sort();
  return days.length ? days[days.length - 1] : '';
}
export const dashDay = (iso) => text(iso).split('-').reverse().join('-');
export const addressesOf = (value) => unique(text(value).split(/[,;\s]+/).filter(Boolean));
export const wrongAddresses = (value) => addressesOf(value).filter((address) => !EMAIL.test(address));

/** The line as it is saved, or { problem } with the first thing to put right. */
export function readLine(body, savedId) {
  const input = body || {};
  const name = text(input.name);
  if (!name) return { problem: 'Enter a name' };
  if (name.length > LIMITS.name) return { problem: `Name can be at most ${LIMITS.name} characters` };
  if (!isRealDay(input.validTill)) return { problem: 'Enter the Valid Till date' };

  const leads = unique(listOf(input.leads).map(Number)).sort((one, other) => other - one);
  if (!leads.length) return { problem: 'Enter on how many days before it should be told, e.g. 15, 7, 3, 1' };
  if (leads.length > MAX_LEADS) return { problem: `At most ${MAX_LEADS} reminders` };
  if (leads.some((lead) => !Number.isInteger(lead) || lead < 1 || lead > MAX_LEAD_DAYS)) return { problem: `Reminder days must be whole numbers from 1 to ${MAX_LEAD_DAYS}` };

  const groups = AUDIENCE_GROUPS.filter((group) => listOf(input.groups).includes(group));
  const userIds = unique(listOf(input.userIds).map(Number)).filter((id) => Number.isInteger(id) && id > 0).slice(0, LIMITS.userIds);
  const wrong = wrongAddresses(input.mailTo);
  if (wrong.length) return { problem: `Not an e-mail id: ${wrong.join(', ')}` };
  const mailTo = addressesOf(input.mailTo);
  if (mailTo.length > LIMITS.mailTo) return { problem: `At most ${LIMITS.mailTo} e-mail ids on one line` };
  if (!groups.length && !userIds.length && !mailTo.length) return { problem: 'Choose who is told: users, a group or an e-mail id' };

  const sbCheck = SB_CHECKS.includes(text(input.sbCheck)) ? text(input.sbCheck) : '';
  const schemeCodes = sbCheck === 'CODES' ? unique(listOf(input.schemeCodes).map(text).filter(Boolean)) : [];
  if (sbCheck === 'CODES' && !schemeCodes.length) return { problem: 'Enter the scheme code(s) to check on the Shipping Bill, e.g. 03, 21' };
  if (schemeCodes.some((code) => !/^\d{2}$/.test(code))) return { problem: 'A scheme code has 2 digits, e.g. 03' };
  if (schemeCodes.length > LIMITS.schemeCodes) return { problem: `At most ${LIMITS.schemeCodes} scheme codes` };

  const note = text(input.note);
  if (note.length > LIMITS.note) return { problem: `Note can be at most ${LIMITS.note} characters` };
  const link = text(input.link);
  if (link && (!LINK.test(link) || link.length > LIMITS.link)) return { problem: `Page link must start with http:// or https:// (at most ${LIMITS.link} characters)` };

  return {
    line: { id: savedId || randomUUID().slice(0, 8), name, validTill: text(input.validTill), leads, groups, userIds, mailTo: mailTo.join(', '), sbCheck, schemeCodes, note, link, isActive: input.isActive !== false },
  };
}

/**
 * The reminder due today: '15', '7' ... (the nearest one reached), '0' on the last day, 'over' after it, null when it
 * is not time yet. A day on which the server was off is made up for: with 9 days left the 15-day one is still due.
 */
export function reminderDue(line, today) {
  if (!line.isActive) return null;
  const left = daysLeft(line.validTill, today);
  if (left < 0) return 'over';
  if (left === 0) return '0';
  const reached = line.leads.filter((lead) => left <= lead);
  return reached.length ? String(Math.min(...reached)) : null;
}

// each reminder of each date is told once; a new date makes new keys, so it starts again
export const reminderKey = (line, reminder, way) => `validity:${line.id}:${line.validTill}:${reminder}:${way}`;

export function leftText(left) {
  if (left < 0) return `ended ${-left} day${left === -1 ? '' : 's'} ago`;
  if (left === 0) return 'last day today';
  return `${left} day${left === 1 ? '' : 's'} left`;
}

// the last week: the alert also runs in the Live Alerts strip, which shows what a named sender sends
const STRIP_DAYS = 7;

export function bellOf(line, today) {
  const left = daysLeft(line.validTill, today);
  const state = left < 0 ? `validity ended on ${dashDay(line.validTill)}` : `valid till ${dashDay(line.validTill)}`;
  return {
    title: `${line.name}: ${state}`,
    message: [`${leftText(left).replace(/^./, (letter) => letter.toUpperCase())}.`, line.note, 'Once it is renewed, the new date goes in Settings > Validity Alerts.'].filter(Boolean).join(' '),
    type: left <= 1 ? 'error' : 'warning',
    sentBy: left <= STRIP_DAYS ? 'Validity Alerts' : 'SYSTEM',
  };
}

const isYes = (value) => /^Y/i.test(text(value));
const pairOf = (row, itemKey) => `${text(row.invoiceSerialNumber)}/${text(row[itemKey])}`;

/** The items of a Shipping Bill (CACHE01) a line speaks of: "invoice/item" numbers. */
export function itemsClaiming(line, cache01) {
  const master = (cache01 && cache01.master) || {};
  const items = listOf(master.itemModel);
  if (line.sbCheck === 'RODTEP') {
    const claimed = listOf(master.infoType)
      .filter((row) => text(row.infoType).toUpperCase() === 'DTY' && text(row.infoQualifier).toUpperCase() === 'RDT' && text(row.infoCode).toUpperCase() === 'RODTEPY')
      .map((row) => pairOf(row, 'itemSerialNumber'));
    return unique(claimed);
  }
  if (line.sbCheck === 'ROSCTL') {
    return items.filter((item) => ROSCTL_SCHEMES.includes(text(item.schemeCode)) && isYes(item.rewardItem)).map((item) => pairOf(item, 'itemSerialNumberInvoice'));
  }
  if (line.sbCheck === 'CODES') {
    return items.filter((item) => line.schemeCodes.includes(text(item.schemeCode))).map((item) => pairOf(item, 'itemSerialNumberInvoice'));
  }
  return [];
}

const MAX_ITEMS_SHOWN = 10;
const itemsText = (pairs) => (pairs.length > MAX_ITEMS_SHOWN ? `${pairs.slice(0, MAX_ITEMS_SHOWN).join(', ')} and ${pairs.length - MAX_ITEMS_SHOWN} more` : pairs.join(', '));

/**
 * Warnings for the check window of a Shipping Bill, never errors: a scheme is often extended on its last day, so an
 * ended date is a reason to look, not to stop the file. onDay = the day the SB counts for (an amendment: its SB date).
 */
export function shippingBillWarnings(lines, cache01, onDay) {
  return lines.filter((line) => line.isActive && line.sbCheck).flatMap((line) => {
    const left = daysLeft(line.validTill, onDay);
    if (left > Math.max(...line.leads)) return [];
    const pairs = itemsClaiming(line, cache01);
    if (!pairs.length) return [];
    const where = ` - Inv/Item ${itemsText(pairs)}`;
    return left < 0
      ? [`${line.name}: validity ended on ${dashDay(line.validTill)}. Check for a new notification before you file; when it is extended, the new date goes in Settings > Validity Alerts${where}`]
      : [`${line.name}: valid till ${dashDay(line.validTill)} (${leftText(left)})${where}`];
  });
}
