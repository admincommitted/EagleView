// Checks the IMAP mailbox of every ICEGATE profile every 2 minutes (cron job, src/jobs/index.js) and files the LEO
// copy / first copy / gate pass PDFs that arrive for a Shipping Bill under uploads/final_docs (ExportFinalDoc).
// Each check connects, reads only the mails that came since the last check, and disconnects - no connection stays
// open, and a mailbox that cannot be reached is tried again at the next check (not every 10 seconds).
import fs from 'node:fs';
import path from 'node:path';
import imaps from 'imap-simple';
import mailparser from 'mailparser';
import { Op } from 'sequelize';
import { UPLOADS_DIR } from '../config/env.js';
import { ExportFinalDoc, IcegateProfile } from '../models/index.js';
import { rejectUnauthorized, trustedCa } from '../utils/integrations/tls.js';

const { simpleParser } = mailparser;

const FINAL_DOCS_DIR = path.join(UPLOADS_DIR, 'final_docs');
const FINAL_DOCS_URL = '/uploads/final_docs/';
const DEFAULT_IMAP_HOST = 'imap.gmail.com';
const DEFAULT_IMAP_PORT = 993;
const IMAP_TIMEOUT_MS = 15000;
// mails already marked read elsewhere are still picked up
const LOOK_BACK_DAYS = 3;
const ALL_FOLDERS = ['INBOX', '[Gmail]/All Mail'];
const HEADER_FIELDS = 'HEADER.FIELDS (MESSAGE-ID SUBJECT)';
const SEEN_FLAG = '\\Seen';

const SB_NO_IN_SUBJECT = /(?:SB|S\/?B)\s*NO[:.\s]*(\d{7})/i;
const SEVEN_DIGITS = /(\d{7})/;

const isPdf = (attachment) =>
  attachment.contentType === 'application/pdf' || attachment.filename.toLowerCase().endsWith('.pdf');

const sbNoFromSubject = (subject) => {
  const match = subject.match(SB_NO_IN_SUBJECT) || subject.match(SEVEN_DIGITS);
  return match ? match[1] : null;
};

function documentTypeOf(subject, filename) {
  const text = `${subject} ${filename}`.toLowerCase();
  if (text.includes('leo')) return 'LEO_COPY';
  if (text.includes('first')) return 'FIRST_COPY';
  if (text.includes('gatepass') || text.includes('gate pass')) return 'GATEPASS';
  return 'OTHER';
}

async function saveFinalDocument({ attachment, filename, sbNo, docType, messageId }) {
  if (!fs.existsSync(FINAL_DOCS_DIR)) fs.mkdirSync(FINAL_DOCS_DIR, { recursive: true });
  const uniqueName = `${docType}_${sbNo}_${Date.now()}.pdf`;
  fs.writeFileSync(path.join(FINAL_DOCS_DIR, uniqueName), attachment.content);
  await ExportFinalDoc.create({ sbNo, docType, fileName: filename, fileUrl: FINAL_DOCS_URL + uniqueName, messageId });
  console.log(`[EmailListener] ✅ Real-Time Downloaded: ${docType} for SB ${sbNo}`);
}

// the SB number comes from the subject, else from the first PDF file name that has one
async function saveFinalDocuments(parsed, subject, messageId) {
  let sbNo = sbNoFromSubject(subject);
  for (const attachment of parsed.attachments) {
    if (!isPdf(attachment)) continue;
    const filename = attachment.filename || 'document.pdf';
    if (!sbNo) {
      const fileMatch = filename.match(SEVEN_DIGITS);
      if (fileMatch) sbNo = fileMatch[1];
    }
    if (!sbNo) continue;

    const docType = documentTypeOf(subject, filename);
    if (docType === 'OTHER') continue;

    const existingDoc = await ExportFinalDoc.findOne({ where: { sbNo, docType } });
    if (existingDoc) {
      console.log(`[EmailListener] Skipping duplicate ${docType} for SB: ${sbNo}`);
      continue;
    }
    await saveFinalDocument({ attachment, filename, sbNo, docType, messageId });
  }
}

async function processEmail(connection, message) {
  const fullBody = message.parts.find((part) => part.which === '');
  const uid = message.attributes.uid;
  try {
    const parsed = await simpleParser(fullBody.body);
    const { messageId } = parsed;
    const subject = parsed.subject || '';

    if (messageId && (await ExportFinalDoc.findOne({ where: { messageId } }))) {
      await connection.addFlags(uid, SEEN_FLAG);
      return;
    }
    if (!parsed.attachments || parsed.attachments.length === 0) {
      await connection.addFlags(uid, SEEN_FLAG);
      return;
    }
    await saveFinalDocuments(parsed, subject, messageId);
    await connection.addFlags(uid, SEEN_FLAG);
  } catch (error) {
    console.error('[EmailListener] Error parsing email UID', uid, error);
  }
}

const imapConfigOf = (profile) => ({
  imap: {
    user: profile.imapEmail,
    password: profile.imapAppPassword,
    host: profile.imapHost || DEFAULT_IMAP_HOST,
    port: profile.imapPort || DEFAULT_IMAP_PORT,
    tls: true,
    authTimeout: IMAP_TIMEOUT_MS,
    connTimeout: IMAP_TIMEOUT_MS,
    tlsOptions: { rejectUnauthorized, servername: profile.imapHost || DEFAULT_IMAP_HOST, ...(trustedCa ? { ca: trustedCa } : {}) },
    keepalive: false,
  },
});

// message id and subject from the small header part of a search result
async function headerOf(headerMessage) {
  const header = headerMessage.parts.find((part) => part.which === HEADER_FIELDS);
  if (!header || !header.body) return { messageId: null, subject: '' };
  try {
    const parsed = await simpleParser(header.body);
    return { messageId: parsed.messageId || null, subject: parsed.subject || '' };
  } catch {
    return { messageId: null, subject: '' };
  }
}

