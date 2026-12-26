// Watches the IMAP mailbox of every ICEGATE profile (IMAP IDLE) and files the LEO copy / first copy / gate pass PDFs
// that arrive for a Shipping Bill under uploads/final_docs (ExportFinalDoc).
import fs from 'node:fs';
import path from 'node:path';
import imaps from 'imap-simple';
import mailparser from 'mailparser';
import { Op } from 'sequelize';
import { UPLOADS_DIR } from '../config/env.js';
import { ExportFinalDoc, ExportJob, IcegateProfile } from '../models/index.js';
import { rejectUnauthorized } from '../utils/integrations/tls.js';

const { simpleParser } = mailparser;

const FINAL_DOCS_DIR = path.join(UPLOADS_DIR, 'final_docs');
const FINAL_DOCS_URL = '/uploads/final_docs/';
const DEFAULT_IMAP_HOST = 'imap.gmail.com';
const DEFAULT_IMAP_PORT = 993;
const IMAP_AUTH_TIMEOUT_MS = 10000;
const KEEPALIVE_INTERVAL_MS = 10000;
const KEEPALIVE_IDLE_INTERVAL_MS = 300000;
const RECONNECT_DELAY_MS = 10000;
// mails already marked read elsewhere are still picked up
const LOOK_BACK_DAYS = 3;
const ALL_FOLDERS = ['INBOX', '[Gmail]/All Mail'];
const HEADER_FIELDS = 'HEADER.FIELDS (MESSAGE-ID SUBJECT)';
const SEEN_FLAG = '\\Seen';

const SB_NO_IN_SUBJECT = /(?:SB|S\/?B)\s*NO[:.\s]*(\d{7})(?!\d)/i;
// a number of exactly seven digits (not seven digits out of a longer number such as a phone or an invoice number)
const SEVEN_DIGIT_NUMBERS = /(?<!\d)\d{7}(?!\d)/g;
// mails looked at and done with (filed, or nothing to file); kept in memory so a new mail does not make the listener
// download the last three days again. Emptied when it grows past the limit and at a restart.
const MAX_REMEMBERED_MAILS = 20000;

let activeConnections = [];
// raised at every (re)start: listeners of an earlier start stop reconnecting, so a profile is never watched twice
let listenerGeneration = 0;
const handledMails = new Set();
// one mail is filed at a time: INBOX and All Mail show the same mail, and both must not file the same document
let filingQueue = Promise.resolve();

function rememberHandled(key) {
  if (handledMails.size >= MAX_REMEMBERED_MAILS) handledMails.clear();
  handledMails.add(key);
}

// FINAL_DOC_SENDERS in .env (comma list of addresses or @domains): when set, only their mails are filed
const allowedSenders = () =>
  String(process.env.FINAL_DOC_SENDERS || '')
    .split(',')
    .map((sender) => sender.trim().toLowerCase())
    .filter(Boolean);

const senderOf = (parsed) => {
  const first = parsed.from && parsed.from.value && parsed.from.value[0];
  return String((first && first.address) || '').toLowerCase();
};

function senderAllowed(sender) {
  const allowed = allowedSenders();
  if (allowed.length === 0) return true;
  return allowed.some((entry) => (entry.startsWith('@') ? sender.endsWith(entry) : sender === entry));
}

// a PDF by its type or by its name; an attachment may come without a name
const isPdf = (attachment) =>
  attachment.contentType === 'application/pdf' ||
  String(attachment.filename || '')
    .toLowerCase()
    .endsWith('.pdf');

/**
 * The SB number a text names: the one after "SB No", else the seven-digit number that is the SB No of one of our
 * export jobs, else the first seven-digit number (as before, for a job whose SB No is not entered yet).
 */
async function sbNoIn(text) {
  const named = String(text || '').match(SB_NO_IN_SUBJECT);
  if (named) return named[1];
  const numbers = [...new Set(String(text || '').match(SEVEN_DIGIT_NUMBERS) || [])];
  if (numbers.length === 0) return null;
  if (numbers.length > 1) {
    try {
      const ours = await ExportJob.findOne({ where: { sbNo: { [Op.in]: numbers } }, attributes: ['sbNo'] });
      if (ours && ours.sbNo) return String(ours.sbNo);
    } catch (error) {
      console.warn('[EmailListener] SB No lookup:', error.message);
    }
  }
  return numbers[0];
}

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

