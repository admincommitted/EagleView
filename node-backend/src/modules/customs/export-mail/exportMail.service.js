// Customs > Export > AI Read Documents > "From the mailbox": the mails with invoice / packing list files in the
// mailbox of an ICEGATE profile (the office mailbox the final documents already arrive in), and one mail with its
// files for the screen to read. The mailbox is only read: no mail is marked read, moved or deleted, and nothing is
// kept on the server.
import imaps from 'imap-simple';
import mailparser from 'mailparser';
import { BadRequestError, ForbiddenError } from '../../../core/http/index.js';
import { IcegateProfile } from '../../../models/index.js';
import { rejectUnauthorized } from '../../../utils/integrations/tls.js';
import { exportMailboxAccess, exportMailboxes } from './exportMailbox.model.js';
import {
  daysBack,
  isAdminUser,
  isSameOffice,
  listedMail,
  listedReply,
  mailboxesFor,
  mailboxKeyOf,
  mailboxToKeep,
  mailsAsOne,
  MAX_LISTED_MAILS,
  papersToSend,
  repliesToRead,
  senderOf,
  uidsToRead,
  withReplies,
} from './exportMail.rules.js';

const { simpleParser } = mailparser;

const DEFAULT_IMAP_HOST = 'imap.gmail.com';
const DEFAULT_IMAP_PORT = 993;
const IMAP_AUTH_TIMEOUT_MS = 10000;
const INBOX = 'INBOX';
const LIST_HEADERS = 'HEADER.FIELDS (FROM SUBJECT DATE)';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const hasMailbox = (profile) => Boolean(profile && profile.imapEmail && profile.imapAppPassword);

// a mailbox of Settings in the shape the ICEGATE profiles keep theirs
const asProfile = (mailbox) => ({
  imapEmail: mailbox.email,
  imapAppPassword: mailbox.appPassword,
  imapHost: mailbox.host,
  imapPort: mailbox.port,
});

// every mailbox there is, as { id, email }: first the ones of Settings (where the clients' mails arrive), then the
// mailbox of every ICEGATE profile; a mail address is listed once
async function allMailboxes() {
  const ExportMailbox = await exportMailboxes();
  const byAddress = new Map();
  for (const mailbox of await ExportMailbox.findAll({ order: [['email', 'ASC']] })) {
    byAddress.set(String(mailbox.email).toLowerCase(), { id: `m${mailbox.id}`, email: mailbox.email });
  }
  for (const profile of await IcegateProfile.findAll()) {
    const address = String(profile.imapEmail || '')
      .trim()
      .toLowerCase();
    if (hasMailbox(profile) && !byAddress.has(address))
      byAddress.set(address, { id: `p${profile.id}`, email: profile.imapEmail });
  }
  return [...byAddress.values()];
}

async function keysGivenTo(userId) {
  const Access = await exportMailboxAccess();
  return (await Access.findAll({ where: { userId: parseInt(userId, 10) || 0 } })).map((row) => row.mailboxKey);
}

/** GET /mailboxes: the mailboxes this user may read (all of them for an admin). */
export async function mailboxes(user) {
  const all = await allMailboxes();
  const given = isAdminUser(user) ? [] : await keysGivenTo(user && user.id);
  return { success: true, data: mailboxesFor(user, all, given) };
}

// a mailbox not given to the user is refused here, on the server, whatever the screen asked for
async function mayRead(user, mailboxId) {
  if (isAdminUser(user)) return;
  const given = await keysGivenTo(user && user.id);
  if (!given.includes(String(mailboxId)))
    throw new ForbiddenError('This mailbox is not given to you. Ask an admin (User Management).');
}

/** GET /access?userId=: every mailbox and the ones given to that user (User Management). */
export async function accessOf(userId) {
  return { success: true, mailboxes: await allMailboxes(), given: await keysGivenTo(userId) };
}

/** PUT /access: the mailboxes given to a user are set to exactly this list. */
export async function saveAccess({ userId, mailboxes: wanted }) {
  const id = parseInt(userId, 10);
  if (!Number.isInteger(id) || id < 1) throw new BadRequestError('Choose a user first.');
  const known = new Set((await allMailboxes()).map((mailbox) => mailbox.id));
  const keys = [...new Set((Array.isArray(wanted) ? wanted : []).map(String))].filter((key) => known.has(key));
  const Access = await exportMailboxAccess();
  await Access.destroy({ where: { userId: id } });
  if (keys.length) await Access.bulkCreate(keys.map((mailboxKey) => ({ userId: id, mailboxKey })));
  return { success: true, given: keys };
}

