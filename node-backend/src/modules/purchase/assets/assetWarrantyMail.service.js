// Warranty alert mail: once a day, the assets whose warranty ends within N days go out in one mail. Each asset is
// mailed once for its warranty date (warrantyAlertFor), so the same asset does not come every day; a new warranty
// date brings it again. Off until it is switched on, with the addresses, on the Asset Management screen.
import { Op } from 'sequelize';
import { Asset } from '../../../models/index.js';
import * as settingsStore from '../../../utils/common/settingsStore.js';
import { sendMail } from '../../../utils/integrations/mailer.js';
import { badRequest, todayIst } from './assetCommon.js';

const KEYS = { on: 'asset_warranty_mail_on', to: 'asset_warranty_mail_to', days: 'asset_warranty_mail_days' };
const DEFAULT_DAYS = 30;
const MAX_DAYS = 180;
const ONE_DAY_MS = 86400000;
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

function mailHtml(assets, days) {
  const rows = assets.map((asset) => `<tr><td>${escapeHtml(asset.assetTag)}</td><td>${escapeHtml(asset.assetName)}</td>
<td>${escapeHtml(asset.assignedTo || '-')}</td><td>${escapeHtml(asset.assignedDepartment || '-')}</td><td>${escapeHtml(asset.branch || '')}</td>
<td><b>${ukDay(asset.warrantyExpiryDate)}</b></td></tr>`).join('');
  const cell = 'style="border:1px solid #999;padding:4px 8px;text-align:left"';
  return `<p>Dear Team,</p><p>The warranty of the following ${assets.length} asset(s) ends within ${days} days (or has ended). Please arrange
an extension or a check-up before it runs out.</p>
<table style="border-collapse:collapse;font-family:Arial;font-size:13px">
<tr style="background:#e9eef3"><th ${cell}>Asset Code</th><th ${cell}>Asset</th><th ${cell}>With</th><th ${cell}>Department</th><th ${cell}>Branch</th><th ${cell}>Warranty Till</th></tr>
${rows.replace(/<td>/g, `<td ${cell}>`)}</table><p>This mail is sent by EagleView 360 (Asset Management).</p>`;
}

/**
 * Mails the assets coming due. The daily run (manual false) does nothing while the mail is off and skips assets
 * already mailed for the same warranty date; "Send Now" (manual true) mails everything in the window.
 */
export async function sendWarrantyMail({ manual = false } = {}) {
  const settings = await warrantyMailSettings();
  if (!manual && !settings.enabled) return { sent: 0, skipped: 'off' };
  const to = addressesOf(settings.to);
  if (!to.length) throw badRequest('Enter the email address(es) for the warranty mail first');
  const until = new Date(Date.now() + settings.days * ONE_DAY_MS + 5.5 * 3600000).toISOString().slice(0, 10);
  const due = await Asset.findAll({
    where: { warrantyExpiryDate: { [Op.ne]: null, [Op.lte]: until }, status: { [Op.ne]: 'DISCARDED' } },
    order: [['warrantyExpiryDate', 'ASC']],
  });
  const assets = manual ? due : due.filter((asset) => asset.warrantyAlertFor !== asset.warrantyExpiryDate);
  if (!assets.length) return { sent: 0, to: to.join(', ') };
  await sendMail({
    to: to.join(', '),
    subject: `Asset warranty alert - ${assets.length} asset(s) due by ${ukDay(until)}`,
    html: mailHtml(assets, settings.days),
  });
  for (const asset of assets) await asset.update({ warrantyAlertFor: asset.warrantyExpiryDate });
  return { sent: assets.length, to: to.join(', '), on: todayIst() };
}
