// Sending a CSN file straight to ICEGATE and asking for its answer, over ICEGATE's SCMTR Open API ("API Contract
// Document - SCMTR Open API Filing", version 1.6.1): log in with the API key of the ICEGATE profile, upload the signed
// JSON file, keep the unique id ICEGATE gives, and ask with that id for the acknowledgement.
//
// The login, the DSC signing and the reading of the answer are the ones the Bill of Entry / Shipping Bill filing
// already uses (modules/icegate/filing, utils/customs/icegateAck.js). No CSN has gone this way yet: whether ICEGATE
// lets message SACHM22 in through the API for this office shows with the first file.
import axios from 'axios';
import { ApiError, BadRequestError } from '../../../core/http/index.js';
import { IcegateProfile } from '../../../models/index.js';
import { fetchAck, metaStatusOf } from '../../../utils/customs/icegateAck.js';
import { httpsAgent } from '../../../utils/integrations/tls.js';
import { attachDigSign, isCmsSignature, signJsonWithDsc } from '../../icegate/filing/dscSigner.service.js';
import {
  buildFilingForm,
  fileTaken,
  getAuthToken,
  getIcegateConfig,
  loggedAnswer,
  sendFilingForm,
} from '../../icegate/filing/filing.service.js';

const UPLOAD_TIMEOUT_MS = 60000;
// the upload address of the SCMTR contract; the one the BE / SB filing uses is tried when ICEGATE has no such address
const SCMTR_UPLOAD_PATH = '/jsonfiling/v1.0/api/inbound/uploadFile';
const NO_SUCH_ADDRESS = new Set([404, 405]);

const text = (value) => String(value ?? '').trim();
const answer = (message, extra) => ({ body: { success: false, error: message, ...extra } });
const badRequest = (message, extra) => new BadRequestError(message, answer(message, extra));
// 502, not 500: a 500 is shown on screen as "Server error (ref ...)" and what ICEGATE said would be lost
const icegateTrouble = (message, extra) => new ApiError(502, message, answer(message, extra));

/** F_SACHM22_SCE_<id>_<no>_<date>_DEC.json -> ..._DECSigned.json: the name of the signed file, as ICEGATE's signer gives it. */
export const signedFileName = (fileName) => text(fileName).replace(/_DEC\.json$/i, '_DECSigned.json');

/** The ICEGATE ID a file says it comes from (headerField.senderID). */
export function senderOfFile(content) {
  try {
    return text(JSON.parse(content).headerField?.senderID);
  } catch {
    return '';
  }
}

// the login of the ICEGATE ID the file goes out as: Settings > ICEGATE profiles
async function configOf(senderId) {
  if (!senderId) throw badRequest('The file names no ICEGATE ID (sender): make the file again');
  const profiles = await IcegateProfile.findAll({ where: { loginId: senderId }, order: [['id', 'ASC']] });
  const profile = profiles.find((one) => one.isDefault) || profiles[0];
  if (!profile)
    throw badRequest(
      `There is no ICEGATE profile for ICEGATE ID ${senderId}. Add it in Settings > ICEGATE profiles, with its API key.`,
    );
  const config = await getIcegateConfig(profile.id);
  if (!text(config.apiKey))
    throw badRequest(
      `The ICEGATE profile of ${senderId} has no API key. ICEGATE gives it under My Profile > Generate API Key.`,
    );
  return config;
}

async function tokenOf(config) {
  let tokenData;
  try {
    tokenData = await getAuthToken(config);
  } catch (error) {
    const said = error.response?.data?.message || error.response?.data?.error || error.message;
    throw icegateTrouble(`Could not log in to ICEGATE as ${config.loginId}: ${said}. Nothing was sent.`);
  }
  if (!tokenData.token)
    throw icegateTrouble(
      `ICEGATE gave no token for ${config.loginId}${tokenData.message ? ': ' + tokenData.message : ''}. Nothing was sent.`,
    );
  return tokenData;
}

/**
 * Signs the file with the DSC token. Returns { fileText, fileName, signerCn, signature, warning }; fileText is the
 * file with its digSign block, as ICEGATE's own signer writes it.
 */
export async function signCsnFile({ fileName, content, pin }) {
  if (!text(pin)) throw badRequest('Type the PIN of the DSC token: ICEGATE takes a CSN only signed');
  let signature;
  try {
    signature = await signJsonWithDsc(content, text(pin));
  } catch (error) {
    throw new ApiError(
      error.httpStatus || 424,
      error.userMessage || error.message,
      answer(error.userMessage || error.message),
    );
  }
  const fileText = attachDigSign(content, signature);
  try {
    if (!JSON.parse(fileText).digSign) throw new Error('no digSign');
  } catch {
    throw badRequest('The signed file did not come out as JSON. Make the file again and sign that one.');
  }
  return {
    fileText,
    fileName: signedFileName(fileName),
    signerCn: signature.signerCn,
    signature,
    warning: signature.certificateB64
      ? ''
      : 'The signer did not give the certificate, so ICEGATE will most likely refuse the signature: update the Local Signer.',
  };
}

