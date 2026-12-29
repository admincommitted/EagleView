import { QueryTypes, TableHints } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { ApiError, BadRequestError, ConflictError } from '../../../core/http/index.js';
import { ImportContainer, ImportInvoice, ImportItem, ImportJob, JobTimeline } from '../../../models/index.js';
import { packExtra } from '../../../utils/db/extraFields.js';
import { ensureFieldColumns } from '../../../utils/db/dynamicColumns.js';
import * as formFieldColumns from '../../../utils/db/formFieldColumns.js';
import { validateImportSave } from '../../../utils/customs/importJobValidate.js';
import { alignModeWithLocation } from '../../../utils/customs/portMode.js';
import * as jobDuplicates from '../../../utils/customs/jobDuplicates.js';
import * as esanchitArchive from '../../../utils/customs/esanchitArchive.js';
import * as jobSequence from '../../../utils/common/jobSequence.js';
import { readBackSavedJob, rollbackQuietly } from '../../../utils/customs/afterJobSave.js';
import { isJobNoClash, jobNoClashMessage, stampJobYear } from '../../../utils/customs/jobYearRule.js';
import { lightBalances } from '../warehouse-be/warehouseBe.service.js';
import {
  ESANCHIT_JOB_LIST,
  applyItemColumnAliases,
  childOrder,
  esanchitLists,
  exBondOverageMessage,
  exBondOverages,
  isFiledStatus,
  jobWithChildren,
  parseExtendedData,
  savedSinceLoaded,
  staleSaveMessage,
  unpackImportJob,
  whoSaved,
} from './importJobRecord.js';

const SHOWN_PROBLEMS = 3;
const ITEM_INSERT_BATCH = 50;
const LOCKED_AMENDMENT_STATUSES = ['Submitted', 'Accepted', 'Void'];
// the filed copy and its stamps are written by the filing route only
const FILING_STAMP_KEYS = ['filedJson', 'filedAt', 'filedFileName', 'filedSigner', 'icegateJobNo'];
// What ICEGATE said about the job, written by the server when the BE is sent and when the answer comes. Once the job
// has them a save cannot change them: "Filed" turned into something else by a browser would let the same BE be sent
// again as a new one. (A job that has none yet may still get them from the screen - the screen shows "Filed" right
// after a send, and that save is the second chance when the server could not stamp the job itself.)
const SERVER_SET_ICEGATE_KEYS = ['icegateStatus', 'icegateUniqueId', 'icegateAck', 'icegateAckAt', 'isAmended'];

const isTrue = (value) => value === true || value === 'true';

export function problemsSummary(errors, { withMoreCount }) {
  const more = withMoreCount && errors.length > SHOWN_PROBLEMS ? ` | +${errors.length - SHOWN_PROBLEMS} more` : '';
  return `Not saved - ${errors.length} problem(s): ${errors.slice(0, SHOWN_PROBLEMS).join(' | ')}${more}`;
}

// Impossible values (dates that are not dates, negative quantities, items under a missing invoice, CIF with freight
// ...) are refused before anything is written; harmless ones are normalised in place. A draft may still be incomplete.
function refuseImpossibleValues(payload) {
  const check = validateImportSave(payload || {});
  if (!check.errors.length) return;
  const error = problemsSummary(check.errors, { withMoreCount: true });
  throw new BadRequestError(error, {
    body: { success: false, error, problems: check.errors, warnings: check.warnings },
  });
}

// A NEW job that repeats the invoice (same IEC) / HAWB of another job - most often a duplicated job, or the same file
// read twice - is saved only after the operator says so (_dupOk).
async function refuseUnconfirmedDuplicate(payload) {
  const body = payload || {};
  const duplicateConfirmed = isTrue(body._dupOk);
  delete body._dupOk;
  if (body.id || duplicateConfirmed) return;
  let matches;
  try {
    matches = await jobDuplicates.check('IMPORT', body);
  } catch (error) {
    console.warn('[import-jobs] duplicate check:', error.message);
    return;
  }
  if (matches.length) {
    const error = jobDuplicates.message(matches);
    throw new ConflictError(error, { body: { success: false, duplicate: true, matches, error } });
  }
}

