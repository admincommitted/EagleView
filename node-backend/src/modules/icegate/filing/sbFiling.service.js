import { ExportJob, Uqc } from '../../../models/index.js';
import { Op } from '../../../config/database.js';
import {
  ApiError,
  BadRequestError,
  ConflictError,
  InternalServerError,
  NotFoundError,
} from '../../../core/http/index.js';
import { buildSB_CACHE01 } from '../../../utils/customs/IcegateJsonBuilder.js';
import { validateIcegateJson } from '../../../utils/customs/icegateValidate.js';
import { SB2_NUMBERS } from '../../../utils/customs/exportJobValidate.js';
import { unitCodesOf } from '../../../utils/customs/sbSchemeParts.js';
import { checkJobNo } from '../../../utils/customs/icegateJobNo.js';
import { writeFlat } from '../../../utils/customs/sbFileReader.js';
import { checkSbAck } from '../../../utils/customs/icegateAck.js';
import { logIcegate } from '../../../utils/customs/icegateLog.js';
import { closeSbUnlock } from '../../customs/export-job/exportFiledLock.js';
import { loadExportJob } from '../../customs/export-job/exportJob.service.js';
import { validityWarningsOf } from '../../settings/validity-alerts/validityAlerts.service.js';
import { fileSignedOnPc } from '../../../utils/customs/signedOnPc.js';
import { savedSbRequest } from './savedSbRequest.service.js';
import { attachDigSign } from './dscSigner.service.js';
import {
  buildFilingForm,
  fileTaken,
  getAuthToken,
  getIcegateConfig,
  icegateErrorMessage,
  icegateUnreachable,
  isJobProblem,
  loggedAnswer,
  loginForFiling,
  rethrowApiError,
  sendFilingForm,
  signFilingFile,
  signForChecking,
  signedCheckFileName,
  signedFiling,
} from './filing.service.js';

const FRESH_SB_INDICATOR = 'P';
const TEST_SB_INDICATOR = 'T';
const DRAFT_STATUSES = [{ status: null }, { status: 'DRAFT' }, { status: '' }];
const SB_STATE_ATTRIBUTES = ['sbNo', 'sbDate', 'icegateUniqueId', 'icegateStatus', 'additionalData'];
const ACK_JOB_ATTRIBUTES = ['icegateStatus', 'icegateUniqueId', 'sbNo', 'sbDate', 'status'];
const STORED_ACK_ATTRIBUTES = ['id', 'icegateStatus', 'icegateUniqueId', 'sbNo', 'sbDate', 'additionalData'];

const ackHelpers = { getIcegateConfig, getAuthToken };

function parseAdditionalData(text) {
  try {
    return JSON.parse(text || '{}') || {};
  } catch {
    return {};
  }
}

const filedShippingBill = (jobData) => {
  const number = String((jobData && (jobData.sbNo || jobData.sbNumber)) || '').trim();
  return number ? { no: number, date: String((jobData && jobData.sbDate) || '').trim() } : null;
};

const filedSbNote = (filed) =>
  `This job already has SB No ${filed.no}${filed.date ? ' dt ' + filed.date : ''} (filed).` +
  ' A file made now is a NEW Shipping Bill, so its SB No / date are left blank. For a change to the filed SB use Amend in the Export job list.';

/**
 * The SB state of the job: the saved job counts as well as the screen (the screen may be older than the SB No).
 * When the saved job cannot be read the error goes on (nothing is sent): "was it sent already?" must not be answered
 * from the browser's copy alone.
 */
async function savedSbFields(exportData) {
  const screenJob = exportData || {};
  if (!screenJob.id) return screenJob;
  const job = await ExportJob.findByPk(screenJob.id, { attributes: SB_STATE_ATTRIBUTES });
  if (!job) return screenJob;
  const extra = parseAdditionalData(job.additionalData);
  const savedNumber = job.sbNo || extra.sbNumber;
  return {
    sbNo: savedNumber || screenJob.sbNo || screenJob.sbNumber,
    sbDate: (savedNumber ? job.sbDate || extra.sbDate : screenJob.sbDate) || '',
    icegateUniqueId: job.icegateUniqueId || screenJob.icegateUniqueId,
    icegateStatus: job.icegateStatus || screenJob.icegateStatus,
  };
}