const uploadTo = (url, form, token) =>
  axios.post(url, form, {
    headers: { ...form.getHeaders(), token },
    httpsAgent,
    timeout: UPLOAD_TIMEOUT_MS,
    validateStatus: null,
  });

// did the request leave this machine? A refused or unknown address means ICEGATE never saw the file
const neverLeft = (error) =>
  /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH/.test(String(error.code || error.message));

/**
 * Signs the CSN file and uploads it to ICEGATE as the ICEGATE ID it names. Returns what to keep on the filing:
 * { uniqueId, message, sentAs, signedBy, fileText, fileName, warning }. Throws when the file was not taken, saying
 * whether ICEGATE can have it or not.
 */
export async function sendCsnFile({ fileName, content, pin }) {
  const config = await configOf(senderOfFile(content));
  const signed = await signCsnFile({ fileName, content, pin });
  const tokenData = await tokenOf(config);
  const signing = { signatureB64: signed.signature.signatureB64, attachP7s: isCmsSignature(signed.signature) };
  const newForm = () => buildFilingForm(signed.fileName, signed.fileText, signing);

  let response;
  try {
    response = await uploadTo(config.baseUrl + SCMTR_UPLOAD_PATH, newForm(), tokenData.token);
    // an address ICEGATE does not have took nothing: the file goes to the address the BE / SB filing uses
    if (NO_SUCH_ADDRESS.has(response.status)) {
      console.log('[ICEGATE] CSN upload: no', SCMTR_UPLOAD_PATH, `(HTTP ${response.status}) - trying fileSubmit`);
      response = await sendFilingForm(config, tokenData, newForm());
    }
  } catch (error) {
    if (neverLeft(error)) throw icegateTrouble(`Could not reach ICEGATE: ${error.message}. Nothing was sent.`);
    throw icegateTrouble(
      `ICEGATE did not answer (${error.message}). It may or may not have the file: look on ICEGATE, or wait for its mail, before sending again.`,
      { uncertain: true },
    );
  }
  const said = response.data;
  console.log(
    '[ICEGATE] CSN upload',
    signed.fileName,
    'as',
    config.loginId,
    '| status:',
    response.status,
    '|',
    loggedAnswer(said ?? ''),
  );
  if (!fileTaken(response.status, said)) {
    const reason =
      text(said?.errorMessage) || text(said?.message) || text(said?.validationStatus) || `HTTP ${response.status}`;
    throw badRequest(`ICEGATE did not take the file: ${reason}`, {
      details: typeof said === 'object' ? said : undefined,
    });
  }
  return {
    uniqueId: text(said.uniqueId),
    message: text(said.message) || text(said.validationStatus),
    sentAs: config.loginId,
    signedBy: signed.signerCn,
    fileText: signed.fileText,
    fileName: signed.fileName,
    warning: signed.warning,
  };
}

const looksLikeCsnReply = (ack) => !!ack && typeof ack === 'object' && !!(ack.master || ack.errorDetails);
const NOT_ABOUT_THE_FILE =
  /authori[sz]ation failed|not allowed|unauthori[sz]ed|invalid token|token (is |has )?(invalid|expired|missing)|is required|not mapped/i;

/**
 * Asks ICEGATE what became of an uploaded file. Returns { state, status, replyText }:
 * state 'answered' = the acknowledgement (or schema refusal) file is in replyText; 'pending' = still being checked;
 * 'refused' = ICEGATE turned the file away before customs saw it (status says why). Throws when ICEGATE did not
 * answer about the file at all (wrong ICEGATE ID, login trouble) - that says nothing about the file.
 */
export async function askCsnAnswer({ uniqueId, senderId }) {
  const config = await configOf(senderId);
  const tokenData = await tokenOf(config);
  let reply;
  try {
    reply = await fetchAck(config, tokenData.token, uniqueId, config.loginId);
  } catch (error) {
    throw icegateTrouble(`Could not reach ICEGATE: ${error.message}`);
  }
  const status = metaStatusOf(reply.meta);
  if (looksLikeCsnReply(reply.ack)) return { state: 'answered', status, replyText: reply.ackText };
  if (NOT_ABOUT_THE_FILE.test(status) || reply.httpStatus >= 400)
    throw icegateTrouble(`ICEGATE did not answer about the file: ${status || 'HTTP ' + reply.httpStatus}`);
  if (/rejected|failed|invalid/i.test(status) && !/in progress|pending/i.test(status))
    return { state: 'refused', status, replyText: reply.ackText };
  return { state: 'pending', status: status || 'ICEGATE has no answer yet', replyText: '' };
}
