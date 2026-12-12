import { BadRequestError, ConflictError, NotFoundError } from '../../../../core/http/index.js';
import { Airwaybill, AwbLog, AwbTracking, HouseAWB } from '../../../../models/index.js';
import { keepSentMessage, lastSent, listMessages, messageById } from '../../../../utils/awb/awbEdiMessages.js';
import { ediReadyErrors } from '../../../../utils/awb/awbSave.js';
import { downloadAndProcessFsu } from '../../../../utils/awb/FsuService.js';
import IataPayloadGenerator from '../../../../utils/awb/IataPayloadGenerator.js';
import { awbSchema } from '../../../../utils/awb/iataValidation.js';
import {
  generateXffm,
  generateXfhl,
  generateXfwb,
  generateXfzb,
  liveHousesOf,
} from '../../../../utils/awb/XmlPayloadGenerator.js';
import { getSftpConfigStatus, uploadWithRetry } from '../../../../utils/integrations/SftpService.js';
import { ourCompany } from '../shared/companyHeader.js';
import { logUnexpectedError } from '../shared/errorLog.js';
import { consolErrors } from '../shared/masterAwb.js';

const awbNotFound = () => new NotFoundError('AWB not found', { body: { error: 'AWB not found' } });

function voidCannotBeSent(awb) {
  const message = `${awb.awbNumber} is VOID - it cannot be sent`;
  return new ConflictError(message, { body: { success: false, error: message } });
}

function notReadyForEdi(errors) {
  const message = 'Not ready for EDI: ' + errors.join('; ');
  return new BadRequestError(message, { body: { success: false, error: message, errors } });
}

function noLiveHouse(awb) {
  const message = `No live HAWB is linked to ${awb.awbNumber}`;
  return new BadRequestError(message, { body: { success: false, error: message } });
}

function assertCanBeSent(awb, readyType) {
  if (awb.status === 'VOID') throw voidCannotBeSent(awb);
  const ready = ediReadyErrors(awb, readyType);
  if (ready.length) throw notReadyForEdi(ready);
}

/** The houses are the content of the FHL / FZB: every live house must be ready and fit inside the master. */
async function liveHousesReadyToSend(master) {
  const houses = await liveHousesOf(master, true);
  if (!houses.length) throw noLiveHouse(master);
  const problems = consolErrors(master, houses);
  if (problems.length) throw notReadyForEdi(problems);
  return houses;
}

/** Unexpected SFTP / generation failures are written to the console with the message name, then answered. */
const withSftpErrorLog = (label, send) =>
  logUnexpectedError((error) => console.error(`[SFTP] ${label} error:`, error.message), send);

const transmittedAnswer = (message, fileName, awb) => ({
  success: true,
  message,
  fileName,
  awbNumber: awb.awbNumber,
  transmittedAt: new Date().toISOString(),
});

// A send can wait several minutes on the SFTP retries. Until it ends, the same message of the same AWB is not
// started again: a second click (or a second user) would put a second file in the airline's mailbox.
const sendsInProgress = new Map();

const whenText = (date) =>
  new Date(date).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

function stillBeingSent(kind, awb, running) {
  const message = `${kind} for ${awb.awbNumber} is still being sent (started ${whenText(running.since)}). Wait for it to finish.`;
  return new ConflictError(message, { body: { success: false, error: message, inProgress: true } });
}

function sentBefore(kind, awb, earlier) {
  const by = earlier.user && !/^system$/i.test(earlier.user) ? ` by ${earlier.user}` : '';
  const message = `${kind} for ${awb.awbNumber} was already sent on ${whenText(earlier.at)}${by}. It was not sent again.`;
  return new ConflictError(message, {
    body: { success: false, error: message, alreadySent: true, lastSentAt: earlier.at, lastSentBy: earlier.user || '' },
  });
}

/** The last time this message reached the airline; a lookup that fails counts as "never" (it must not block a send). */
async function earlierSend(kind, sentWhere) {
  try {
    return await lastSent({ messageType: kind, ...sentWhere });
  } catch (error) {
    console.warn(`[EDI] could not check whether ${kind} was sent before:`, error.message);
    return null;
  }
}

/**
 * Runs one send, once. A message that already reached the airline goes out again only when the user said so
 * (body.resend - the screen sets it after its "already sent" warning), and never while an earlier send of it is
 * still running.
 */