// the SB number comes from the subject, else from the first PDF file name that has one; returns how many were filed
async function saveFinalDocuments(parsed, subject, messageId) {
  let sbNo = await sbNoIn(subject);
  let filed = 0;
  for (const attachment of parsed.attachments) {
    if (!isPdf(attachment) || !attachment.content) continue;
    const filename = attachment.filename || 'document.pdf';
    if (!sbNo) sbNo = await sbNoIn(filename);
    if (!sbNo) continue;

    const docType = documentTypeOf(subject, filename);
    if (docType === 'OTHER') continue;

    const existingDoc = await ExportFinalDoc.findOne({ where: { sbNo, docType } });
    if (existingDoc) {
      console.log(`[EmailListener] Skipping duplicate ${docType} for SB: ${sbNo}`);
      continue;
    }
    await saveFinalDocument({ attachment, filename, sbNo, docType, messageId });
    filed += 1;
  }
  return filed;
}

/**
 * Files the documents of one mail. Only a mail a document was filed from is marked read: the mailbox is the office's
 * own, and the other mails must stay unread for the people who read it. Returns false when it failed (tried again).
 */
async function processEmail(connection, message) {
  const fullBody = message.parts.find((part) => part.which === '');
  const uid = message.attributes.uid;
  try {
    if (!fullBody || !fullBody.body) return true;
    const parsed = await simpleParser(fullBody.body);
    const { messageId } = parsed;
    const subject = parsed.subject || '';

    if (messageId && (await ExportFinalDoc.findOne({ where: { messageId } }))) return true;
    if (!parsed.attachments || parsed.attachments.length === 0) return true;
    const sender = senderOf(parsed);
    if (!senderAllowed(sender)) {
      console.log(`[EmailListener] Not filed: sender ${sender || '(none)'} is not in FINAL_DOC_SENDERS - "${subject}"`);
      return true;
    }
    const filed = await saveFinalDocuments(parsed, subject, messageId);
    if (filed > 0) {
      console.log(`[EmailListener] ${filed} document(s) filed from ${sender || '(no sender)'} - "${subject}"`);
      await connection.addFlags(uid, SEEN_FLAG);
    }
    return true;
  } catch (error) {
    console.error('[EmailListener] Error parsing email UID', uid, error);
    return false;
  }
}

/** processEmail, one mail at a time over all the listeners. */
function processEmailInTurn(connection, message) {
  const turn = filingQueue.then(() => processEmail(connection, message));
  filingQueue = turn.catch(() => {});
  return turn;
}

const imapConfigOf = (profile) => ({
  imap: {
    user: profile.imapEmail,
    password: profile.imapAppPassword,
    host: profile.imapHost || DEFAULT_IMAP_HOST,
    port: profile.imapPort || DEFAULT_IMAP_PORT,
    tls: true,
    authTimeout: IMAP_AUTH_TIMEOUT_MS,
    // Without the server name in the TLS hello, Gmail hands back a self-signed certificate.
    tlsOptions: { rejectUnauthorized, servername: profile.imapHost || DEFAULT_IMAP_HOST },
    keepalive: {
      interval: KEEPALIVE_INTERVAL_MS,
      idleInterval: KEEPALIVE_IDLE_INTERVAL_MS,
      forceNoop: true,
    },
  },
});

async function messageIdOfHeader(headerMessage) {
  const header = headerMessage.parts.find((part) => part.which === HEADER_FIELDS);
  if (!header || !header.body) return null;
  try {
    return (await simpleParser(header.body)).messageId;
  } catch {
    return null;
  }
}