/** filed = the job has an SB No; sent = ICEGATE took the SB and the SB No is not back yet. */
async function shippingBillState(exportData) {
  const jobData = await savedSbFields(exportData);
  const filed = filedShippingBill(jobData);
  const sentAndTaken =
    !filed && jobData.icegateUniqueId && /^(filed|amended)$/i.test(String(jobData.icegateStatus || '').trim());
  return { filed, sent: sentAndTaken ? String(jobData.icegateUniqueId) : null };
}

/** A filed job is not sent again as a fresh SB (an amendment goes on). */
async function checkJobCanBeSent({ exportData, amendment, resendOk }) {
  if (!exportData || amendment) return;
  const state = await shippingBillState(exportData);
  if (state.filed) {
    const message =
      `This job already has SB No ${state.filed.no}${state.filed.date ? ' dt ' + state.filed.date : ''} - it was filed.` +
      ' Sending it again would file a NEW Shipping Bill. For a change use Amend in the Export job list.';
    throw new ConflictError(message, { body: { success: false, filed: true, error: message } });
  }
  if (state.sent && resendOk !== true) {
    const message =
      `This SB was already sent to ICEGATE and accepted (ICEGATE id ${state.sent}); the SB No is not back yet.` +
      ' Send it again only if ICEGATE rejected it.';
    throw new ConflictError(message, { body: { success: false, sent: true, uniqueId: state.sent, error: message } });
  }
}

const screenChecks = (exportData, invoices) => ({
  mode: exportData.shipmentMode,
  epzTyped: exportData.autoField_11,
  chaTyped: exportData.chaNo || exportData.chaCode || '',
  containersTyped: /^LAND$/i.test(exportData.shipmentMode || '') ? 0 : exportData.autoField_20,
  invoices: invoices || [],
  typedNumbers: Object.fromEntries(Object.entries(SB2_NUMBERS).map(([key, label]) => [label, exportData[key]])),
});

/**
 * Rotation, EOU Detail and Job Work as the job holds them, for the Shipping Bill checks, with the unit codes of the
 * UQC master (the Unit of a Job Work row must be one of them). A master that cannot be read gives no codes: the
 * check then takes any two or three letters, so a Shipping Bill is never held up by that alone.
 */
async function schemePartChecks(exportData, items) {
  let uqcRows = [];
  try {
    // read as model rows, not raw: a raw row carries "in use" the way the database stores it (0 / 1 on some)
    uqcRows = (await Uqc.findAll({ attributes: ['uqcCode', 'isActive'] })).map((row) => row.get({ plain: true }));
  } catch (error) {
    console.error('[ICEGATE] UQC master not read for the Job Work unit check:', error.message);
  }
  return { schemeParts: { job: exportData, items: items || [], unitCodes: unitCodesOf(uqcRows) } };
}

const amendmentChecks = ({ exportData, amendReason, amendmentType }) => ({
  amendment: true,
  amendReason,
  amendmentType,
  sbNo: exportData.sbNo || exportData.sbNumber,
  sbDate: exportData.sbDate,
});

// RoDTEP / RoSCTL (and any scheme put in Settings > Validity Alerts) near or past its last day: a warning only. An
// amendment counts for the day of the filed SB, everything else for today.
async function addValidityWarnings(validation, cache01, amendedJob) {
  const sbDay = amendedJob ? /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(amendedJob.sbDate || '')) : null;
  validation.warnings.unshift(...(await validityWarningsOf(cache01, sbDay ? sbDay.slice(1).join('-') : '')));
}

function failValidation(validation) {
  const message = 'Validation failed: fix ' + validation.errors.length + ' error(s) before sending';
  throw new ApiError(422, message, { body: { success: false, error: message, validation } });
}

/** The ICEGATE ID the SB went out with is kept: its reply (getAck) must be asked with that ID. */
async function rememberSenderId(jobId, loginId) {
  const job = await ExportJob.findByPk(jobId, { attributes: ['id', 'additionalData'] });
  if (!job) return;
  const extra = parseAdditionalData(job.additionalData);
  extra.icegateSenderId = loginId;
  delete extra.icegateAck;
  closeSbUnlock(extra);
  await ExportJob.update({ additionalData: JSON.stringify(extra) }, { where: { id: jobId } });
}

