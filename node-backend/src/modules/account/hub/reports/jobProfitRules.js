// Job Profit: the figures of one job from the totals of its voucher lines by account group and side.

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export const JOB_PROFIT_COLUMNS = [
  ['jobNo', 'Docket No'],
  ['firstDate', 'First Voucher', 'date'],
  ['lastDate', 'Last Voucher', 'date'],
  ['vouchers', 'Vouchers'],
  ['income', 'Income', 'money'],
  ['expense', 'Expense', 'money'],
  ['profit', 'Profit', 'money'],
  ['margin', 'Margin %'],
  ['status', 'Status'],
  ['closedOn', 'Closed Date', 'date'],
];
export const JOB_PROFIT_TOTALS = ['income', 'expense', 'profit'];

/**
 * Income is what the income accounts were credited less debited, expense what the expense accounts were debited less
 * credited; the margin is the profit as a percentage of the income (none when the job earned nothing).
 */
export function jobProfitOf(lines, incomeGroups, expenseGroups) {
  let income = 0;
  let expense = 0;
  for (const line of lines) {
    const signed = (line.dc === 'Dr' ? 1 : -1) * (Number(line.total) || 0);
    if (incomeGroups.has(line.groupId)) income -= signed;
    if (expenseGroups.has(line.groupId)) expense += signed;
  }
  income = round2(income);
  expense = round2(expense);
  const profit = round2(income - expense);
  return { income, expense, profit, margin: income ? Math.round((profit / income) * 1000) / 10 : '' };
}

/** One line of the report: the job, its dates, its figures and whether it is closed. */
export const jobProfitRow = (job, figures, closing) => ({
  jobNo: job.jobNo,
  firstDate: String(job.firstDate || '').slice(0, 10),
  lastDate: String(job.lastDate || '').slice(0, 10),
  vouchers: Number(job.vouchers) || 0,
  ...figures,
  status: closing ? 'Closed' : 'Open',
  closedOn: closing ? String(closing.closedOn || '').slice(0, 10) : '',
});