async function startIdleListener(profile, targetFolder, generation) {
  const config = imapConfigOf(profile);
  const mailbox = `${profile.imapEmail}|${targetFolder}`;
  const stillWanted = () => generation === listenerGeneration;
  let connection;
  let reconnectTimer = null;
  let fetching = false;
  let fetchAgain = false;

  // headers first; only a mail not looked at yet is fetched in full
  const fetchRecentOnce = async () => {
    if (!connection || connection.imap.state !== 'authenticated') return;
    const since = new Date();
    since.setDate(since.getDate() - LOOK_BACK_DAYS);
    const headerMessages = await connection.search([['SINCE', since]], { bodies: [HEADER_FIELDS], markSeen: false });
    if (!headerMessages || headerMessages.length === 0) return;

    for (const headerMessage of headerMessages) {
      if (!stillWanted()) return;
      const uid = headerMessage.attributes.uid;
      const messageId = await messageIdOfHeader(headerMessage);
      // a mail is known by its Message-ID (the same in every folder), else by its place in this folder
      const mailKey = messageId ? `id|${messageId}` : `uid|${mailbox}|${uid}`;
      if (handledMails.has(mailKey)) continue;
      if (messageId && (await ExportFinalDoc.findOne({ where: { messageId } }))) {
        rememberHandled(mailKey);
        continue;
      }
      const fullMessages = await connection.search([['UID', uid]], { bodies: [''], markSeen: false });
      if (!fullMessages || fullMessages.length === 0) continue;
      if (await processEmailInTurn(connection, fullMessages[0])) rememberHandled(mailKey);
    }
  };

  // one run at a time per mailbox: a mail arriving during a run starts one more run after it
  const fetchRecent = async () => {
    if (fetching) {
      fetchAgain = true;
      return;
    }
    fetching = true;
    try {
      do {
        fetchAgain = false;
        await fetchRecentOnce();
      } while (fetchAgain && stillWanted());
    } catch (error) {
      console.error(`[EmailListener] Search error in ${targetFolder}:`, error.message);
    } finally {
      fetching = false;
    }
  };

  const reconnectLater = (connect) => {
    if (!stillWanted() || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (stillWanted()) connect();
    }, RECONNECT_DELAY_MS);
  };

  const connectAndIdle = async () => {
    if (!stillWanted()) return;
    let thisConnection = null;
    try {
      thisConnection = await imaps.connect(config);
      // the listeners were restarted while this one was connecting: it is not wanted any more
      if (!stillWanted()) {
        thisConnection.end();
        return;
      }
      connection = thisConnection;
      activeConnections.push(thisConnection);

      thisConnection.imap.on('error', (error) => {
        console.error(`[EmailListener] Connection error on ${targetFolder}:`, error.message);
      });
      thisConnection.on('error', (error) => {
        console.error(`[EmailListener] ImapSimple wrapper error on ${targetFolder}:`, error.message);
      });
      thisConnection.imap.on('end', () => {
        activeConnections = activeConnections.filter((active) => active !== thisConnection);
        if (!stillWanted()) return;
        console.log(`[EmailListener] Connection dropped for ${targetFolder}. Reconnecting in 10s...`);
        reconnectLater(connectAndIdle);
      });

      await thisConnection.openBox(targetFolder);
      console.log(`[EmailListener] 📡 LIVE Watching ${targetFolder} for ${profile.imapEmail}`);

      await fetchRecent();

      thisConnection.imap.on('mail', async () => {
        console.log(`[EmailListener] 🔔 PING: New mail arrived in ${targetFolder}!`);
        await fetchRecent();
      });
    } catch (error) {
      console.error(`[EmailListener] Failed to start IDLE for ${targetFolder}:`, error.message);
      // a half-open connection is closed (its 'end' then asks for the reconnect); with none, ask here
      if (thisConnection && activeConnections.includes(thisConnection)) {
        try {
          thisConnection.end();
        } catch {
          reconnectLater(connectAndIdle);
        }
      } else {
        reconnectLater(connectAndIdle);
      }
    }
  };

  await connectAndIdle();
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

export async function runEmailListener() {
  console.log('[EmailListener] Starting Real-Time IMAP IDLE engine...');
  // listeners of an earlier start stop here: they close and do not reconnect
  listenerGeneration += 1;
  const generation = listenerGeneration;
  try {
    const profiles = await IcegateProfile.findAll({
      where: {
        imapEmail: { [Op.not]: null, [Op.ne]: '' },
        imapAppPassword: { [Op.not]: null, [Op.ne]: '' },
      },
    });

    if (profiles.length === 0) {
      console.log('[EmailListener] No profiles configured. Listener waiting.');
      return;
    }

    // two ICEGATE profiles may share one mailbox: each mailbox folder is watched once
    const watched = new Set();
    for (const profile of profiles) {
      for (const targetFolder of foldersOf(profile)) {
        const mailbox = `${String(profile.imapEmail).trim().toLowerCase()}|${targetFolder}`;
        if (watched.has(mailbox)) continue;
        watched.add(mailbox);
        startIdleListener(profile, targetFolder, generation);
      }
    }
  } catch (error) {
    console.error('[EmailListener] General Error:', error.message);
  }
}

export async function restartEmailListeners() {
  console.log('[EmailListener] Restarting email listeners due to profile update...');
  // raised before the connections are closed, so their 'end' does not start a reconnect of the old listeners
  listenerGeneration += 1;
  for (const connection of activeConnections) {
    try {
      connection.end();
    } catch {
      // already closed
    }
  }
  activeConnections = [];
  await runEmailListener();
}
