// Copies of the airline messages (table AwbEdiMessages).
// A copy is kept when a message is sent (XFWB, XFHL, XFZB, XFFM) and when a status file comes back (FSU). They are
// read by the AWB log window, by Track Shipments -> Airline messages, and by the "already sent" check that runs
// before a message goes out a second time.
import fs from 'node:fs';
import path from 'node:path';
import { Op } from '../../config/database.js';
import { AwbEdiMessage, AwbLog } from '../../models/index.js';

const MAX_DETAIL = 500;
const DEFAULT_LIST_SIZE = 200;
const MAX_LIST_SIZE = 500;
// a received file that could not be written to the database is put here instead: the airline's mailbox deletes a
// file once it is downloaded, so this is the only copy left
const NOT_SAVED_DIR = path.resolve(import.meta.dirname, '..', '..', '..', 'logs', 'fsu-not-saved');

// sends made before the copies were kept are only in the AWB log, under these actions
const LOG_ACTION_OF = { XFWB: 'FWB_TRANSMITTED', XFHL: 'FHL_TRANSMITTED', XFZB: 'FZB_TRANSMITTED' };

const clip = (text, max) => String(text ?? '').slice(0, max);
const bare = (number) =>
  String(number || '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();

/** The spellings an AWB number may be stored under: as given, digits only, and 176-12345675. */
function numberVariants(number) {
  const digits = bare(number);
  const dashed = /^\d{11}$/.test(digits) ? `${digits.slice(0, 3)}-${digits.slice(3)}` : '';
  return [...new Set([String(number || '').trim(), digits, dashed].filter(Boolean))];
}

/**
 * Keeps a copy of a message we sent, or tried to send (sent: false, detail = why it failed).
 * It never throws: a copy that cannot be kept must not stop a send, or make a sent message look failed.
 */
export async function keepSentMessage({ awbNumber, hawbNumber, messageType, fileName, content, sent, detail, user }) {
  try {
    return await AwbEdiMessage.create({
      awbNumber: awbNumber || null,
      hawbNumber: hawbNumber || null,
      direction: 'OUT',
      messageType,
      fileName,
      content,
      status: sent ? 'SENT' : 'FAILED',
      detail: clip(detail, MAX_DETAIL),
      user: user || 'System',
    });
  } catch (error) {
    console.warn(`[EDI copy] ${messageType} ${fileName} was not kept:`, error.message);
    return null;
  }
}

function writeToNotSavedFolder(fileName, content) {
  try {
    fs.mkdirSync(NOT_SAVED_DIR, { recursive: true });
    const safeName = String(fileName || 'file').replace(/[^A-Za-z0-9._-]+/g, '_');
    const target = path.join(NOT_SAVED_DIR, `${Date.now()}_${safeName}`);
    fs.writeFileSync(target, content, 'utf8');
    console.warn(`[EDI copy] kept on disk instead: ${target}`);
  } catch (error) {
    console.error(`[EDI copy] ${fileName} could not be kept anywhere:`, error.message);
  }
}

function receivedDetail({ codes, unknownCodes, newEvents, failedCodes, problem }) {
  const parts = [];
  if (codes.length) parts.push(`${codes.length} status(es): ${codes.join(', ')} (${newEvents} new)`);
  else parts.push('No status could be read from this file');
  if (unknownCodes.length) parts.push(`not a known status: ${unknownCodes.join(', ')}`);
  if (failedCodes.length) parts.push(`could not be recorded: ${failedCodes.join(', ')}`);
  if (problem) parts.push(`error: ${problem}`);
  return parts.join(' · ');
}

/**
 * Keeps a copy of a file the airline sent, with what was understood of it. A file nothing could be read from is
 * kept as NOT_READ, so someone can open it and see what the airline said. Never throws.
 */
export async function keepReceivedFile({
  fileName,
  content,
  awbNumber,
  codes = [],
  unknownCodes = [],
  failedCodes = [],
  newEvents = 0,
  problem = '',
}) {
  const understood = codes.length > 0 && !problem && !failedCodes.length;
  try {
    return await AwbEdiMessage.create({
      awbNumber: awbNumber || null,
      hawbNumber: null,
      direction: 'IN',
      messageType: codes.length ? 'FSU' : 'FILE',
      fileName,
      content,
      status: understood ? 'READ' : 'NOT_READ',
      detail: clip(receivedDetail({ codes, unknownCodes, newEvents, failedCodes, problem }), MAX_DETAIL),
      user: null,
    });
  } catch (error) {
    console.warn(`[EDI copy] received file ${fileName} was not kept in the database:`, error.message);
    writeToNotSavedFolder(fileName, content);
    return null;
  }
}

/**
 * When this message last reached the airline, or null if it never did.
 * A master is asked without a house number; anyHouse counts a message of any of its houses (XFZB goes out as one
 * file per house). A house is asked with its own number.
 */
export async function lastSent({ awbNumber, hawbNumber, messageType, anyHouse = false }) {
  const where = { direction: 'OUT', status: 'SENT', messageType, awbNumber: numberVariants(awbNumber) };
  if (!anyHouse) where.hawbNumber = hawbNumber || null;
  const copy = await AwbEdiMessage.findOne({ where, order: [['createdAt', 'DESC']] });
  if (copy) return { at: copy.createdAt, user: copy.user, fileName: copy.fileName };

  const action = LOG_ACTION_OF[messageType];
  if (!action) return null;
  const log = await AwbLog.findOne({
    where: { awbNumber: numberVariants(hawbNumber || awbNumber), action },
    order: [['createdAt', 'DESC']],
  });
  return log ? { at: log.createdAt, user: log.user, fileName: '' } : null;
}

function listFilter({ awbNumber, hawbNumber, direction, status }) {
  const where = {};
  const house = String(hawbNumber || '').trim();
  if (awbNumber) where.awbNumber = numberVariants(awbNumber);
  // a house shows its own messages and its master's (the house travels on the master's FWB and FHL)
  if (house && awbNumber) where[Op.or] = [{ hawbNumber: house }, { hawbNumber: null }];
  else if (house) where.hawbNumber = house;
  if (direction === 'IN' || direction === 'OUT') where.direction = direction;
  if (status) where.status = String(status).toUpperCase();
  return where;
}

/** The newest messages first, without their content (the list can be long; the file is fetched when it is opened). */
export async function listMessages(query = {}) {
  const asked = parseInt(query.limit, 10);
  const limit = Math.min(asked > 0 ? asked : DEFAULT_LIST_SIZE, MAX_LIST_SIZE);
  const rows = await AwbEdiMessage.findAll({
    where: listFilter(query),
    attributes: { exclude: ['content'] },
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
  });
  return rows.map((row) => row.toJSON());
}

/** One message with its content, or null. */
export const messageById = (id) => AwbEdiMessage.findByPk(id);
