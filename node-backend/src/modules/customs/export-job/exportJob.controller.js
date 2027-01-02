import {
  deleteExportJob,
  getExportJob,
  getExportJobLogs,
  listExportJobs,
  peekNextExportJobNo,
  saveExportJob,
  saveSbNo,
} from './exportJob.service.js';
import { exporterLicenceHistory, exporterLicences } from './licenceHistory.service.js';
import { jobsWithInvoiceNo } from './invoiceNoCheck.service.js';
import { exportEsanchitDocuments } from './esanchitDocuments.service.js';
import { schemeLastDay } from '../../settings/validity-alerts/schemeLastDay.js';
import { indiaDay } from '../../../utils/customs/rodtepRows.js';

export async function nextSequence(req, res) {
  const { branchId, shipmentMode, financialYearId } = req.query;
  res.json({ success: true, nextJobNo: await peekNextExportJobNo({ branchId, shipmentMode, financialYearId }) });
}

export async function saveJob(req, res) {
  res.json(await saveExportJob(req.body, req.user));
}

export async function getJob(req, res) {
  res.json({ success: true, data: await getExportJob(req.params.id) });
}

export async function listJobs(req, res) {
  res.json(await listExportJobs(req.query));
}

export async function jobLogs(req, res) {
  res.json(await getExportJobLogs(req.params.id));
}

export async function updateSbNo(req, res) {
  res.json({ success: true, data: await saveSbNo(req.params.id, req.body) });
}

// Scheme > License: the exporter's licences of the Licence master (with what other jobs used) and its licence lines on
// its other jobs
export async function licenceHistory(req, res) {
  const { iec, shipperId, jobId, limit } = req.query;
  const [data, licences] = await Promise.all([
    exporterLicenceHistory({ iec, shipperId, jobId, limit }),
    exporterLicences({ iec, shipperId, jobId }),
  ]);
  res.json({ success: true, data, licences });
}

// the exporter's other jobs of this financial year that already have this invoice no (Invoice tab, leaving Invoice No)
export async function invoiceNoCheck(req, res) {
  const { no, iec, shipperId, jobId, financialYearId, jobDate } = req.query;
  res.json({ success: true, data: await jobsWithInvoiceNo({ no, iec, shipperId, jobId, financialYearId, jobDate }) });
}

// e-Sanchit window, F7 on IRN / Doc. Ref. No.: the documents with an IRN that the Export jobs already hold
export async function esanchitDocuments(req, res) {
  res.json({ success: true, data: await exportEsanchitDocuments() });
}

// The item form and the AI Read window: today in India and the last day of RoDTEP (Settings > Validity Alerts), so
// that the screen shows the RoDTEP row of SW Info exactly when the Shipping Bill will carry it
export async function schemeDays(req, res) {
  res.json({ success: true, today: indiaDay(), rodtepTill: await schemeLastDay('RODTEP') });
}

export async function deleteJob(req, res) {
  await deleteExportJob(req.params.id, { force: req.query.force, user: req.user });
  res.json({ success: true, message: 'Job deleted successfully' });
}