async function mailboxProfile(mailboxId) {
  const key = mailboxKeyOf(mailboxId);
  if (key && key.kind === 'settings') {
    const mailbox = await (await exportMailboxes()).findByPk(key.id);
    if (mailbox && mailbox.appPassword) return asProfile(mailbox);
    throw new BadRequestError(
      'This mailbox is not in Settings any more, or its app password cannot be read. Save it again in Settings > Email.',
    );
  }
  const profile = key ? await IcegateProfile.findByPk(key.id).catch(() => null) : null;
  if (!hasMailbox(profile))
    throw new BadRequestError(
      'This mailbox is not set up: enter its mail address and app password in the ICEGATE profile.',
    );
  return profile;
}

const settingsRow = (mailbox) => ({
  id: mailbox.id,
  email: mailbox.email,
  host: mailbox.host,
  port: mailbox.port,
  hasPassword: Boolean(mailbox.appPassword),
});

/** GET /settings: the mailboxes of Settings, never with their app password. */
export async function savedMailboxes() {
  const ExportMailbox = await exportMailboxes();
  return { success: true, data: (await ExportMailbox.findAll({ order: [['email', 'ASC']] })).map(settingsRow) };
}

/** POST /settings: a mailbox added, or the one with this id changed; an empty app password keeps the saved one. */
export async function saveMailbox(body) {
  const ExportMailbox = await exportMailboxes();
  const existing = body && body.id ? await ExportMailbox.findByPk(body.id) : null;
  if (body && body.id && !existing)
    throw new BadRequestError('This mailbox is not in Settings any more. Refresh the page.');
  const { mailbox, problems } = mailboxToKeep(body, { hasSavedPassword: Boolean(existing && existing.appPassword) });
  if (problems.length) throw new BadRequestError(problems.join(' '));
  const sameAddress = await ExportMailbox.findOne({ where: { email: mailbox.email } });
  if (sameAddress && (!existing || sameAddress.id !== existing.id))
    throw new BadRequestError(`${mailbox.email} is already in the list.`);
  const saved = existing ? await existing.update(mailbox) : await ExportMailbox.create(mailbox);
  return { success: true, data: settingsRow(saved) };
}

/** DELETE /settings/:id: the mailbox is taken off the list (the mailbox itself is not touched). */
export async function removeMailbox(id) {
  const ExportMailbox = await exportMailboxes();
  const removed = await ExportMailbox.destroy({ where: { id: parseInt(id, 10) || 0 } });
  return { success: true, removed };
}