// the file names of the PDF parts in a mail's BODYSTRUCTURE (null = the server sent no structure: look at the mail)
function pdfNamesOf(struct) {
  if (!struct) return null;
  const names = [];
  const walk = (part) => {
    if (Array.isArray(part)) return part.forEach(walk);
    if (!part || typeof part !== 'object') return;
    const name = String((part.disposition && part.disposition.params && part.disposition.params.filename) || (part.params && part.params.name) || '');
    const isPdf = (String(part.type).toLowerCase() === 'application' && String(part.subtype).toLowerCase() === 'pdf') || name.toLowerCase().endsWith('.pdf');
    if (isPdf) names.push(name || 'document.pdf');
  };
  walk(struct);
  return names;
}

// the same tests saveFinalDocuments makes, from the subject and the PDF names only: a mail is downloaded only when it
// can hold a LEO / first copy / gate pass of a Shipping Bill that is not filed yet (so not most of a mailbox, and not
// the many mails whose document is already filed from another mail)
function mayHoldNewFinalDocument(subject, pdfNames, filed) {
  if (pdfNames === null) return true;
  return pdfNames.some((name) => {
    const sbNo = sbNoFromSubject(subject) || (name.match(SEVEN_DIGITS) || [])[1];
    const docType = documentTypeOf(subject, name);
    return Boolean(sbNo) && docType !== 'OTHER' && !filed.documents.has(sbNo + '|' + docType);
  });
}

// what is filed already, read once per check: the message ids, and every Shipping Bill + document type
async function filedFinalDocuments() {
  const rows = await ExportFinalDoc.findAll({ attributes: ['messageId', 'sbNo', 'docType'], raw: true });
  return {
    messageIds: new Set(rows.map((row) => row.messageId).filter(Boolean)),
    documents: new Set(rows.map((row) => row.sbNo + '|' + row.docType)),
  };
}

// the highest mail UID already read per mailbox folder ("<profile id>|<folder>"), so a check reads only new mails
const lastUidRead = new Map();
// the error each folder failed with last time: logged once, not at every check
const failingFolders = new Map();

async function checkFolder(profile, folder, key, filed) {
  const connection = await imaps.connect(imapConfigOf(profile));
  connection.on('error', () => {}); // a dropped connection is retried at the next check
  try {
    const box = await connection.openBox(folder);
    const uidValidity = String(box.uidvalidity);
    const known = lastUidRead.get(key);
    const fromUid = known && known.uidValidity === uidValidity ? known.uid : 0;
    const since = new Date();
    since.setDate(since.getDate() - LOOK_BACK_DAYS);
    const criteria = fromUid ? [['SINCE', since], ['UID', `${fromUid + 1}:*`]] : [['SINCE', since]];
    const headerMessages = (await connection.search(criteria, { bodies: [HEADER_FIELDS], struct: true, markSeen: false })) || [];
    let highestUid = fromUid;
    for (const headerMessage of headerMessages) {
      const uid = headerMessage.attributes.uid;
      if (uid <= fromUid) continue; // "N:*" also returns the newest mail when nothing newer came
      highestUid = Math.max(highestUid, uid);
      const { messageId, subject } = await headerOf(headerMessage);
      if (messageId && filed.messageIds.has(messageId)) continue;
      if (!mayHoldNewFinalDocument(subject, pdfNamesOf(headerMessage.attributes.struct), filed)) continue;
      const fullMessages = await connection.search([['UID', uid]], { bodies: [''], markSeen: false });
      if (fullMessages && fullMessages.length > 0) await processEmail(connection, fullMessages[0]);
    }
    lastUidRead.set(key, { uidValidity, uid: highestUid });
  } finally {
    try {
      connection.end();
    } catch {
      // already closed
    }
  }
}

// imapFolder: ALL (inbox + Gmail's All Mail), a comma list, or one folder
function foldersOf(profile) {
  const folderSetting = (profile.imapFolder || 'INBOX').trim();
  if (folderSetting.toUpperCase() === 'ALL') return ALL_FOLDERS;
  if (folderSetting.includes(','))
    return folderSetting
      .split(',')
      .map((folder) => folder.trim())
      .filter((folder) => folder);
  return [folderSetting];
}

/** The cron job: every mailbox folder of every ICEGATE profile with an IMAP login, one after the other. */
export async function checkFinalDocMails() {
  const profiles = await IcegateProfile.findAll({
    where: {
      imapEmail: { [Op.not]: null, [Op.ne]: '' },
      imapAppPassword: { [Op.not]: null, [Op.ne]: '' },
    },
  });
  if (!profiles.length) return;
  const filed = await filedFinalDocuments();
  for (const profile of profiles) {
    for (const folder of foldersOf(profile)) {
      const key = profile.id + '|' + folder;
      try {
        await checkFolder(profile, folder, key, filed);
        if (failingFolders.has(key)) console.log(`[EmailListener] ${profile.imapEmail} ${folder}: reachable again`);
        failingFolders.delete(key);
      } catch (error) {
        const message = error.message || String(error);
        if (failingFolders.get(key) !== message) console.warn(`[EmailListener] ${profile.imapEmail} ${folder}: ${message}`);
        failingFolders.set(key, message);
      }
    }
  }
}

/** An ICEGATE profile's mail settings changed: forget what was read and check now. */
export function restartEmailListeners() {
  lastUidRead.clear();
  failingFolders.clear();
  return checkFinalDocMails();
}

/** The older name of the check. */
export const runEmailListener = checkFinalDocMails;