async function markJobSent(exportData, answer, amendment, config) {
  try {
    if (exportData && exportData.id) {
      await ExportJob.update(
        {
          icegateStatus: amendment ? 'Amended' : 'Filed',
          icegateUniqueId: answer.uniqueId,
          isAmended: !!amendment,
        },
        { where: { id: exportData.id } },
      );
    }
    // the job leaves DRAFT once the SB is sent (Export dashboard)
    await ExportJob.update({ status: 'SUBMITTED' }, { where: { id: exportData.id, [Op.or]: DRAFT_STATUSES } });
    await rememberSenderId(exportData.id, config.loginId);
  } catch (error) {
    console.error('Failed to update ExportJob DB status:', error.message);
  }
}

const icegateSaid = (answer) => String(answer.message || answer.validationStatus || 'taken').replace(/\.+$/, '');

const sentLogText = (config, signing, answer, headerField) =>
  `SB sent to ICEGATE as ${config.loginId}` +
  `${signing.signerCn ? ', signed by ' + signing.signerCn : ' (NOT signed)'}` +
  `${signing.onPc ? " (EagleView Signer on the sender's PC)" : ''} - Unique ID ${answer.uniqueId || '-'},` +
  ` control no ${headerField.sequenceOrControlNumber || '-'}. ICEGATE: ${icegateSaid(answer)}.`;

async function rejectNotTaken(exportData, config, response, cache01Json, author) {
  const answer = response.data;
  const reason = answer.errorMessage || answer.message || answer.validationStatus || 'no reason given';
  await logIcegate(
    'EXPORT',
    exportData && exportData.id,
    'ICEGATE_NOT_SENT',
    `SB not taken by ICEGATE (as ${config.loginId}, HTTP ${response.status}): ${reason}`,
    author,
  );
  const message = answer.errorMessage || answer.message || 'SB filing failed';
  throw new BadRequestError(message, {
    body: {
      success: false,
      validationStatus: answer.validationStatus,
      error: message,
      details: answer,
      cache01: cache01Json,
    },
  });
}

async function buildCheckedShippingBill(request) {
  const { exportData, items, invoices, indicator, amendment, amendmentType, amendReason, profileId } = request;
  const cache01Json = await buildSB_CACHE01(exportData, items || [], invoices || [], {
    indicator: indicator || FRESH_SB_INDICATOR,
    amendment: !!amendment,
    amendmentType,
    amendReason,
    profileId,
    signerCn: null,
    signedAt: null,
  });
  const validation = validateIcegateJson('SB', cache01Json, {
    ...screenChecks(exportData, invoices),
    ...(await schemePartChecks(exportData, items)),
    ...(amendment ? amendmentChecks(request) : {}),
  });
  if (!amendment) await checkJobNo('SB', validation, exportData, cache01Json);
  if (!validation.ok) failValidation(validation);
  return cache01Json;
}

/**
 * The request with the job read from the database in place of the one the browser sent; the ICEGATE ID, the PIN and
 * the amendment choice stay as sent. What is filed must be the job saved in EagleView: a screen that was changed and
 * not saved would otherwise go to Customs while the job in EagleView says something else. An unsaved job (no id) has
 * nothing to read: the request is used as it is and the file checks stop it.
 */
async function savedShippingBillRequest(request) {
  const screenJob = (request && request.exportData) || {};
  if (!screenJob.id) return request;
  const saved = await savedSbRequest(screenJob.id);
  return { ...request, ...saved };
}

/**
 * The parts of the Shipping Bill that would have been different had it been made from the screen instead of the
 * saved job; [] when both are the same, null when the screen's copy could not be built. Only reported.
 */
