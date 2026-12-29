import { Op } from 'sequelize';
import { ExportItem, ExportJob } from '../../../models/index.js';
import { parseExtra } from './exportJobRecord.js';

// The e-Sanchit documents EagleView's Export jobs already hold - every document with an IRN, of an item, of its
// invoice or of the whole Shipping Bill, newest job first. This is the list behind F7 on IRN and on Doc. Ref. No. of
// the e-Sanchit window: iCAFFE lists the documents it has uploaded, and EagleView's own record of an upload is the
// document kept on a job. A document used on several items or jobs is listed once. Read only.

const MAX_DOCUMENTS = 3000;
const MAX_ROWS_READ = 6000;
const IN_CHUNK = 900;
const text = (value) => String(value ?? '').trim();

/** A list kept as JSON text (or already a list): the rows of it that are rows. */
function listOf(value) {
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(list) ? list.filter((row) => row && typeof row === 'object') : [];
}

/** One document as the window's form takes it; a row read from an ICEGATE file keeps its values under _icegate. */
export function documentLine(doc, jobNo, docFor) {
  const file = (doc && doc._icegate) || {};
  return {
    jobNo: text(jobNo),
    docFor: text(docFor || doc.docFor) || 'Item',
    irn: text(doc.irn || file.imageReferenceNumber),
    drn: text(doc.drn),
    refNo: text(doc.refNo || file.documentReferenceNo),
    docCode: text(doc.docCode || file.documentTypeCode),
    docName: text(doc.docName),
    fileName: text(doc.fileName),
    fileType: text(doc.fileType || file.fileType || 'PDF').toUpperCase(),
    issuerCode: text(doc.issuerCode || file.documentIssuingPartyCode),
    issuerName: text(doc.issuerName || doc.issuingParty || file.documentIssuingPartyName),
    issuerAddress1: text(doc.issuerAddress1 || doc.issuerAddress || file.documentIssuingPartyNameAddress1),
    issuerAddress2: text(doc.issuerAddress2 || file.documentIssuingPartyNameAddress2),
    issuerCity: text(doc.issuerCity || file.documentIssuingPartyNameCity),
    issuerPin: text(doc.issuerPin || file.documentIssuingPartyNamePin),
    beneficiaryCode: text(doc.beneficiaryCode || file.documentBeneficiaryPartyCode),
    beneficiaryName: text(doc.beneficiaryName || doc.beneficiaryParty || file.documentBeneficiaryPartyName),
    beneficiaryAddress1: text(doc.beneficiaryAddress1 || file.documentBeneficiaryPartyNameAddress1),
    beneficiaryAddress2: text(doc.beneficiaryAddress2 || file.documentBeneficiaryPartyNameAddress2),
    beneficiaryCity: text(doc.beneficiaryCity || file.documentBeneficiaryPartyNameCity),
    beneficiaryPin: text(doc.beneficiaryPin || file.documentBeneficiaryPartyNamePin),
    placeOfIssue: text(doc.placeOfIssue || file.placeOfIssue),
    issueDate: text(doc.issueDate || doc.date || file.documentIssueDate),
    expiryDate: text(doc.expiryDate || file.documentExpiryDate),
    icegateId: text(doc.icegateId || file.icegateId),
  };
}

/**
 * The documents of the jobs given, once each (by IRN and document code), in the order of the jobs.
 * jobs: [{ id, jobNo, additionalData }] - the documents of the whole Shipping Bill are among the job's form fields;
 * itemRows: [{ exportJobId, eSanchitList }] - the documents of an item or of its invoice.
 */
export function documentsOfJobs(jobs, itemRows, limit = MAX_DOCUMENTS) {
  const jobNoOf = new Map((jobs || []).map((job) => [String(job.id), text(job.jobNo)]));
  const orderOf = new Map((jobs || []).map((job, index) => [String(job.id), index]));
  const found = [];
  for (const job of jobs || []) {
    for (const doc of listOf(parseExtra(job.additionalData).eSanchitList))
      found.push({ jobId: String(job.id), line: documentLine(doc, job.jobNo, 'SB') });
  }
  for (const row of itemRows || []) {
    const jobId = String(row.exportJobId);
    for (const doc of listOf(row.eSanchitList)) found.push({ jobId, line: documentLine(doc, jobNoOf.get(jobId)) });
  }
  const seen = new Set();
  return found
    .filter(({ line }) => line.irn)
    .sort((one, other) => (orderOf.get(one.jobId) ?? Infinity) - (orderOf.get(other.jobId) ?? Infinity))
    .filter(({ line }) => {
      const key = line.irn + '|' + line.docCode.toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, limit)
    .map(({ line }) => line);
}

export async function exportEsanchitDocuments() {
  const itemRows = await ExportItem.findAll({
    attributes: ['exportJobId', 'eSanchitList'],
    where: { eSanchitList: { [Op.like]: '%irn%' } },
    order: [['id', 'DESC']],
    limit: MAX_ROWS_READ,
    raw: true,
  });
  const sbJobs = await ExportJob.findAll({
    attributes: ['id', 'jobNo', 'additionalData'],
    where: { additionalData: { [Op.like]: '%eSanchitList%' } },
    order: [['id', 'DESC']],
    limit: MAX_ROWS_READ,
    raw: true,
  });
  // the job numbers of the items' jobs that have no document of their own
  const known = new Set(sbJobs.map((job) => job.id));
  const missing = [...new Set(itemRows.map((row) => row.exportJobId))].filter((id) => id && !known.has(id));
  const otherJobs = [];
  for (let start = 0; start < missing.length; start += IN_CHUNK) {
    otherJobs.push(
      ...(await ExportJob.findAll({
        attributes: ['id', 'jobNo'],
        where: { id: missing.slice(start, start + IN_CHUNK) },
        raw: true,
      })),
    );
  }
  const jobs = [...sbJobs, ...otherJobs].sort((one, other) => other.id - one.id);
  return documentsOfJobs(jobs, itemRows);
}