async function sendOnce({ kind, awb, body, sentWhere }, send) {
  const key = `${kind}:${awb.awbNumber}`;
  const running = sendsInProgress.get(key);
  if (running) throw stillBeingSent(kind, awb, running);
  sendsInProgress.set(key, { since: new Date() });
  try {
    if (!(body && body.resend === true)) {
      const earlier = await earlierSend(kind, sentWhere);
      if (earlier) throw sentBefore(kind, awb, earlier);
    }
    return await send();
  } finally {
    sendsInProgress.delete(key);
  }
}

/** Uploads one file and keeps a copy of it either way: what reached the airline, or what failed and why. */
async function uploadAndKeep({ messageType, awbNumber, hawbNumber, fileName, xml, user }) {
  const copy = { messageType, awbNumber, hawbNumber, fileName, content: xml, user };
  try {
    const result = await uploadWithRetry(xml, fileName, messageType.toLowerCase());
    await keepSentMessage({ ...copy, sent: true, detail: result.message });
    return result;
  } catch (error) {
    await keepSentMessage({ ...copy, sent: false, detail: error.message });
    throw error;
  }
}

const senderOf = (body) => (body && body.user) || 'System';

export async function generateFwbText(awbId) {
  return { success: true, payload: await IataPayloadGenerator.generateFwb(awbId) };
}

export async function generateFhlText(awbId) {
  return { success: true, payload: await IataPayloadGenerator.generateFhl(awbId) };
}

/** XFWB with our address in the forwarder block. */
export const buildXfwb = (awbId) => generateXfwb(awbId, { companyOf: ourCompany });

export const buildXfhl = (awbId) => generateXfhl(awbId);

export const sftpStatus = () => getSftpConfigStatus();

export async function pollFsuNow() {
  return { success: true, ...(await downloadAndProcessFsu()) };
}

/** A sent FWB shows as submitted on the dashboard; a resent FWB clears the old rejection (FNA). */
async function markFwbSubmitted(awb) {
  try {
    const [tracking] = await AwbTracking.findOrCreate({
      where: { awbNumber: awb.awbNumber, hawbNumber: null },
      defaults: {
        awbNumber: awb.awbNumber,
        hawbNumber: null,
        documentType: awb.type === 'MAWB' ? 'MASTER' : 'AIR WAYBILL',
        saved: true,
        origin: awb.origin || '',
        destination: awb.destination || '',
        departureDate: awb.flightDate1 || '',
        status: 'PENDING',
      },
    });
    await tracking.update({ submittedToAirline: true, saved: true, ...(tracking.fna ? { fna: null } : {}) });
  } catch (error) {
    console.warn('[Tracking] submit flag:', error.message);
  }
}

/** XFWB to Descartes myVan by SFTP; the AWB becomes TRANSMITTED. */
export function sendXfwb(awbId, body) {
  return withSftpErrorLog('send-xfwb', async () => {
    const awb = await Airwaybill.findByPk(awbId);
    if (!awb) throw awbNotFound();
    assertCanBeSent(awb, 'AWB');

    return sendOnce({ kind: 'XFWB', awb, body, sentWhere: { awbNumber: awb.awbNumber } }, async () => {
      const user = senderOf(body);
      const xml = await buildXfwb(awbId);
      const fileName = `${awb.awbNumber || 'UNKNOWN'}_XFWB.xml`; // the dash stays: "020-12345678_XFWB.xml" per IATA naming
      const result = await uploadAndKeep({ messageType: 'XFWB', awbNumber: awb.awbNumber, fileName, xml, user });

      await awb.update({ status: 'TRANSMITTED' });
      await markFwbSubmitted(awb);
      try {
        await AwbLog.create({
          awbNumber: awb.awbNumber,
          action: 'FWB_TRANSMITTED',
          user,
          details: 'FWB (XFWB) transmitted via SFTP',
        });
      } catch {
        /* the log never stops a sent message */
      }
      return transmittedAnswer(result.message, fileName, awb);
    });
  });
}

async function findAwbOrHouse(awbId) {
  const master = await Airwaybill.findByPk(awbId);
  if (master) return { awb: master, modelType: 'MAWB' };
  return { awb: await HouseAWB.findByPk(awbId), modelType: 'HAWB' };
}

