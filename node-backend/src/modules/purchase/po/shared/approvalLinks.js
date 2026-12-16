import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BACKEND_ROOT } from '../../../../config/env.js';
import { JWT_SECRET } from '../../../../middlewares/auth.middleware.js';
import { AppSetting } from '../../../../models/index.js';
import { get as getSetting, models as settingsModels } from '../../../../utils/common/settingsStore.js';

/**
 * Approve / Reject / Hold links in the approval e-mail and WhatsApp. The director opens them without logging in, so
 * each link carries a signature of the PO, the action, the expiry and the "by" name; a guessed or edited link is refused.
 */

const LINK_VALID_DAYS = 14;
const ONE_DAY_SECONDS = 86400;
const SIGNATURE_LENGTH = 32;
// links sent before links had an expiry are taken until this date
export const LEGACY_LINKS_VALID_UNTIL = Date.parse('2026-12-01T00:00:00+05:30');
const FRONTEND_DEV_PORT = 5173;
const DEFAULT_BACKEND_PORT = 5001;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PUBLIC_URL_RE = /^https:\/\/[a-z0-9.-]+(:\d+)?$/i;
const FIELD_TUNNEL_URL_RE = /^https:\/\/[a-z0-9.-]+$/i;
const FIELD_PUBLIC_URL_FILE = path.join(BACKEND_ROOT, 'FIELD_PUBLIC_URL.txt');

// round: the PO's approvalRound - a link of an earlier round (before the PO was modified) no longer matches
export function actionSignature(poId, action, expiresAt, signedBy, round) {
  const base = expiresAt ? `po:${poId}:${action}:${expiresAt}:${signedBy || ''}` : `po:${poId}:${action}`;
  const signedText = round ? `${base}:r${round}` : base;
  return crypto.createHmac('sha256', JWT_SECRET).update(signedText).digest('hex').slice(0, SIGNATURE_LENGTH);
}

export function actionLink(base, poId, action, signedBy, round = 1) {
  const expiresAt = Math.floor(Date.now() / 1000) + LINK_VALID_DAYS * ONE_DAY_SECONDS;
  const signature = actionSignature(poId, action, expiresAt, signedBy, round);
  return `${base}/api/po/${poId}/action?action=${action}&by=${encodeURIComponent(signedBy)}&exp=${expiresAt}&r=${round}&sig=${signature}`;
}

export function signatureMatches(given, expected) {
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

async function appSetting(key) {
  try {
    const row = await AppSetting.findOne({ where: { key } });
    return row && row.value ? String(row.value).trim() : '';
  } catch {
    return '';
  }
}

async function purchaseWhatsappNumber() {
  try {
    const numbers = settingsModels.WhatsappModuleNumber;
    const rows = numbers ? await numbers.findAll() : [];
    const row =
      rows.find((entry) => /purchase/i.test(entry.moduleName || '')) ||
      rows.find((entry) => /director/i.test(entry.moduleName || ''));
    return row ? row.phoneNumber : null;
  } catch {
    return null;
  }
}

/** The director's WhatsApp: App Setting PO_DIRECTOR_PHONE, else DIRECTOR_PHONE in .env, else the "Purchase" number in Settings > WhatsApp. */
export async function directorPhone() {
  const setting = await appSetting('PO_DIRECTOR_PHONE');
  if (setting) return setting;
  if (process.env.DIRECTOR_PHONE) return process.env.DIRECTOR_PHONE;
  return purchaseWhatsappNumber();
}

/**
 * The director's e-mail: App Setting PO_DIRECTOR_EMAIL (one or more), else DIRECTOR_EMAIL in .env.
 * '' when neither has a valid address: then no approval e-mail goes out (there is no built-in address).
 */
export async function directorEmail() {
  const setting = await appSetting('PO_DIRECTOR_EMAIL');
  return String(setting || process.env.DIRECTOR_EMAIL || '')
    .split(/[,;]/)
    .map((address) => address.trim())
    .filter((address) => EMAIL_RE.test(address))
    .join(', ');
}

// adapters that only exist inside this PC (Hyper-V / WSL / Docker / VirtualBox / VMware): other devices cannot reach them
const VIRTUAL_ADAPTER = /vEthernet|Hyper-V|WSL|Docker|VirtualBox|VMware|Loopback|vbox|virbr|tailscale|zerotier/i;

// the office LAN first: 192.168.x.x, then 10.x.x.x, then 172.16-31.x.x (also used by virtual switches), then the rest
function lanRank(address) {
  if (/^192\.168\./.test(address)) return 0;
  if (/^10\./.test(address)) return 1;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(address)) return 2;
  if (/^169\.254\./.test(address)) return 9;
  return 3;
}

/** This PC's network address when the request came to localhost, so the links work on other devices. */
export function networkAddressOf(hostname) {
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') return hostname;
  const candidates = Object.entries(os.networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses || [])
      .filter((entry) => entry.family === 'IPv4' && !entry.internal)
      .map((entry) => ({ address: entry.address, rank: lanRank(entry.address) + (VIRTUAL_ADAPTER.test(name) ? 10 : 0) })),
  );
  candidates.sort((first, second) => first.rank - second.rank);
  return candidates[0] ? candidates[0].address : hostname;
}

export const frontendOriginOf = (requestOrigin, networkAddress) =>
  requestOrigin || `http://${networkAddress}:${FRONTEND_DEV_PORT}`;

async function publicAppUrl() {
  try {
    const url = await getSetting('app_public_url');
    if (PUBLIC_URL_RE.test(String(url || '').replace(/\/+$/, ''))) return String(url).replace(/\/+$/, '');
  } catch {
    return null;
  }
  return null;
}

// the internet address while start_field_internet.bat runs, so the director can approve from his phone on mobile data
function fieldTunnelUrl() {
  try {
    const url = fs.readFileSync(FIELD_PUBLIC_URL_FILE, 'utf8').trim();
    return FIELD_TUNNEL_URL_RE.test(url) ? url : null;
  } catch {
    return null;
  }
}

/**
 * Where the links point: App Setting PO_APPROVAL_LINK_BASE, else EagleView's public address (Settings > Security),
 * else the field tunnel address, else this PC's network address with the port this server really listens on.
 */
export async function approvalLinkBase(localPort, networkAddress) {
  const setting = (await appSetting('PO_APPROVAL_LINK_BASE')).replace(/\/+$/, '');
  if (/^https?:\/\//.test(setting)) return setting;
  const publicUrl = await publicAppUrl();
  if (publicUrl) return publicUrl;
  const tunnelUrl = fieldTunnelUrl();
  if (tunnelUrl) return tunnelUrl;
  const port = localPort || process.env.PORT || DEFAULT_BACKEND_PORT;
  return 'http://' + networkAddress + ':' + port;
}
