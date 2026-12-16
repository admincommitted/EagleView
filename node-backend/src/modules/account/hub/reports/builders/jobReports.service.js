import { VALID_VOUCHER, selectRows, selectRowsOrEmpty } from '../../shared/hubQuery.service.js';
import { loadGroupTree, natureGroupIds } from '../../shared/groupTree.service.js';
import { JOB_PROFIT_COLUMNS, JOB_PROFIT_TOTALS, jobProfitOf, jobProfitRow } from '../jobProfitRules.js';

// Job Profit: what every job earned and cost. A job is a job no found on vouchers. Its figures are those of its whole
// life - a job billed in one month and paid for in the next is still one job - and it is listed when it has a voucher
// in the period asked for.

const JOB_NO = 'upper(trim(v.jobNo))';
const ROW_LIMIT = 5000;
const NOTE =
  'Income, expense and profit are of the whole job, not only of the period. A job is listed when it has a voucher in the period.';

export async function jobProfit(params) {
  const filters = [VALID_VOUCHER, "coalesce(v.jobNo, '') <> ''"];
  const values = [];
  const text = String(params.jobNo || '')
    .trim()
    .toUpperCase();
  if (text) {
    filters.push(`${JOB_NO} LIKE ?`);
    values.push('%' + text + '%');
  }
  const found = await selectRows(
    `SELECT ${JOB_NO} jobNo, min(v.date) firstDate, max(v.date) lastDate, count(*) vouchers FROM Vouchers v
      WHERE ${filters.join(' AND ')} GROUP BY ${JOB_NO}
     HAVING sum(CASE WHEN v.date >= ? AND v.date <= ? THEN 1 ELSE 0 END) > 0 ORDER BY max(v.date) DESC, ${JOB_NO}`,
    [...values, params.from, params.to],
  );
  const jobs = found.slice(0, ROW_LIMIT);
  if (!jobs.length) return { columns: JOB_PROFIT_COLUMNS, rows: [], totals: JOB_PROFIT_TOTALS, note: NOTE };

  const tree = await loadGroupTree();
  const incomeGroups = natureGroupIds(tree, 'Income');
  const expenseGroups = natureGroupIds(tree, 'Expenses');
  const totals = await selectRows(
    `SELECT ${JOB_NO} jobNo, l.groupId, d.dc, sum(d.amount) total
       FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId JOIN AccountLedgers l ON l.id = d.ledgerId
      WHERE ${filters.join(' AND ')} GROUP BY ${JOB_NO}, l.groupId, d.dc`,
    values,
  );
  const linesByJob = new Map();
  for (const line of totals) {
    if (!linesByJob.has(line.jobNo)) linesByJob.set(line.jobNo, []);
    linesByJob.get(line.jobNo).push(line);
  }
  // a database where no job was ever closed has no closing register yet
  const closings = await selectRowsOrEmpty(
    'SELECT jobNo, closedOn FROM AccJobClosings WHERE coalesce(isActive, 1) = 1',
  );
  const closingByJob = new Map(closings.map((row) => [String(row.jobNo).toUpperCase().trim(), row]));

  const rows = jobs.map((job) =>
    jobProfitRow(
      job,
      jobProfitOf(linesByJob.get(job.jobNo) || [], incomeGroups, expenseGroups),
      closingByJob.get(job.jobNo),
    ),
  );
  const note = found.length > jobs.length ? `${NOTE} First ${jobs.length} of ${found.length} jobs.` : NOTE;
  return { columns: JOB_PROFIT_COLUMNS, rows, totals: JOB_PROFIT_TOTALS, note };
}