/** XFHL (house list of a consol) to myVan; the record becomes TRANSMITTED and its tracking rows submitted. */
export function sendXfhl(awbId, body) {
  return withSftpErrorLog('send-xfhl', async () => {
    const { awb, modelType } = await findAwbOrHouse(awbId);
    if (!awb) throw awbNotFound();
    assertCanBeSent(awb, modelType === 'HAWB' ? 'HAWB' : 'MAWB');
    if (modelType === 'MAWB') await liveHousesReadyToSend(awb);

    // a house's own list is filed under its master, with the house number; a master's list has no house number
    const copyKeys =
      modelType === 'HAWB'
        ? { awbNumber: awb.masterAwbNumber || awb.awbNumber, hawbNumber: awb.awbNumber }
        : { awbNumber: awb.awbNumber };

    return sendOnce({ kind: 'XFHL', awb, body, sentWhere: copyKeys }, async () => {
      const user = (body && body.user) || 'SYSTEM';
      const xml = await buildXfhl(awbId);
      const fileName = `${awb.awbNumber || 'UNKNOWN'}_XFHL.xml`; // the dash stays: "020-12345678_XFHL.xml" per IATA naming
      const result = await uploadAndKeep({ messageType: 'XFHL', ...copyKeys, fileName, xml, user });

      await awb.update({ status: 'TRANSMITTED' });
      try {
        await AwbTracking.update(
          { submittedToAirline: true, status: 'TRANSMITTED' },
          { where: { awbNumber: awb.awbNumber } },
        );
      } catch {
        /* tracking is not needed to send */
      }
      try {
        await AwbLog.create({
          awbNumber: awb.awbNumber || 'UNKNOWN',
          action: 'FHL_TRANSMITTED',
          user,
          details: 'XFHL sent. File: ' + fileName + '. Type: ' + modelType,
        });
      } catch {
        /* the log never stops a sent message */
      }
      return transmittedAnswer(result.message, fileName, awb);
    });
  });
}

/** One XFZB (house waybill) per live house of the master. The security status goes in the OCI rows. */
export function sendXfzb(awbId, body) {
  return withSftpErrorLog('send-xfzb', async () => {
    const awb = await Airwaybill.findByPk(awbId);
    if (!awb) throw awbNotFound();
    assertCanBeSent(awb, 'AWB');
    await liveHousesReadyToSend(awb);

    // XFZB goes out as one file per house, so "sent before" means: any house of this master
    const sentWhere = { awbNumber: awb.awbNumber, anyHouse: true };
    return sendOnce({ kind: 'XFZB', awb, body, sentWhere }, async () => {
      const user = senderOf(body);
      const houseDocuments = await generateXfzb(awbId);
      const masterDigits = (awb.awbNumber || 'UNKNOWN').replace(/\D/g, '');
      const files = [];
      for (const document of houseDocuments) {
        const fileName = `${masterDigits}_${document.fileHawb}_XFZB.xml`;
        await uploadAndKeep({
          messageType: 'XFZB',
          awbNumber: awb.awbNumber,
          hawbNumber: document.hawbNumber,
          fileName,
          xml: document.xml,
          user,
        });
        files.push(fileName);
        try {
          await AwbLog.create({
            awbNumber: document.hawbNumber,
            action: 'FZB_TRANSMITTED',
            user,
            details: `FZB (XFZB) sent with master ${awb.awbNumber}`,
          });
        } catch {
          /* the log never stops a sent message */
        }
      }
      try {
        await AwbLog.create({
          awbNumber: awb.awbNumber,
          action: 'FZB_TRANSMITTED',
          user,
          details: `${files.length} house waybill(s) sent: ${houseDocuments.map((document) => document.hawbNumber).join(', ')}`,
        });
      } catch {
        /* the log never stops a sent message */
      }

      return {
        success: true,
        message: `${files.length} XFZB file(s) sent`,
        fileName: files.join(', '),
        files,
        awbNumber: awb.awbNumber,
        transmittedAt: new Date().toISOString(),
      };
    });
  });
}

