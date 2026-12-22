import { Op } from 'sequelize';
import { ExportInvoice, ExportJob } from '../../../models/index.js';

// iCAFFE's "This Invoice No. already exist for current Financial Year!": when an invoice no is typed, the exporter's
// other jobs of the same financial year (April to March) that already carry it. iCAFFE only warns, it does not stop the
// save, and neither does the screen. Read only.

const text = (value) => String(value ?? '').trim();

// April 1 to March 31 of the financial year a date falls in (today's when no date is given)
function financialYearOf(dateLike) {
  const parsed = dateLike ? new Date(dateLike) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const startYear = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return { from: new Date(Date.UTC(startYear, 3, 1)), to: new Date(Date.UTC(startYear + 1, 3, 1)) };
}

export async function jobsWithInvoiceNo({ no, iec, shipperId, jobId, financialYearId, jobDate } = {}) {
  const invoiceNo = text(no).toUpperCase();
  if (!invoiceNo) return [];
  const owners = [];
  if (text(iec)) owners.push({ shipperIec: text(iec) });
  const partyId = parseInt(shipperId, 10);
  if (partyId > 0) owners.push({ shipperId: partyId });
  if (!owners.length) return [];

  const jobWhere = { [Op.or]: owners };
  const yearId = parseInt(financialYearId, 10);
  if (yearId > 0) jobWhere.financialYearId = yearId;
  else {
    const year = financialYearOf(jobDate);
    jobWhere.jobDate = { [Op.gte]: year.from, [Op.lt]: year.to };
  }
  const ownJobId = parseInt(jobId, 10);
  if (ownJobId > 0) jobWhere.id = { [Op.ne]: ownJobId };

  const { fn, col, where } = ExportInvoice.sequelize;
  const jobs = await ExportJob.findAll({
    attributes: ['id', 'jobNo', 'jobDate'],
    where: jobWhere,
    include: [{
      model: ExportInvoice,
      as: 'invoices',
      attributes: ['no'],
      required: true,
      where: where(fn('UPPER', fn('LTRIM', fn('RTRIM', col('invoices.no')))), invoiceNo),
    }],
    order: [['id', 'DESC']],
    limit: 20,
  });
  return jobs.map((job) => ({ jobNo: text(job.jobNo), jobDate: job.jobDate || null }));
}