const onlyKnownFields = (modelName, fields) => {
  const known = new Set(formFieldColumns[modelName] || []);
  return Object.fromEntries(Object.entries(fields || {}).filter(([key]) => known.has(key)));
};

// Known form fields get their own column, created before the transaction (SQLite cannot alter a table inside one).
// Only the fields of formFieldColumns: any other key stays in extendedData, so a stray key never adds a column.
// Items / containers have no column list: their extra fields live in extendedData.
async function ensureKnownFieldColumns(payload) {
  try {
    const body = payload || {};
    const invoices = Array.isArray(body.invoices) ? body.invoices : [];
    await ensureFieldColumns(ImportJob, onlyKnownFields('ImportJob', body));
    await ensureFieldColumns(
      ImportInvoice,
      invoices.map((invoice) => onlyKnownFields('ImportInvoice', invoice)),
    );
  } catch (error) {
    console.warn('[import-jobs] column check:', error.message);
  }
}

// An Ex-Bond needs its warehouse BE: a linked WH job of ours, or the WH BE No + Date typed in (WH BE filed elsewhere,
// or read from another software's BE file).
function checkExBondHasWarehouseBe(payload, allowNoInBond) {
  const typedWarehouseBe = String(payload.warehouseBENo || '').trim() && String(payload.warehouseBEDate || '').trim();
  if (payload.boeType === 'EX_BOND' && !payload.inBondJobId && !allowNoInBond && !typedWarehouseBe) {
    throw new Error('Ex-Bond job: link the Warehouse BE (Select WH BE) or enter the WH BE No and Date.');
  }
}

const payloadItemEntries = (payload) =>
  (Array.isArray(payload.invoices) ? payload.invoices : []).flatMap((invoice, invoiceIndex) =>
    (Array.isArray(invoice.items) ? invoice.items : []).map((item) => ({
      key: `${item.invSrNo || invoiceIndex + 1}/${item.itemSrNo || item.itemNo}`,
      item,
    })),
  );

// Checked on every save path (screen, Excel import, copy from job): an ex-bond item may not clear more than the WH BE
// still holds after the ex-bonds already filed against it.
async function checkExBondWithinWarehouseBalance(payload) {
  if (payload.boeType !== 'EX_BOND' || !payload.inBondJobId) return;
  const balances = await lightBalances(payload.inBondJobId, payload.id);
  if (!balances) return;
  const overages = exBondOverages(balances, payloadItemEntries(payload));
  if (overages.length) throw new BadRequestError(exBondOverageMessage(overages, balances));
}

// The counter a job without a number will take one from (null for a job that has its number). Looked up before the
// save's transaction opens - see jobSequence.seriesOf.
function newJobSeries(payload) {
  if (payload.jobNo && payload.jobNo !== 'DRAFT') return null;
  return jobSequence.seriesOf({
    branchCode: payload.branchCode,
    branchId: payload.branchId,
    shipmentMode: payload.shipmentMode,
    side: 'IMPORT',
    financialYearId: payload.financialYearId,
    jobDate: payload.jobDate,
  });
}

async function giveJobNumber(payload, series, transaction) {
  if (series) payload.jobNo = await jobSequence.take(series, transaction);
}

// e-Sanchit PDFs attached before the job had a number go to the job's folder, and a screen opened before a PDF was
// signed in EagleView Signer saves the signed copy (plus the documents added from the Signer)
function relinkEsanchitDocs(payload) {
  try {
    esanchitArchive.relinkJob(payload, payload.jobNo, esanchitLists());
  } catch (error) {
    console.warn('[import-jobs] e-Sanchit PDFs:', error.message);
  }
  try {
    esanchitArchive.mergeAdded(payload, ESANCHIT_JOB_LIST, 'save');
  } catch {
    /* archive not readable */
  }
  try {
    esanchitArchive.applySigned(payload, esanchitLists());
  } catch {
    /* archive not readable */
  }
}