/** XFFM (cargo manifest) to myVan. */
export function sendXffm(awbId, body) {
  return withSftpErrorLog('send-xffm', async () => {
    const awb = await Airwaybill.findByPk(awbId);
    if (!awb) throw awbNotFound();
    return sendOnce({ kind: 'XFFM', awb, body, sentWhere: { awbNumber: awb.awbNumber } }, async () => {
      const xml = await generateXffm(awbId);
      const fileName = `${(awb.awbNumber || 'UNKNOWN').replace('-', '')}_XFFM.xml`;
      const result = await uploadAndKeep({
        messageType: 'XFFM',
        awbNumber: awb.awbNumber,
        fileName,
        xml,
        user: senderOf(body),
      });
      return transmittedAnswer(result.message, fileName, awb);
    });
  });
}

const SEND_KINDS = ['XFWB', 'XFHL', 'XFZB', 'XFFM'];

/**
 * GET /:id/sent-info?kind=xfwb - has this message of the AWB / MAWB reached the airline before, and when?
 * The screen asks this before SEND, to warn instead of quietly sending a second copy.
 */
export async function sentInfo(awbId, kindText) {
  const kind = String(kindText || '').toUpperCase();
  if (!SEND_KINDS.includes(kind)) throw new BadRequestError(`kind must be one of ${SEND_KINDS.join(', ')}`);
  const awb = await Airwaybill.findByPk(awbId);
  if (!awb) throw awbNotFound();
  const earlier = await lastSent({ messageType: kind, awbNumber: awb.awbNumber, anyHouse: kind === 'XFZB' });
  const running = sendsInProgress.get(`${kind}:${awb.awbNumber}`);
  return {
    success: true,
    kind,
    awbNumber: awb.awbNumber,
    alreadySent: !!earlier,
    lastSentAt: earlier ? earlier.at : null,
    lastSentBy: earlier ? earlier.user || '' : '',
    fileName: earlier ? earlier.fileName || '' : '',
    inProgress: !!running,
  };
}

/** GET /edi-log - the kept copies, newest first (awbNumber / hawbNumber / direction / status / limit), without content. */
export async function ediLog(query) {
  return { success: true, data: await listMessages(query || {}) };
}

/** GET /edi-log/:id/file - one kept copy with the file as it was sent or received. */
export async function ediLogFile(id) {
  const message = await messageById(id);
  if (!message) throw new NotFoundError('Message not found', { body: { success: false, error: 'Message not found' } });
  return { success: true, data: message.toJSON() };
}

const ediMessageTypeOf = (type) => {
  if (type === 'MAWB') return 'XFWB';
  if (type === 'HAWB') return 'XFHL';
  return type;
};

function dryRunPayload({ awbNumber, type, formData }) {
  return {
    awbNumber: awbNumber || 'DRAFT',
    type: ediMessageTypeOf(type),
    origin: formData?.origin || formData?.dep || 'UNK',
    destination: formData?.destination || formData?.dest || 'UNK',
    totalPieces: parseInt(formData?.totalPieces, 10) || 1,
    grossWeight: parseFloat(formData?.grossWeight) || 0.1,
    shipperName: formData?.shipperName || 'UNKNOWN',
    consigneeName: formData?.consigneeName || 'UNKNOWN',
    shipperAddress: formData?.shipperAddress || 'UNKNOWN',
    consigneeAddress: formData?.consigneeAddress || 'UNKNOWN',
    shipperCity: formData?.shipperCity || 'UNKNOWN',
    consigneeCity: formData?.consigneeCity || 'UNKNOWN',
    currencyCode: formData?.currencyCode || 'USD',
    chargeCode: formData?.chargeCode || 'PP',
    totalVolume: parseFloat(formData?.totalVolume) || 0.0,
    shcList: formData?.shcList || [],
    dimLength: formData?.dimLength ? parseInt(formData.dimLength, 10) : undefined,
    dimWidth: formData?.dimWidth ? parseInt(formData.dimWidth, 10) : undefined,
    dimHeight: formData?.dimHeight ? parseInt(formData.dimHeight, 10) : undefined,
  };
}

/** VALIDATE EDI: the IATA rules on the screen fields, nothing saved. Returns the problems ([] when none). */
export function dryRunValidationErrors(body) {
  const result = awbSchema.safeParse(dryRunPayload(body));
  if (result.success) return [];
  const issues = result.error.issues || result.error.errors || [];
  return issues.map((issue) => `${(issue.path || []).join('.').toUpperCase()}: ${issue.message}`);
}