async function sbPartsDifferentOnScreen(screenRequest, savedJson, buildOptions) {
  try {
    const { exportData, items, invoices, indicator, amendment, amendmentType, amendReason, profileId } = screenRequest;
    // buildOptions: the options the saved job's SB was built with (a fresh flat file is built without the amendment)
    const options = buildOptions || {
      indicator: indicator || FRESH_SB_INDICATOR,
      amendment: !!amendment,
      amendmentType,
      amendReason,
      profileId,
      signerCn: null,
      signedAt: null,
    };
    const screenJson = await buildSB_CACHE01(exportData, items || [], invoices || [], options);
    // headerField carries the control number and the time of the file, different in every build
    const partsOf = (json) => ({ ...(json.master && typeof json.master === 'object' ? json.master : json) });
    const savedParts = partsOf(savedJson);
    const screenParts = partsOf(screenJson);
    return [...new Set([...Object.keys(savedParts), ...Object.keys(screenParts)])]
      .filter((part) => part !== 'headerField')
      .filter((part) => JSON.stringify(savedParts[part]) !== JSON.stringify(screenParts[part]));
  } catch (error) {
    console.warn('[ICEGATE] submit-sb: the screen copy of the SB could not be built for comparison:', error.message);
    return null;
  }
}

/**
 * The file that was signed on the operator's PC (request.signed), when there is one: checked against the file built
 * from the saved job just now, and refused when it is not that file. null when the server is to sign.
 * sending = the file was on its way to ICEGATE: a refusal is then noted on the job, as every filing that did not go.
 */
async function signedOnPc(screenRequest, builtJson, { jobId, author, sending }) {
  if (!screenRequest.signed) return null;
  try {
    return fileSignedOnPc(screenRequest.signed, builtJson);
  } catch (error) {
    if (sending) {
      const note = 'SB not sent to ICEGATE - the file signed on the PC was not taken: ' + error.message;
      await logIcegate('EXPORT', jobId, 'ICEGATE_NOT_SENT', note, author);
    }
    throw new ApiError(error.statusCode || 400, error.message);
  }
}

// where a login that did not work is noted: on the job's log, as "SB not sent to ICEGATE - ..."
const sbLogNote = (exportData, author) => ({
  module: 'EXPORT',
  jobId: exportData && exportData.id,
  documentLabel: 'SB',
  author,
});

async function fileShippingBill(screenRequest, author) {
  await checkJobCanBeSent(screenRequest);
  if (!screenRequest.exportData) throw new BadRequestError('exportData is required');
  const request = await savedShippingBillRequest(screenRequest);
  const { profileId, pin, exportData, amendment } = request;
  const config = await getIcegateConfig(profileId);
  const tokenData = await loginForFiling(config, sbLogNote(exportData, author));

  const builtJson = await buildCheckedShippingBill(request);
  // signed on the operator's PC: the file that was signed there goes out - the same file, under its own control number
  const fromPc = await signedOnPc(screenRequest, builtJson, {
    jobId: exportData && exportData.id,
    author,
    sending: true,
  });
  const cache01Json = fromPc ? fromPc.json : builtJson;
  const differentParts = request === screenRequest ? [] : await sbPartsDifferentOnScreen(screenRequest, cache01Json);
  const jsonText = fromPc ? fromPc.jsonText : JSON.stringify(cache01Json, null, 2);
  const fileName = 'SB_' + Date.now() + '_CACHE01.json';
  const signing = fromPc
    ? signedFiling(cache01Json, jsonText, fromPc.signature, { onPc: true })
    : await signFilingFile(cache01Json, jsonText, pin, {
        module: 'EXPORT',
        jobId: exportData && exportData.id,
        documentLabel: 'SB',
        author,
      });

  const form = buildFilingForm(fileName, signing.fileText, signing);
  console.log('[ICEGATE] submit-sb — submitting:', fileName, signing.signatureB64 ? '(SIGNED with DSC)' : '(UNSIGNED)');
  const response = await sendFilingForm(config, tokenData, form);
  const answer = response.data;
  console.log('[ICEGATE] submit-sb response:', response.status, loggedAnswer(answer));

  if (!fileTaken(response.status, answer)) await rejectNotTaken(exportData, config, response, cache01Json, author);

  await markJobSent(exportData, answer, amendment, config);
  if (differentParts && differentParts.length) {
    const note =
      'The SB was filed from the SAVED job. The screen it was sent from differed in: ' +
      differentParts.join(', ') +
      '.';
    console.warn('[ICEGATE] submit-sb: job', exportData.id, '-', note);
    await logIcegate('EXPORT', exportData.id, 'ICEGATE_SAVED_JOB', note, author);
  }
  await logIcegate(
    'EXPORT',
    exportData && exportData.id,
    'ICEGATE_SENT',
    sentLogText(config, signing, answer, cache01Json.headerField || {}),
    author,
  );
  return {
    success: true,
    validationStatus: answer.validationStatus,
    message: answer.message || 'SB filed successfully to ICEGATE',
    uniqueId: answer.uniqueId,
    fileName,
    signerCn: signing.signerCn,
    signWarning: signing.signWarning,
    screenDiffered: differentParts && differentParts.length ? differentParts : undefined,
    cache01: cache01Json,
  };
}

