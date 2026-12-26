// Which mails of the office mailbox carry the papers of an export shipment, and which of their attachments are the
// papers. Seen on the real mailbox (26-Dec-2026): the same mailbox gets ICEGATE's own mails, our checklists going
// back and forth, and signature pictures (image001.png ...) on almost every reply.

export const MAX_MAIL_FILES = 8;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_LISTED_MAILS = 150;
const DEFAULT_DAYS = 2;
const MAX_DAYS = 7;
const MAX_MAIL_TEXT = 20000;
const SMALL_PICTURE_BYTES = 15000;

const PAPER_FILE = /\.(pdf|xlsx|xlsm|xls|jpe?g|png|webp)$/i;
const PICTURE_FILE = /\.(jpe?g|png|webp)$/i;
const SIGNATURE_PICTURE = /^image\d+\./i;
const AUTOMATIC_SENDER = /@icegate\.gov\.in$|^(no-?reply|mailer-daemon|postmaster)@/i;

/** A checklist is our own paper going to the client, never the client's invoice. */
export const isOurChecklist = (filename) => /check\s*-?\s*list/i.test(String(filename || ''));

/** An invoice / packing list file: a PDF, an Excel or a scan - not a checklist, a signature logo or an inline picture. */
export function isPaper({ filename, size, inline } = {}) {
  const name = String(filename || '');
  if (!PAPER_FILE.test(name) || isOurChecklist(name)) return false;
  if (!PICTURE_FILE.test(name)) return true;
  return !inline && !SIGNATURE_PICTURE.test(name) && !(Number(size) > 0 && Number(size) < SMALL_PICTURE_BYTES);
}

export const isAutomaticSender = (address) => AUTOMATIC_SENDER.test(String(address || '').trim());

/** "Name <a@b.com>" or "a@b.com" as { name, address }. */
export function senderOf(fromHeader) {
  const text = String(fromHeader || '').trim();
  const bracketed = /^(.*?)<([^>]+)>\s*$/.exec(text);
  if (bracketed)
    return {
      name: bracketed[1].replace(/^"|"$/g, '').replace(/"\s*$/, '').trim(),
      address: bracketed[2].trim().toLowerCase(),
    };
  return { name: '', address: text.toLowerCase() };
}

const MAIL_ADDRESS = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const DEFAULT_HOST = 'imap.gmail.com';
const DEFAULT_PORT = 993;
const MAX_PORT = 65535;

/**
 * A mailbox as typed in Settings, made ready to keep: { mailbox, problems }. The app password may stay empty when
 * the mailbox is already saved (the saved one is kept); spaces in it are dropped, as Google shows it in groups of 4.
 */
export function mailboxToKeep({ email, appPassword, host, port } = {}, { hasSavedPassword = false } = {}) {
  const problems = [];
  const address = String(email || '')
    .trim()
    .toLowerCase();
  if (!MAIL_ADDRESS.test(address)) problems.push('Enter the mail address of the mailbox.');
  const password = String(appPassword || '').replace(/\s/g, '');
  if (!password && !hasSavedPassword) problems.push('Enter the app password of the mailbox.');
  const portNumber = port === undefined || port === null || port === '' ? DEFAULT_PORT : parseInt(port, 10);
  if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > MAX_PORT)
    problems.push('The port must be a number (993 for Gmail).');
  const mailbox = {
    email: address,
    host: String(host || '').trim() || DEFAULT_HOST,
    port: portNumber,
    ...(password ? { appPassword: password } : {}),
  };
  return { mailbox, problems };
}

/** "m3" = mailbox 3 of Settings, "p2" = the mailbox of ICEGATE profile 2; anything else is no mailbox. */
export function mailboxKeyOf(value) {
  const match = /^([mp])(\d+)$/.exec(String(value || '').trim());
  return match ? { kind: match[1] === 'm' ? 'settings' : 'profile', id: parseInt(match[2], 10) } : null;
}

export const isAdminUser = (user) => String((user && user.role) || '').toLowerCase() === 'admin';

/**
 * The mailboxes a user may read, out of all of them ({ id: 'm3' | 'p2', email }): every one for an admin, for
 * anyone else only the ones given to that user in User Management - none when none was given.
 */
export function mailboxesFor(user, all, givenKeys) {
  if (isAdminUser(user)) return all || [];
  const given = new Set((givenKeys || []).map(String));
  return (all || []).filter((mailbox) => given.has(String(mailbox.id)));
}

/** How many days back the list goes: 2 unless asked, never more than 7. */
export function daysBack(value) {
  const days = parseInt(value, 10);
  return Number.isInteger(days) && days >= 1 ? Math.min(days, MAX_DAYS) : DEFAULT_DAYS;
}

/**
 * One mail as a row of the list, or null when it is not a mail with papers: sent by a machine, or with no invoice /
 * packing list file. `attachments` are { filename, size, inline } of the mail.
 */
export function listedMail({ uid, from, subject, date, attachments }) {
  const sender = senderOf(from);
  if (isAutomaticSender(sender.address)) return null;
  const papers = (attachments || []).filter(isPaper);
  if (!papers.length) return null;
  const when = date ? new Date(date) : null;
  return {
    uid,
    from: sender.name || sender.address,
    fromAddress: sender.address,
    subject: String(subject || '').trim(),
    date: when && !Number.isNaN(when.getTime()) ? when.toISOString() : '',
    files: papers.map((paper) => String(paper.filename)),
    hasChecklist: (attachments || []).some((attachment) => isOurChecklist(attachment.filename)),
  };
}

/** The text of the mail for the AI: plain, without the blank runs mail programs leave, cut when very long. */
export function mailTextOf(text) {
  const plain = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return plain.length > MAX_MAIL_TEXT ? plain.slice(0, MAX_MAIL_TEXT) : plain;
}

/** The papers of a mail to hand to the screen: at most 8 files, none over 20 MB; `left` names the ones left out. */
export function papersToSend(attachments) {
  const papers = (attachments || []).filter(isPaper);
  const fits = papers.filter((paper) => !(Number(paper.size) > MAX_FILE_BYTES));
  const sent = fits.slice(0, MAX_MAIL_FILES);
  return { sent, left: papers.filter((paper) => !sent.includes(paper)).map((paper) => String(paper.filename)) };
}