/** POST /settings/:id/test: logs in to the saved mailbox and opens its inbox. */
export async function testMailbox(id) {
  const profile = await mailboxProfile(`m${parseInt(id, 10) || 0}`);
  try {
    await withInbox(profile, () => true);
    return { success: true, message: `Connected to ${profile.imapEmail}.` };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

// logs in, opens the inbox, runs the work and always logs out
async function withInbox(profile, work) {
  let connection;
  try {
    connection = await imaps.connect({
      imap: {
        user: profile.imapEmail,
        password: profile.imapAppPassword,
        host: profile.imapHost || DEFAULT_IMAP_HOST,
        port: profile.imapPort || DEFAULT_IMAP_PORT,
        tls: true,
        authTimeout: IMAP_AUTH_TIMEOUT_MS,
        // Without the server name in the TLS hello, Gmail hands back a self-signed certificate.
        tlsOptions: { rejectUnauthorized, servername: profile.imapHost || DEFAULT_IMAP_HOST },
      },
    });
  } catch (error) {
    throw new BadRequestError(`The mailbox ${profile.imapEmail} could not be opened: ${error.message}`);
  }
  connection.on('error', (error) => console.error('[ExportMail] mailbox connection:', error.message));
  try {
    await connection.openBox(INBOX);
    return await work(connection);
  } finally {
    connection.end();
  }
}

const firstOf = (value) => (Array.isArray(value) ? value[0] : value) || '';

// the attachments of a mail from its structure alone (the files are not downloaded for the list)
function attachmentsOfStructure(structure) {
  return imaps.getParts(structure || []).flatMap((part) => {
    const disposition = part.disposition || {};
    const filename = (disposition.params && disposition.params.filename) || (part.params && part.params.name) || '';
    return filename
      ? [{ filename, size: part.size, inline: String(disposition.type || '').toUpperCase() === 'INLINE' }]
      : [];
  });
}

/** GET /list: the mails of the last days that carry invoice / packing list files, newest first. */
// The list of a mailbox takes Gmail about six seconds. The last answer is kept for a minute and a half, so opening
// the window again, or going back to a number of days, shows it at once; "Refresh" always asks the mailbox.
const LIST_KEEP_MS = 90000;
const keptLists = new Map(); // "m1|2" -> { at, answer }

export async function listMails({ mailboxId, days, fresh }, user) {
  await mayRead(user, mailboxId);
  const listKey = `${mailboxId}|${daysBack(days)}`;
  const kept = keptLists.get(listKey);
  if (!fresh && kept && Date.now() - kept.at < LIST_KEEP_MS) return kept.answer;
  const profile = await mailboxProfile(mailboxId);
  const since = new Date(Date.now() - daysBack(days) * MS_PER_DAY);
  const messages = await withInbox(profile, (connection) =>
    connection.search([['SINCE', since]], { bodies: [LIST_HEADERS], struct: true, markSeen: false }),
  );
  const rows = [];
  // the mails without papers: not rows of the list, but shown under the mails of their conversation
  const replies = [];
  for (const message of messages || []) {
    const headerBody = (message.parts.find((part) => part.which === LIST_HEADERS) || {}).body || {};
    // the library hands the header over already read; an older one handed over its text
    const header = typeof headerBody === 'string' ? imaps.parseHeader(headerBody) : headerBody;
    const mail = {
      uid: message.attributes.uid,
      from: firstOf(header.from),
      subject: firstOf(header.subject),
      date: firstOf(header.date) || message.attributes.date,
      attachments: attachmentsOfStructure(message.attributes.struct),
      mailbox: profile.imapEmail,
    };
    const row = listedMail(mail);
    const reply = row ? null : listedReply(mail);
    if (row) rows.push(row);
    if (reply) replies.push(reply);
  }
  rows.sort((first, second) => String(second.date).localeCompare(String(first.date)));
  const answer = {
    success: true,
    mailbox: profile.imapEmail,
    days: daysBack(days),
    data: withReplies(rows.slice(0, MAX_LISTED_MAILS), replies),
  };
  keptLists.set(listKey, { at: Date.now(), answer });
  return answer;
}

/**
 * GET /read: one mail, or the mails of one conversation taken together (`others` = more uids with papers,
 * `replies` = uids of replies without papers, of which only the writer's own words are taken) - who sent it, the
 * text and the invoice / packing list files (base64) for the screen.
 */
export async function readMail({ mailboxId, uid, others, replies }, user) {
  await mayRead(user, mailboxId);
  const paperUids = uidsToRead(uid, others);
  if (!paperUids.length) throw new BadRequestError('Choose a mail from the list.');
  const replyUids = new Set(repliesToRead(replies, paperUids));
  const uids = [...paperUids, ...replyUids];
  const profile = await mailboxProfile(mailboxId);
  // one mail at a time over the same connection: the search by a single UID is the form proven on the real mailbox
  const bodies = await withInbox(profile, async (connection) => {
    const found = [];
    for (const mailUid of uids) {
      const messages = await connection.search([['UID', String(mailUid)]], { bodies: [''], markSeen: false });
      const whole = messages && messages[0] && messages[0].parts.find((part) => part.which === '');
      if (whole && whole.body) found.push({ body: whole.body, isReply: replyUids.has(mailUid) });
    }
    return found;
  });
  if (!bodies.some((found) => !found.isReply))
    throw new BadRequestError('This mail is no longer in the mailbox. Refresh the list.');
  const mails = [];
  for (const { body, isReply } of bodies) {
    const parsed = await simpleParser(body);
    const sender = senderOf(parsed.from && parsed.from.text);
    mails.push({
      from: sender.name || sender.address,
      fromAddress: sender.address,
      isReply,
      isOwnOffice: isSameOffice(sender.address, profile.imapEmail),
      subject: parsed.subject || '',
      date: parsed.date ? parsed.date.toISOString() : '',
      text: parsed.text,
      attachments: (parsed.attachments || []).map((attachment) => ({
        filename: attachment.filename || '',
        size: attachment.size,
        inline: attachment.contentDisposition === 'inline' || attachment.related === true,
        contentType: attachment.contentType,
        content: attachment.content,
      })),
    });
  }
  const { text, attachments, newest, replies: repliesTaken } = mailsAsOne(mails);
  const { sent, left } = papersToSend(attachments);
  return {
    success: true,
    data: {
      uid: paperUids[0],
      // how many mails the text is of, and how many of them are replies without papers
      mails: mails.filter((mail) => !mail.isReply).length + repliesTaken,
      replies: repliesTaken,
      from: newest.from,
      fromAddress: newest.fromAddress,
      subject: newest.subject,
      date: newest.date,
      text,
      files: sent.map((paper) => ({
        name: paper.filename,
        type: paper.contentType || '',
        size: paper.size,
        base64: paper.content.toString('base64'),
      })),
      left,
    },
  };
}
