// Passwords and API keys kept in the database (ICEGATE, IMAP, SMTP, SFTP, ULIP, WhatsApp, Gemini) are stored sealed
// (AES-256-GCM) when SECRETS_KEY is set in .env, so a copy of the database - a backup file on another disk or in a
// cloud folder - does not hand them over. The key stays in .env, which is not part of a database backup.
//
//   SECRETS_KEY=<any long random text, 32+ characters>      (node-backend\.env; keep a copy outside this PC)
//
// - Without SECRETS_KEY nothing changes: values are stored and read as before.
// - With it, a value is sealed when it is saved; values still in plain text keep working and are sealed at their next
//   save, or all at once with: node scripts/sealSecrets.js --apply
// - If the key is lost or changed, the sealed values cannot be read any more: they read as empty and have to be typed
//   again in Settings / ICEGATE profiles. Nothing else is affected.
import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MIN_KEY_LENGTH = 32;

let cachedKey; // undefined = not looked at yet, null = no usable key
let warnedShortKey = false;
const warned = new Set();

function warnOnce(code, message) {
  if (warned.has(code)) return;
  warned.add(code);
  console.warn(`[Secrets] ${message}`);
}

function key() {
  if (cachedKey !== undefined) return cachedKey;
  const text = String(process.env.SECRETS_KEY || '').trim();
  if (text && text.length < MIN_KEY_LENGTH && !warnedShortKey) {
    warnedShortKey = true;
    console.warn(
      `[Secrets] SECRETS_KEY is shorter than ${MIN_KEY_LENGTH} characters - not used, values stay in plain text`,
    );
  }
  cachedKey = text.length >= MIN_KEY_LENGTH ? crypto.createHash('sha256').update(text).digest() : null;
  return cachedKey;
}

/** For tests and for a changed .env: read SECRETS_KEY again at the next use. */
export const forgetKey = () => {
  cachedKey = undefined;
};

export const sealingOn = () => !!key();
export const isSealed = (value) => typeof value === 'string' && value.startsWith(PREFIX);

/**
 * The value as it is stored: sealed when a key is set, else unchanged. Empty values, values already sealed and a
 * sealed text longer than the column (maxLength) are returned unchanged, so a save never fails because of sealing.
 */
export function seal(value, maxLength = 0) {
  if (value === null || value === undefined || value === '' || typeof value !== 'string') return value;
  if (isSealed(value) || !key()) return value;
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const sealed = PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
  if (maxLength && sealed.length > maxLength) {
    warnOnce(
      `long:${maxLength}`,
      `a value is too long to be sealed in its ${maxLength}-character column - stored as before`,
    );
    return value;
  }
  return sealed;
}

/** The readable value: a sealed one opened, any other returned as it is. Unreadable (no / wrong key) reads as ''. */
export function open(value) {
  if (!isSealed(value)) return value;
  if (!key()) {
    warnOnce('nokey', 'sealed values found but SECRETS_KEY is not set in .env - they read as empty');
    return '';
  }
  try {
    const raw = Buffer.from(value.slice(PREFIX.length), 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), raw.subarray(0, IV_BYTES));
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
  } catch {
    warnOnce('badkey', 'a sealed value could not be opened (SECRETS_KEY changed?) - it reads as empty, type it again');
    return '';
  }
}

/**
 * A model attribute that is sealed in the table and plain in the code: secretField('password', { type: ... }).
 * maxLength: the column's length for a STRING column (0 = no limit, a TEXT column).
 */
export function secretField(name, definition, maxLength = 0) {
  return {
    ...definition,
    get() {
      return open(this.getDataValue(name));
    },
    set(value) {
      this.setDataValue(name, seal(value, maxLength));
    },
  };
}

/** [model name, [secret attribute names]] - the list scripts/sealSecrets.js goes through. */
export const SECRET_FIELDS = [
  ['IcegateProfile', ['password', 'apiKey', 'imapAppPassword']],
  ['SftpConfig', ['password', 'privateKey', 'passphrase']],
  ['UlipConfig', ['password']],
  ['AiConfig', ['geminiApiKey']],
  ['WhatsappConfig', ['apiKey']],
  ['EmailConfig', ['smtpPass']],
];
