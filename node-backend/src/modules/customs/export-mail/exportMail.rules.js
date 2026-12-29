// Which mails of the office mailbox carry the papers of an export shipment, and which of their attachments are the
// papers. Seen on the real mailbox (26-Dec-2026): the same mailbox gets ICEGATE's own mails, our checklists going
// back and forth, and signature pictures (image001.png ...) on almost every reply.

// the papers of one mail handed to the screen: the AI reads eight at a time, the screen reads a mail in up to three parts
export const MAX_MAIL_FILES = 24;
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
export function listedMail({ uid, from, subject, date, attachments, mailbox }) {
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
    conversation: conversationOf(subject),
    isOwnOffice: isSameOffice(sender.address, mailbox),
  };
}

/**
 * A mail without papers as a line under the mails of its conversation that carry them: who wrote it and when. Null
 * for a machine's mail and for a mail that has papers (that one is a row of the list itself). The client often
 * writes the AD code, the scheme or "hold this invoice" in such a reply (27-Dec-2026).
 */
export function listedReply({ uid, from, subject, date, attachments, mailbox }) {
  const sender = senderOf(from);
  if (isAutomaticSender(sender.address) || (attachments || []).some(isPaper)) return null;
  const conversation = conversationOf(subject);
  if (!conversation) return null;
  const when = date ? new Date(date) : null;
  return {
    uid,
    from: sender.name || sender.address,
    fromAddress: sender.address,
    date: when && !Number.isNaN(when.getTime()) ? when.toISOString() : '',
    conversation,
    isOwnOffice: isSameOffice(sender.address, mailbox),
  };
}

export const MAX_REPLIES_TOGETHER = 5;

/** Every listed mail with `replies`: the newest five mails without papers of its conversation, newest first. */
export function withReplies(rows, replies) {
  const byConversation = new Map();
  const newestFirst = [...(replies || [])].sort((first, second) =>
    String(second.date).localeCompare(String(first.date)),
  );
  for (const reply of newestFirst) {
    const sameTalk = byConversation.get(reply.conversation) || [];
    if (sameTalk.length < MAX_REPLIES_TOGETHER) sameTalk.push(reply);
    byConversation.set(reply.conversation, sameTalk);
  }
  return (rows || []).map((row) => ({
    ...row,
    replies: ((row.conversation && byConversation.get(row.conversation)) || []).map(
      ({ uid, from, fromAddress, date, isOwnOffice }) => ({ uid, from, fromAddress, date, isOwnOffice }),
    ),
  }));
}

const domainOf = (address) =>
  String(address || '')
    .trim()
    .toLowerCase()
    .split('@')[1] || '';

/** A mail written by somebody of our own office (same mail domain as the mailbox), not by the client. */
export const isSameOffice = (address, mailbox) => Boolean(domainOf(mailbox)) && domainOf(address) === domainOf(mailbox);

/**
 * What a mail and its replies have in common: the subject without "RE:", "FW:" and tags such as "[EXTERNAL]".
 * The client's tax invoice often comes as a reply to the mail that carried the export invoice (seen 26-Dec-2026).
 */
export function conversationOf(subject) {
  let text = String(subject || '').toUpperCase();
  let before;
  do {
    before = text;
    text = text.replace(/^\s*(?:(?:RE|FW|FWD)\s*:|\[[^\]]{1,30}\])\s*/, '');
  } while (text !== before);
  return text.replace(/\s+/g, ' ').trim();
}

export const MAX_MAILS_TOGETHER = 5;
const MAX_TEXT_OF_ONE_MAIL = 6000;
const ROOM_OF_A_HEADING = 150;

const IS_FORWARD = /^\s*(?:\[[^\]]{1,30}\]\s*)*(?:FW|FWD)\s*:/i;
const OUTLOOK_HEADER_LINE = /^\*?(?:Sent|Date|To|Subject)\*?\s*:/i;
const LINES_OF_AN_OUTLOOK_HEADER = 4;

// where the mail starts to repeat the mail it answers: Gmail's "On ... wrote:" (often broken over two lines),
// Outlook's "From: / Sent:" block or its ruled line, and "-----Original Message-----"
function startsQuote(lines, index) {
  const line = lines[index].trim();
  if (/^-{2,}\s*Original Message\s*-{2,}/i.test(line) || /^_{8,}$/.test(line)) return true;
  if (/^On\s.{8,}/i.test(line) && (/wrote:$/i.test(line) || /wrote:$/i.test(String(lines[index + 1] || '').trim())))
    return true;
  if (!/^\*?From\*?\s*:\s*\S/i.test(line)) return false;
  return lines
    .slice(index + 1, index + 1 + LINES_OF_AN_OUTLOOK_HEADER)
    .some((next) => OUTLOOK_HEADER_LINE.test(next.trim()));
}