function stringifyRowLists(payload) {
  for (const key of ['_bondRows', '_hssRows']) {
    if (payload[key]) payload[key] = typeof payload[key] === 'string' ? payload[key] : JSON.stringify(payload[key]);
  }
}

const amendmentLockReason = (amendment) => {
  if (amendment.status === 'Void') return `amendment ${amendment.amendNo} is void`;
  if (amendment.status === 'Accepted') {
    return `amendment ${amendment.amendNo} was accepted by ICEGATE - make a new amendment for more changes`;
  }
  const sentOn = amendment.submittedAt ? ` on ${new Date(amendment.submittedAt).toLocaleDateString('en-GB')}` : '';
  return (
    `amendment ${amendment.amendNo} was sent to ICEGATE${sentOn} - if ICEGATE rejects it, mark it Rejected in the` +
    ' amendment window to change it again'
  );
};

// An amended job (BE amendment copy) is locked once its amendment was sent to ICEGATE / accepted / voided: a later
// amendment of the same BE is copied from it, so changes made after sending would never be reported.
async function checkAmendedJobIsOpen(existingJob, transaction) {
  const extendedData = parseExtendedData(existingJob.extendedData);
  const amendmentId = extendedData && extendedData._amendmentId;
  if (!amendmentId) return;
  const [amendment] = await sequelize
    .query('SELECT amendNo, status, submittedAt FROM BeAmendments WHERE id = ?', {
      replacements: [amendmentId],
      type: QueryTypes.SELECT,
      transaction,
    })
    .catch(() => []);
  if (amendment && LOCKED_AMENDMENT_STATUSES.includes(amendment.status)) {
    throw new ConflictError(`Amended job ${existingJob.jobNo} is locked: ${amendmentLockReason(amendment)}.`);
  }
}

// A BE that went to ICEGATE is locked. The screen sends _amendMode after "Unlock for amendment" (recorded on the job
// and in the timeline); the filed copy stays.
function checkFiledJobIsUnlocked(existingJob, payload) {
  if (!isFiledStatus(existingJob.icegateStatus) || existingJob.amendUnlockedAt || payload._amendMode) return;
  throw new ConflictError(
    `This BE was ${existingJob.icegateStatus} on ICEGATE (${existingJob.icegateUniqueId || ''}) and is locked.` +
      ' Use "Unlock for amendment" on the Job Header to change it.',
  );
}

async function recordAmendmentUnlock(existingJob, payload, user, transaction) {
  if (!payload._amendMode || existingJob.amendUnlockedAt) return;
  payload.amendUnlockedAt = new Date();
  payload.amendUnlockedBy = (user && user.username) || '';
  const reason = payload._amendReason ? `: ${payload._amendReason}` : '';
  try {
    await JobTimeline.create(
      {
        module: 'IMPORT',
        jobId: String(existingJob.id),
        eventType: 'UNLOCK',
        message: `Unlocked for amendment after ${existingJob.icegateStatus} (${existingJob.icegateUniqueId || ''})${reason}`,
        author: payload.amendUnlockedBy,
      },
      { transaction },
    );
  } catch {
    // the timeline is optional
  }
}

function checkNotSavedByOthers(existingJob, payload, user) {
  if (!existingJob || !payload._loadedAt) return;
  const who = { lastSavedBy: existingJob.updatedBy, savingNow: whoSaved(user) };
  if (savedSinceLoaded(payload._loadedAt, existingJob.updatedAt, who)) {
    throw Object.assign(new ConflictError(staleSaveMessage(existingJob)), { stale: true });
  }
}