/** POST /submit-sb: builds the CACHE01 JSON, signs it with the DSC token and files the Shipping Bill on ICEGATE. */
export async function submitShippingBill(request, author) {
  try {
    return await fileShippingBill(request, author);
  } catch (error) {
    rethrowApiError(error);
    const message = icegateErrorMessage(error);
    console.error('[ICEGATE] submit-sb error:', message);
    await logIcegate(
      'EXPORT',
      request && request.exportData && request.exportData.id,
      'ICEGATE_NOT_SENT',
      'SB not sent to ICEGATE: ' + message,
      author,
    );
    throw new InternalServerError(message, {
      body: { success: false, error: message, details: error.response && error.response.data },
    });
  }
}

async function askShippingBillAcknowledgement(job, options) {
  try {
    return await checkSbAck(job, ackHelpers, options);
  } catch (error) {
    if (isJobProblem(error)) throw new BadRequestError(error.message);
    throw error;
  }
}

async function readSbAcknowledgement({ jobId, profileId, uniqueId }, author) {
  const job = jobId ? await ExportJob.findByPk(jobId) : null;
  if (!job) throw new NotFoundError('Job not found - save the job first');
  const ack = await askShippingBillAcknowledgement(job, { profileId, uniqueId, author });
  const fresh = await ExportJob.findByPk(job.id, { attributes: ACK_JOB_ATTRIBUTES });
  return {
    success: true,
    state: ack.state,
    message: ack.message,
    sbNo: ack.sbNo,
    sbDate: ack.sbDate,
    errors: ack.errors,
    meta: ack.stored.meta,
    ackText: ack.stored.ackText,
    uniqueId: ack.uniqueId,
    senderId: ack.senderId,
    saved: ack.saved,
    job: {
      icegateStatus: fresh.icegateStatus,
      icegateUniqueId: fresh.icegateUniqueId,
      sbNo: fresh.sbNo || '',
      sbDate: fresh.sbDate || '',
      status: fresh.status,
    },
  };
}

/** POST /sb-ack: the ICEGATE reply of a Shipping Bill, asked with the ICEGATE ID it went out with. */
export async function checkSbAcknowledgement(request = {}, author) {
  try {
    return await readSbAcknowledgement(request, author);
  } catch (error) {
    throw icegateUnreachable(error);
  }
}

/** GET /sb-ack/:jobId: the last stored reply, unless it belongs to an earlier filing of the job. */
export async function getStoredSbAcknowledgement(jobId) {
  const job = await ExportJob.findByPk(jobId, { attributes: STORED_ACK_ATTRIBUTES });
  if (!job) throw new NotFoundError('Job not found');
  const extra = parseAdditionalData(job.additionalData);
  const ack = extra.icegateAck;
  if (ack && ack.uniqueId && job.icegateUniqueId && ack.uniqueId !== job.icegateUniqueId) delete extra.icegateAck;
  return {
    success: true,
    icegateStatus: job.icegateStatus,
    uniqueId: job.icegateUniqueId,
    ack: extra.icegateAck || null,
    senderId: extra.icegateSenderId || '',
    sbNo: job.sbNo || extra.sbNumber || '',
    sbDate: job.sbDate || '',
  };
}

/** How the SB is built for the signed file that is only downloaded: always as a fresh filing. */
const checkFileOptions = ({ amendment, amendmentType, amendReason, profileId }) => ({
  indicator: FRESH_SB_INDICATOR,
  amendment: !!amendment,
  amendmentType,
  amendReason,
  profileId,
  signerCn: null,
  signedAt: null,
});