/**
 * What the writer of a reply wrote himself: the text above the mail he answers, without the lines quoted with ">".
 * A forward ("FW:") is kept whole - there the forwarded text is the message.
 */
export function ownWordsOf(text, subject = '') {
  const plain = mailTextOf(text);
  if (IS_FORWARD.test(String(subject || ''))) return plain;
  const lines = plain.split('\n');
  const quoteAt = lines.findIndex((_, index) => startsQuote(lines, index));
  return mailTextOf((quoteAt < 0 ? lines : lines.slice(0, quoteAt)).filter((line) => !/^\s*>/.test(line)).join('\n'));
}

/**
 * The mails of one conversation as one: the oldest first, every file once (a reply often carries the same file
 * again), the texts one under the other with a line saying whose mail each is. `mails` are
 * { from, subject, date, text, attachments: [{ filename, size, ... }], isReply, isOwnOffice }.
 * A mail with `isReply` is one without papers: only what its writer wrote himself is taken, none of its files, and
 * it is left out when he wrote nothing of his own. All the texts together stay within what the AI reads of a mail,
 * so the newest mail is never the one cut off.
 */
export function mailsAsOne(mails) {
  const ordered = [...(mails || [])]
    .map((mail) => (mail.isReply ? { ...mail, text: ownWordsOf(mail.text, mail.subject), attachments: [] } : mail))
    .filter((mail) => !mail.isReply || mail.text)
    .sort((first, second) => String(first.date).localeCompare(String(second.date)));
  const roomOfOne = Math.min(
    MAX_TEXT_OF_ONE_MAIL,
    Math.floor(MAX_MAIL_TEXT / Math.max(ordered.length, 1)) - ROOM_OF_A_HEADING,
  );
  const withPapers = ordered.filter((mail) => !mail.isReply);
  const seen = new Set();
  const attachments = ordered
    .flatMap((mail) => mail.attachments || [])
    .filter((attachment) => {
      const key = `${String(attachment.filename).toLowerCase()}|${attachment.size}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const text =
    ordered.length === 1
      ? mailTextOf(ordered[0].text)
      : ordered
          .map((mail, index) => {
            const body = mailTextOf(mail.text).slice(0, roomOfOne);
            const kind = `${mail.isReply ? ', a reply without files' : ''}${mail.isOwnOffice ? ', written by OUR OWN OFFICE' : ''}`;
            return `--- MAIL ${index + 1} OF ${ordered.length}, from ${mail.from || 'unknown'}, ${String(mail.date).slice(0, 16)}${kind} ---\n${body}`;
          })
          .join('\n\n');
  // the mail the screen names is the newest one that carries papers - the one the operator chose from the list
  return {
    text,
    attachments,
    newest: withPapers[withPapers.length - 1] || ordered[ordered.length - 1] || {},
    replies: ordered.length - withPapers.length,
  };
}

/** The replies without papers to read with the mails: at most five, each once, none that is read as a mail already. */
export function repliesToRead(replies, uids) {
  const taken = new Set(uids || []);
  const numbers = String(replies || '')
    .split(',')
    .map((value) => parseInt(value, 10))
    .filter((value) => Number.isInteger(value) && value > 0 && !taken.has(value));
  return [...new Set(numbers)].slice(0, MAX_REPLIES_TOGETHER);
}

/** The mails to read together: the one chosen and up to four more of its conversation, each once. */
export function uidsToRead(uid, others) {
  const numbers = [uid, ...String(others || '').split(',')]
    .map((value) => parseInt(value, 10))
    .filter((value) => Number.isInteger(value) && value > 0);
  return [...new Set(numbers)].slice(0, MAX_MAILS_TOGETHER);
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

/** The papers of a mail to hand to the screen: at most 24 files, none over 20 MB; `left` names the ones left out. */
export function papersToSend(attachments) {
  const papers = (attachments || []).filter(isPaper);
  const fits = papers.filter((paper) => !(Number(paper.size) > MAX_FILE_BYTES));
  const sent = fits.slice(0, MAX_MAIL_FILES);
  return { sent, left: papers.filter((paper) => !sent.includes(paper)).map((paper) => String(paper.filename)) };
}