function keepServerStamps(existingJob, payload) {
  // the unlock for amendment is recorded by the server only (recordAmendmentUnlock)
  delete payload.amendUnlockedAt;
  delete payload.amendUnlockedBy;
  if (!existingJob || !(existingJob.icegateStatus || existingJob.icegateUniqueId)) return;
  for (const key of SERVER_SET_ICEGATE_KEYS) delete payload[key];
}

async function checkJobMayBeChanged(existingJob, payload, user, transaction) {
  keepServerStamps(existingJob, payload);
  if (existingJob) {
    await checkAmendedJobIsOpen(existingJob, transaction);
    checkFiledJobIsUnlocked(existingJob, payload);
    await recordAmendmentUnlock(existingJob, payload, user, transaction);
  }
  delete payload._amendMode;
  delete payload._amendReason;
  for (const key of FILING_STAMP_KEYS) delete payload[key];
  checkNotSavedByOthers(existingJob, payload, user);
  delete payload._loadedAt;
}

async function writeJobRow(existingJob, payload, user, transaction) {
  const savedBy = whoSaved(user);
  payload.updatedBy = savedBy;
  if (!existingJob) payload.createdBy = savedBy;
  else delete payload.createdBy;
  // every form field is kept: non-column fields go into extendedData (JSON)
  const jobRow = packExtra(ImportJob, payload, 'extendedData', existingJob && existingJob.extendedData);
  if (existingJob) {
    // Every save stamps the job row, also one that changes nothing on the row itself (only an invoice, an item or a
    // container). The row's updatedAt is what tells the next save "this job was saved after you opened it"; left
    // alone when the same person saved again, it let an older screen save over the newer invoices unnoticed.
    existingJob.changed('updatedBy', true);
    await existingJob.update(jobRow, { transaction });
    return existingJob;
  }
  delete jobRow.id;
  return ImportJob.create(jobRow, { transaction });
}

async function deleteInvoicesAndItems(jobId, transaction) {
  const existingInvoices = await ImportInvoice.findAll({ where: { importJobId: jobId }, transaction });
  const existingInvoiceIds = existingInvoices.map((invoice) => invoice.id);
  if (existingInvoiceIds.length > 0) {
    await ImportItem.destroy({ where: { importInvoiceId: existingInvoiceIds }, transaction });
  }
  await ImportInvoice.destroy({ where: { importJobId: jobId }, transaction });
}

// child rows are re-created on every save: the DB gives each a new id (old / duplicated ids clashed)
async function writeInvoices(job, invoices, transaction) {
  await deleteInvoicesAndItems(job.id, transaction);
  for (const invoice of invoices) {
    invoice.importJobId = job.id;
    delete invoice.id;
    const invoiceRow = await ImportInvoice.create(packExtra(ImportInvoice, invoice, 'extendedData'), { transaction });
    if (!invoice.items || !Array.isArray(invoice.items)) continue;
    const itemRows = invoice.items.map((item) => {
      item.importInvoiceId = invoiceRow.id;
      delete item.id;
      applyItemColumnAliases(item);
      return packExtra(ImportItem, item, 'extendedData');
    });
    // one INSERT per batch of items: one statement per item made a 200-item job slow to save
    for (let start = 0; start < itemRows.length; start += ITEM_INSERT_BATCH) {
      await ImportItem.bulkCreate(itemRows.slice(start, start + ITEM_INSERT_BATCH), { transaction });
    }
  }
}

async function writeContainers(job, containers, transaction) {
  await ImportContainer.destroy({ where: { importJobId: job.id }, transaction });
  for (const container of containers) {
    container.importJobId = job.id;
    delete container.id;
    await ImportContainer.create(packExtra(ImportContainer, container, 'extendedData'), { transaction });
  }
}

// What a save needs to know before it writes and that takes no part in its transaction: the ex-bond checks and the
// counter of a new job. These read on connections of their own, so they are done before the transaction opens - done
// inside it, each held one connection while waiting for a second (see jobSequence.seriesOf).
async function beforeTransaction(payload, allowNoInBond) {
  checkExBondHasWarehouseBe(payload, allowNoInBond);
  await checkExBondWithinWarehouseBalance(payload);
  return newJobSeries(payload);
}