/**
 * POST /sb-to-sign: the text of the Shipping Bill for EagleView Signer on the operator's PC to sign - the DSC token
 * is in that PC, not in the server. Made from the saved job and checked exactly as Confirm Submit does it; with
 * forCheck it is the file of "Download signed file". NOTHING is sent to ICEGATE: the text comes back, signed, in
 * `signed` of /submit-sb or /sign-sb-file, where it is checked against the job once more. For a file that is to be
 * sent, the login of the chosen ICEGATE ID is tried here already, so an API key ICEGATE does not accept shows before
 * the operator is asked for the token PIN.
 */
export async function shippingBillToSign(screenRequest, author) {
  const forCheck = screenRequest.forCheck === true;
  if (!screenRequest.exportData || !screenRequest.exportData.id) {
    throw new BadRequestError('Save the job first - the file is made from the saved job');
  }
  if (!forCheck) await checkJobCanBeSent(screenRequest);
  const request = await savedShippingBillRequest(screenRequest);
  const { exportData, items, invoices } = request;
  const cache01Json = forCheck
    ? await buildSB_CACHE01(exportData, items || [], invoices || [], checkFileOptions(request))
    : await buildCheckedShippingBill(request);
  if (!forCheck) await loginForFiling(await getIcegateConfig(request.profileId), sbLogNote(exportData, author));
  const headerField = cache01Json.headerField || {};
  return {
    success: true,
    jsonText: JSON.stringify(cache01Json, null, 2),
    senderId: headerField.senderID || '',
    jobNo: exportData.jobNo || '',
  };
}

/**
 * POST /sign-sb-file: the Shipping Bill signed exactly as Confirm Submit signs it, to download and verify on
 * filesign.icegate.gov.in. NOTHING is sent to ICEGATE.
 */
export async function signShippingBillFile(screenRequest, author) {
  // made from the saved job, as Confirm Submit makes it
  const request = await savedShippingBillRequest(screenRequest);
  const { exportData, items, invoices, pin, amendment } = request;
  const signOptions = checkFileOptions(request);
  const builtJson = await buildSB_CACHE01(exportData, items || [], invoices || [], signOptions);
  // signed on the operator's PC: the file that was signed there is the one that is handed out
  const fromPc = await signedOnPc(screenRequest, builtJson, { jobId: exportData.id, author, sending: false });
  const cache01Json = fromPc ? fromPc.json : builtJson;
  const differentParts =
    request === screenRequest ? [] : await sbPartsDifferentOnScreen(screenRequest, cache01Json, signOptions);
  const validation = validateIcegateJson('SB', cache01Json, {
    ...screenChecks(exportData, invoices),
    ...(await schemePartChecks(exportData, items)),
  });
  if (!amendment) await checkJobNo('SB', validation, exportData, cache01Json);
  await addValidityWarnings(validation, cache01Json, amendment ? exportData : null);
  const jsonText = fromPc ? fromPc.jsonText : JSON.stringify(cache01Json, null, 2);
  const signature = fromPc ? fromPc.signature : await signForChecking(jsonText, pin);
  const signedFile = attachDigSign(jsonText, signature);
  const headerField = cache01Json.headerField || {};
  const fileName = signedCheckFileName(
    'SB',
    exportData.jobNo || headerField.jobNumber || exportData.id || 'job',
    headerField.senderID,
  );
  await logIcegate(
    'EXPORT',
    exportData.id,
    'ICEGATE_SIGNED_FILE',
    `Signed SB file made for checking (${fileName}) - NOT sent to ICEGATE.` +
      ` ICEGATE ID ${headerField.senderID || '-'}, signed by ${signature.signerCn || '-'}` +
      `${signature.certificateB64 ? '' : ' (certificate missing in the file)'}.`,
    author,
  );
  return {
    success: true,
    fileName,
    json: signedFile,
    signerCn: signature.signerCn,
    senderId: headerField.senderID || '',
    certificate: !!signature.certificateB64,
    screenDiffered: differentParts && differentParts.length ? differentParts : undefined,
    validation,
  };
}

/** The fresh-filing CACHE01 JSON of the screen's job and its checks (profileId = the ICEGATE ID of the file). */
async function buildFreshShippingBill({ exportData, items, invoices, profileId, amendment }) {
  const cache01 = await buildSB_CACHE01(exportData, items || [], invoices || [], {
    indicator: FRESH_SB_INDICATOR,
    profileId,
  });
  const validation = validateIcegateJson('SB', cache01, {
    ...screenChecks(exportData, invoices),
    ...(await schemePartChecks(exportData, items)),
  });
  await checkJobNo('SB', validation, exportData, cache01);
  await addValidityWarnings(validation, cache01, amendment ? exportData : null);
  return { cache01, validation };
}

