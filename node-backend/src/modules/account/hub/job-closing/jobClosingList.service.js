import { sequelize } from '../../../../config/database.js';
import { VALID_VOUCHER, runSql, selectRows, selectRowsOrEmpty, sqlPlaceholders } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { groupIdsNamed, loadGroupTree } from '../shared/groupTree.service.js';
import { ensureMasterTable } from '../shared/masterDefinitions.service.js';
import { badRequest } from '../shared/hubHttp.js';
import {
  cleanJobChange,
  cleanJobQuery,
  jobChangeProblem,
  jobQueryProblem,
  jobRowOf,
  keepsJob,
} from './jobClosingRules.js';

// Job Closing laid out as on iCAFFE: Search lists the jobs, Closed / Open act on the ones ticked, with a remark.
// A job is a job no found on vouchers - its date is that of its first voucher, its shipper the debtor billed most
// under it. The closing register is AccJobClosings, the one the voucher screens ask before a voucher is saved
// (isJobClosed): a job is closed while it has an active row there.

// the grid shows this many jobs; the search says how many there are
const ROW_LIMIT = 2000;
const NAME_BATCH = 300;
const JOB_NO = 'upper(trim(v.jobNo))';
// today on the server's own clock (the UTC day is still yesterday in the early morning in India)
const todayIso = () => {
  const now = new Date();
  const two = (value) => String(value).padStart(2, '0');
  return now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate());
};

// the debtor billed most under each of these jobs
async function shipperNames(jobNos) {
  const names = new Map();
  if (!jobNos.length) return names;
  const tree = await loadGroupTree();
  const debtorGroups = [...tree.descendants(groupIdsNamed(tree.groups, 'sundry debtors'))];
  if (!debtorGroups.length) return names;
  const best = new Map();
  for (let start = 0; start < jobNos.length; start += NAME_BATCH) {
    const batch = jobNos.slice(start, start + NAME_BATCH);
    const rows = await selectRows(
      `SELECT ${JOB_NO} jobNo, l.name, sum(d.amount) total
         FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId JOIN AccountLedgers l ON l.id = d.ledgerId
        WHERE ${VALID_VOUCHER} AND d.dc = 'Dr' AND ${JOB_NO} IN (${sqlPlaceholders(batch)}) AND l.groupId IN (${sqlPlaceholders(debtorGroups)})
        GROUP BY ${JOB_NO}, l.name`,
      [...batch, ...debtorGroups],
    );
    for (const row of rows) {
      if (!best.has(row.jobNo) || Number(row.total) > best.get(row.jobNo)) {
        best.set(row.jobNo, Number(row.total));
        names.set(row.jobNo, row.name);
      }
    }
  }
  return names;
}

// the latest row of every job in the closing register; a database where no job was ever closed has no table yet
async function latestClosings() {
  const rows = await selectRowsOrEmpty('SELECT * FROM AccJobClosings ORDER BY id');
  return new Map(
    rows.map((row) => [
      String(row.jobNo || '')
        .trim()
        .toUpperCase(),
      row,
    ]),
  );
}

/** Search: the jobs the boxes ask for, each with its closing state. */
export async function searchJobs(rawQuery) {
  const query = cleanJobQuery(rawQuery);
  const problem = jobQueryProblem(query);
  if (problem) throw badRequest(problem);
  const where = [VALID_VOUCHER, "coalesce(v.jobNo, '') <> ''"];
  const values = [];
  const ask = (sql, ...asked) => {
    where.push(sql);
    values.push(...asked);
  };
  if (query.branchCode) ask('upper(v.branchCode) = ?', query.branchCode);
  if (query.division) ask('upper(v.division) = ?', query.division);
  if (query.docket) ask('upper(v.jobNo) LIKE ?', '%' + query.docket + '%');
  if (query.partyLedgerId) {
    ask(
      `${JOB_NO} IN (SELECT upper(trim(v2.jobNo)) FROM VoucherDetails d2 JOIN Vouchers v2 ON v2.id = d2.voucherId WHERE d2.ledgerId = ?)`,
      query.partyLedgerId,
    );
  }
  const having = [];
  if (query.from) {
    having.push('min(v.date) >= ?');
    values.push(query.from);
  }
  if (query.to) {
    having.push('min(v.date) <= ?');
    values.push(query.to);
  }
  const jobs = await selectRows(
    `SELECT ${JOB_NO} jobNo, min(v.date) docketDate, min(v.branchCode) branchCode, min(v.division) division,
            sum(CASE WHEN t.baseType = 'Sales' THEN 1 ELSE 0 END) invoices, sum(CASE WHEN t.baseType = 'Purchase' THEN 1 ELSE 0 END) expenses
       FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId
      WHERE ${where.join(' AND ')} GROUP BY ${JOB_NO}
      ${having.length ? 'HAVING ' + having.join(' AND ') : ''} ORDER BY min(v.date), ${JOB_NO}`,
    values,
  );
  const closings = await latestClosings();
  const kept = jobs.map((job) => jobRowOf(job, closings.get(job.jobNo), '')).filter((job) => keepsJob(job, query));
  const rows = kept.slice(0, ROW_LIMIT);
  const names = await shipperNames(rows.map((row) => row.jobNo));
  return { rows: rows.map((row) => ({ ...row, shipperName: names.get(row.jobNo) || '' })), count: kept.length };
}