async function writeJob(payload, { user, series }, transaction) {
  await giveJobNumber(payload, series, transaction);
  relinkEsanchitDocs(payload);
  stringifyRowLists(payload);

  // The saved job is read with an update lock (MS SQL: WITH (UPDLOCK)), held until this save commits. A second save
  // of the same job that arrives in the same moment waits here and then sees what the first one saved, so the
  // "saved by someone else" check can refuse it; without the lock both read the old row and the later one won.
  const existingJob = payload.id
    ? await ImportJob.findByPk(payload.id, { transaction, tableHint: TableHints.UPDLOCK })
    : null;
  await checkJobMayBeChanged(existingJob, payload, user, transaction);
  const job = await writeJobRow(existingJob, payload, user, transaction);
  // the database lets a job number be on one job only within a financial year; a clash here undoes this save
  await stampJobYear(ImportJob, job, transaction);

  if (payload.invoices && Array.isArray(payload.invoices)) await writeInvoices(job, payload.invoices, transaction);
  if (payload.containers && Array.isArray(payload.containers))
    await writeContainers(job, payload.containers, transaction);
  return job;
}

// the answer of a failed save: `locked` for a lock (409), `stale` when someone else saved the job meanwhile
function saveFailure(error) {
  const status = error.isOperational ? error.statusCode : error.status || 500;
  return new ApiError(status, error.message, {
    body: {
      success: false,
      error: error.message,
      locked: (status === 409 && !error.stale) || undefined,
      stale: error.stale || undefined,
    },
  });
}

// what the screen keeps from the answer of a save (useJobSave.js: rememberSaved)
const savedJobStamps = (job) => ({
  id: job.id,
  jobNo: job.jobNo,
  updatedAt: job.updatedAt,
  updatedBy: job.updatedBy,
  createdBy: job.createdBy,
  amendUnlockedAt: job.amendUnlockedAt,
  amendUnlockedBy: job.amendUnlockedBy,
});

const loadSavedImportJob = async (jobId) =>
  unpackImportJob(
    await ImportJob.findByPk(jobId, {
      include: jobWithChildren(),
      order: childOrder(),
    }),
  );

/**
 * Saves a Bill of Entry job (header, invoices with items, containers) in one transaction and answers the job as the
 * screen reads it. `allowNoInBond` lets a job read from a file be an Ex-Bond without a linked warehouse job.
 */
export async function saveImportJob(payload, { user, allowNoInBond = false, importMessage } = {}) {
  // the mode follows the location (INDEL4 -> AIR, INNSA1 / ICD -> SEA): a BE file read with mode L at an ICD is a
  // Sea job, as in iCAFFE; the BE file still goes with L there
  await alignModeWithLocation(payload, 'IMPORT');
  refuseImpossibleValues(payload);
  await refuseUnconfirmedDuplicate(payload);
  await ensureKnownFieldColumns(payload);

  let series;
  try {
    series = await beforeTransaction(payload, allowNoInBond);
  } catch (error) {
    throw saveFailure(error);
  }
  const transaction = await sequelize.transaction();
  let job;
  try {
    job = await writeJob(payload, { user, series }, transaction);
    await transaction.commit();
  } catch (error) {
    await rollbackQuietly(transaction);
    // a plain 400: on this screen a 409 reads as "the job is locked"
    throw saveFailure(isJobNoClash(error) ? new BadRequestError(jobNoClashMessage(payload.jobNo)) : error);
  }
  // the job is saved from here on: whatever happens next, the answer must not say otherwise
  const data = await readBackSavedJob(() => loadSavedImportJob(job.id), {
    label: 'import-jobs',
    jobNo: job.jobNo,
    data: savedJobStamps(job),
  });
  return { success: true, data, message: importMessage || undefined };
}
