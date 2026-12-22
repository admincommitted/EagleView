// Expiry alert mail: once a day, everything coming due on the assets within N days - warranty, AMC, insurance, PUC,
// fitness, stamping, licences, rent agreements, services - in one mail. Each date is mailed once (AssetAlertLog);
// a new date brings it again. Off until it is switched on, with the addresses, on the Asset Management screen.
import { AssetAlertLog } from '../../../models/index.js';
import * as settingsStore from '../../../utils/common/settingsStore.js';
import { sendMail } from '../../../utils/integrations/mailer.js';
import { badRequest, todayIst } from './assetCommon.js';
import { upcomingExpiries } from './assetExpiries.service.js';

const KEYS = { on: 'asset_warranty_mail_on', to: 'asset_warranty_mail_to', days: 'asset_warranty_mail_days' };
const DEFAULT_DAYS = 30;
const MAX_DAYS = 180;
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
const ukDay = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const addressesOf = (value) => String(value || '').split(/[,;\s]+/).map((address) => address.trim()).filter(Boolean);

export async function warrantyMailSettings() {
  const saved = await settingsStore.getMany(Object.values(KEYS));
  return {
    enabled: String(saved[KEYS.on]) === 'true',
    to: saved[KEYS.to] || '',
    days: parseInt(saved[KEYS.days], 10) || DEFAULT_DAYS,
  };
}

export async function saveWarrantyMailSettings(body = {}) {
  const addresses = addressesOf(body.to);
  const wrong = addresses.filter((address) => !EMAIL.test(address));
  if (wrong.length) throw badRequest(`Not an email address: ${wrong.join(', ')}`);
  const enabled = body.enabled === true || String(body.enabled) === 'true';
  if (enabled && !addresses.length) throw badRequest('Enter at least one email address');
  const days = parseInt(body.days, 10);
  if (!(days >= 1 && days <= MAX_DAYS)) throw badRequest(`Days must be from 1 to ${MAX_DAYS}`);
  await settingsStore.setMany({ [KEYS.on]: enabled ? 'true' : 'false', [KEYS.to]: addresses.join(', '), [KEYS.days]: String(days) });
  return warrantyMailSettings();
}

function mailHtml(lines, days) {
  const cell = 'style="border:1px solid #999;padding:4px 8px;text-align:left"';
  const rows = lines.map((line) => `<tr><td ${cell}><b>${ukDay(line.date)}</b></td><td ${cell}>${line.daysLeft < 0 ? 'Over' : `${line.daysLeft} days`}</td>
<td ${cell}>${escapeHtml(line.label)}</td><td ${cell}>${escapeHtml(line.assetTag)}</td><td ${cell}>${escapeHtml(line.assetName)}</td>
<td ${cell}>${escapeHtml(line.assignedTo || '-')}</td><td ${cell}>${escapeHtml(line.branch)}</td></tr>`).join('');
  return `<p>Dear Team,</p><p>These ${lines.length} date(s) on the company's assets fall within the next ${days} days (or have passed).
Please renew or arrange them in time.</p>
<table style="border-collapse:collapse;font-family:Arial;font-size:13px"><tr style="background:#e9eef3"><th ${cell}>Due On</th><th ${cell}>Left</th>
<th ${cell}>What</th><th ${cell}>Asset Code</th><th ${cell}>Asset</th><th ${cell}>With</th><th ${cell}>Branch</th></tr>${rows}</table>
<p>This mail is sent by EagleView 360 (Asset Management).</p>`;
}

/**
 * Mails what is coming due. The daily run (manual false) does nothing while the mail is off and leaves out dates
 * already mailed; "Send Now" (manual true) mails everything in the window.
 */
export async function sendWarrantyMail({ manual = false } = {}) {
  const settings = await warrantyMailSettings();
  if (!manual && !settings.enabled) return { sent: 0, skipped: 'off' };
  const to = addressesOf(settings.to);
  if (!to.length) throw badRequest('Enter the email address(es) for the expiry mail first');
  const due = await upcomingExpiries({ days: settings.days });
  const mailed = manual ? new Set() : new Set((await AssetAlertLog.findAll({ where: { alertKey: due.map((line) => line.key) }, raw: true })).map((row) => row.alertKey));
  const lines = due.filter((line) => !mailed.has(line.key));
  if (!lines.length) return { sent: 0, to: to.join(', ') };
  await sendMail({ to: to.join(', '), subject: `Asset expiry alert - ${lines.length} date(s) coming due`, html: mailHtml(lines, settings.days) });
  const today = todayIst();
  for (const line of lines) {
    if (!mailed.has(line.key)) await AssetAlertLog.findOrCreate({ where: { alertKey: line.key }, defaults: { alertKey: line.key, sentOn: today } });
  }
  return { sent: lines.length, to: to.join(', '), on: today };
}