function checkedChange(body) {
  const change = cleanJobChange(body);
  const problem = jobChangeProblem(change);
  if (problem) throw badRequest(problem);
  return change;
}

// which of these jobs are closed now
async function closedAmong(jobNos, transaction) {
  const rows = await selectRows('SELECT jobNo FROM AccJobClosings WHERE coalesce(isActive, 1) = 1', [], transaction);
  const closed = new Set(
    rows.map((row) =>
      String(row.jobNo || '')
        .trim()
        .toUpperCase(),
    ),
  );
  return new Set(jobNos.filter((jobNo) => closed.has(jobNo)));
}

/**
 * Closed: the jobs ticked are closed with the remark; one closed already is left as it is. Answers how many were
 * closed and which of them have neither an invoice nor an expense in the books.
 */
export async function closeJobs(body, userName) {
  const change = checkedChange(body);
  await ensureMasterTable('jobclosing');
  const stamp = nowIso();
  const closedNow = await sequelize.transaction(async (transaction) => {
    const already = await closedAmong(change.jobNos, transaction);
    const toClose = change.jobNos.filter((jobNo) => !already.has(jobNo));
    for (const jobNo of toClose) {
      await runSql(
        'INSERT INTO AccJobClosings (jobNo, closedOn, closedBy, remarks, isActive, createdAt, updatedAt) VALUES (?,?,?,?,1,?,?)',
        [jobNo, todayIso(), userName || null, change.remarks, stamp, stamp],
        transaction,
      );
    }
    return toClose;
  });
  const withEntries = new Set();
  for (let start = 0; start < closedNow.length; start += NAME_BATCH) {
    const batch = closedNow.slice(start, start + NAME_BATCH);
    const rows = await selectRows(
      `SELECT DISTINCT ${JOB_NO} jobNo FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId
        WHERE ${VALID_VOUCHER} AND t.baseType IN ('Sales', 'Purchase') AND ${JOB_NO} IN (${sqlPlaceholders(batch)})`,
      batch,
    );
    for (const row of rows) withEntries.add(row.jobNo);
  }
  return {
    closed: closedNow.length,
    alreadyClosed: change.jobNos.length - closedNow.length,
    withoutEntries: closedNow.filter((jobNo) => !withEntries.has(jobNo)),
  };
}

/** Open: the closed jobs among the ones ticked are opened again; who, when and the remark stay on their closing. */
export async function openJobs(body, userName) {
  const change = checkedChange(body);
  await ensureMasterTable('jobclosing');
  const stamp = nowIso();
  return sequelize.transaction(async (transaction) => {
    const closed = await closedAmong(change.jobNos, transaction);
    for (const jobNo of closed) {
      await runSql(
        'UPDATE AccJobClosings SET isActive = 0, openedBy = ?, openedOn = ?, openRemarks = ?, updatedAt = ? WHERE upper(trim(jobNo)) = ? AND coalesce(isActive, 1) = 1',
        [userName || null, todayIso(), change.remarks, stamp, jobNo],
        transaction,
      );
    }
    return { opened: closed.size, notClosed: change.jobNos.length - closed.size };
  });
}
