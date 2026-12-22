// Low stock mail: every morning, the consumables at or under their minimum level at any branch, in one mail, so they
// can be ordered. Off until it is switched on, with the addresses, on the Consumable Stock screen.
import * as settingsStore from '../../../utils/common/settingsStore.js';
import { sendMail } from '../../../utils/integrations/mailer.js';
import { badRequest } from '../assets/assetCommon.js';
import { stockSummary } from './consumableReports.service.js';

const KEYS = { on: 'consumable_low_mail_on', to: 'consumable_low_mail_to' };
const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
const addressesOf = (value) => String(value || '').split(/[,;\s]+/).map((address) => address.trim()).filter(Boolean);

export async function lowStockMailSettings() {
  const saved = await settingsStore.getMany(Object.values(KEYS));
  return { enabled: String(saved[KEYS.on]) === 'true', to: saved[KEYS.to] || '' };
}

export async function saveLowStockMailSettings(body = {}) {
  const addresses = addressesOf(body.to);
  const wrong = addresses.filter((address) => !EMAIL.test(address));
  if (wrong.length) throw badRequest(`Not an email address: ${wrong.join(', ')}`);
  const enabled = body.enabled === true || String(body.enabled) === 'true';
  if (enabled && !addresses.length) throw badRequest('Enter at least one email address');
  await settingsStore.setMany({ [KEYS.on]: enabled ? 'true' : 'false', [KEYS.to]: addresses.join(', ') });
  return lowStockMailSettings();
}

/** Mails the items now low (the daily run does nothing while the mail is off; Send Now sends anyway). */
export async function sendLowStockMail({ manual = false } = {}) {
  const settings = await lowStockMailSettings();
  if (!manual && !settings.enabled) return { sent: 0, skipped: 'off' };
  const to = addressesOf(settings.to);
  if (!to.length) throw badRequest('Enter the email address(es) for the low stock mail first');
  const low = (await stockSummary({})).filter((row) => row.low && row.isActive);
  if (!low.length) return { sent: 0, to: to.join(', ') };
  const cell = 'style="border:1px solid #999;padding:4px 8px;text-align:left"';
  const rows = low.map((row) => `<tr><td ${cell}>${escapeHtml(row.name)}</td><td ${cell}>${escapeHtml(row.branch || '-')}</td>
<td ${cell}><b>${row.balance} ${escapeHtml(row.unit)}</b></td><td ${cell}>${row.minLevel} ${escapeHtml(row.unit)}</td></tr>`).join('');
  await sendMail({
    to: to.join(', '),
    subject: `Low stock - ${low.length} consumable item(s) to order`,
    html: `<p>Dear Team,</p><p>These consumables are at or under their minimum level. Please order them.</p>
<table style="border-collapse:collapse;font-family:Arial;font-size:13px"><tr style="background:#e9eef3"><th ${cell}>Item</th><th ${cell}>Branch</th>
<th ${cell}>In Stock</th><th ${cell}>Minimum</th></tr>${rows}</table><p>This mail is sent by EagleView 360 (Consumable Stock).</p>`,
  });
  return { sent: low.length, to: to.join(', ') };
}
