import { ImportJob } from '../../../models/index.js';

// iCAFFE's "This HAWB No. already exist for current Financial Year!": when a HAWB no is typed on the Job Header, the
// importer's other jobs of the same financial year (April to March) that already carry it. iCAFFE only warns and so
// does the screen - the save is not stopped. Read only.

const text = (value) => String(value ?? '').trim();
const FIRST_MONTH_OF_YEAR = 3; // April, counting from 0
const MOST_ROWS = 200;

// jobDate is kept as text: 2026-12-22, 2026-12-22T..., or 22/12/2026
function dateOf(value) {
  const raw = text(value);
  const dayFirst = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  const parsed = dayFirst ? new Date(Date.UTC(+dayFirst[3], +dayFirst[2] - 1, +dayFirst[1])) : new Date(raw.slice(0, 10));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const startOfFinancialYear = (date) => (date.getUTCMonth() >= FIRST_MONTH_OF_YEAR ? date.getUTCFullYear() : date.getUTCFullYear() - 1);

function iecOf(job) {
  if (text(job.iecCode)) return text(job.iecCode).toUpperCase();
  try {
    const extra = JSON.parse(job.extendedData || '{}');
    return text(extra.autoField_5 || extra.iecCode).toUpperCase();
  } catch {
    return '';
  }
}

export async function jobsWithHawbNo({ no, iec, jobId, jobDate } = {}) {
  const hawbNo = text(no).toUpperCase();
  const importerIec = text(iec).toUpperCase();
  if (!hawbNo || !importerIec) return [];
  const yearStart = startOfFinancialYear(dateOf(jobDate) || new Date());
  const ownJobId = parseInt(jobId, 10);

  const { fn, col, where } = ImportJob.sequelize;
  const rows = await ImportJob.findAll({
    attributes: ['id', 'jobNo', 'jobDate', 'iecCode', 'extendedData'],
    where: where(fn('UPPER', fn('LTRIM', fn('RTRIM', col('hawbNo')))), hawbNo),
    order: [['id', 'DESC']],
    limit: MOST_ROWS,
  });
  return rows
    .filter((job) => job.id !== ownJobId && iecOf(job) === importerIec)
    .filter((job) => {
      const date = dateOf(job.jobDate);
      return date && startOfFinancialYear(date) === yearStart;
    })
    .slice(0, 20)
    .map((job) => ({ jobNo: text(job.jobNo), jobDate: job.jobDate || null }));
}