// the .sb carries every part of the ICES 1.5 Exports message format 3.7 except service tax refund, which ICES has
// not implemented
function warnServiceTaxRefundLeftOut(cache01, validation) {
  const refundRows = (cache01.master || {}).servTaxRefund || [];
  if (Array.isArray(refundRows) && refundRows.length) {
    validation.warnings.unshift(
      'Flat file: the service tax refund rows (' +
        refundRows.length +
        ') are not in the .sb - ICES has not implemented that part of the message.',
    );
  }
}

/** POST /flat-sb: the same shipping bill as an ICES 1.5 flat file (.sb), always a fresh SB (SB No / date blank). */
export async function makeSbFlatFile(screenRequest) {
  // made from the saved job, as Confirm Submit makes it: the file is uploaded to ICEGATE by hand
  const request = await savedShippingBillRequest(screenRequest);
  const { cache01, validation } = await buildFreshShippingBill(request);
  const differentParts =
    request === screenRequest
      ? []
      : await sbPartsDifferentOnScreen(screenRequest, cache01, {
          indicator: FRESH_SB_INDICATOR,
          profileId: request.profileId,
        });
  if (differentParts && differentParts.length) {
    validation.warnings.unshift(
      'This file is made from the SAVED job. The screen differs from it in: ' +
        differentParts.join(', ') +
        ' - save the job and make the file again if the screen is right.',
    );
  }
  const { filed } = await shippingBillState(request.exportData);
  if (filed) validation.warnings.unshift('Job: ' + filedSbNote(filed));
  warnServiceTaxRefundLeftOut(cache01, validation);
  const content = writeFlat(cache01, { sbNo: '', sbDate: '' });
  const jobNumber = String((cache01.headerField || {}).jobNumber || 'SB').replace(/\D/g, '') || 'SB';
  return {
    success: true,
    fileName: jobNumber + '.sb',
    content,
    validation,
    filedNote: filed ? filedSbNote(filed) : undefined,
  };
}

/** POST /preview-sb: the CACHE01 JSON and its checks, nothing sent; a filed job is pointed out (not for an amendment). */
export async function previewShippingBill(request) {
  const { cache01, validation } = await buildFreshShippingBill(request);
  const filed = request.amendment ? null : (await shippingBillState(request.exportData)).filed;
  if (filed) validation.warnings.unshift('Job: ' + filedSbNote(filed));
  return { success: true, cache01, validation, filedNote: filed ? filedSbNote(filed) : undefined };
}

const itemsOfInvoices = (invoices) =>
  invoices.flatMap((invoice, index) =>
    (invoice.items || []).map((item) => ({ ...item, invSr: item.invSr || index + 1 })),
  );

/**
 * POST /amend-sb: the amendment JSON of a saved job (loaded as the screen loads it). The amendment is marked by
 * messageType A; the indicator stays T / P. It is checked like a fresh SB plus the amendment fields.
 */
export async function makeSbAmendment({ jobId, amendmentType, amendReason, indicator, profileId }) {
  const exportData = await loadExportJob(jobId);
  if (!exportData) throw new NotFoundError('Job not found');
  const invoices = exportData.invoices || [];
  const items = itemsOfInvoices(invoices);
  const cache01 = await buildSB_CACHE01(exportData, items, invoices, {
    indicator: indicator === TEST_SB_INDICATOR ? TEST_SB_INDICATOR : FRESH_SB_INDICATOR,
    profileId: profileId || undefined,
    isAmendment: true,
    amendmentType,
    amendReason,
  });
  const validation = validateIcegateJson('SB', cache01, {
    ...screenChecks(exportData, invoices),
    ...(await schemePartChecks(exportData, items)),
    ...amendmentChecks({ exportData, amendReason, amendmentType }),
  });
  await addValidityWarnings(validation, cache01, exportData);
  return {
    success: true,
    cache01,
    validation,
    message: validation.ok
      ? 'Amendment JSON generated.'
      : 'Amendment JSON generated with ' + validation.errors.length + ' error(s) - fix them before sending.',
  };
}
