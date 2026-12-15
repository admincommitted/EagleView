// Job Closing as iCAFFE has it: jobs searched by scope, party, date, status and docket, ticked, and closed or opened
// again with a remark. Nothing here touches the database: the boxes of the search and of a close as they are used,
// and what stops them.

export const SCOPES = ['Company', 'Branch', 'Division'];
export const PARTY_TYPES = ['Shipper', 'Sub Agent'];
export const STATUSES = ['Close', 'Open', 'All'];
export const MAX_REMARKS = 300;
/** The jobs one Closed / Open takes. */
export const MAX_JOBS = 2000;

const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const idOf = (value) => Number.parseInt(value, 10) || 0;
const pad = (value) => String(value).padStart(2, '0');

/** 24-11-2026, 24/11/2026 and 2026-11-24 all come as a date; the answer is 2026-11-24, or '' when it is no date. */
export function isoDateOf(value) {
  const typed = text(value);
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(typed);
  let parts = match ? [match[1], match[2], match[3]] : null;
  if (!parts) {
    match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(typed);
    parts = match ? [match[3], pad(match[2]), pad(match[1])] : null;
  }
  if (!parts) return '';
  const day = parts.join('-');
  const date = new Date(day + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : '';
}

/** The boxes of the search as they are used. Scope Company asks for no branch; Branch for one; Division for both. */
export const cleanJobQuery = (query) => {
  const source = query || {};
  const scope = SCOPES.includes(source.scope) ? source.scope : '';
  return {
    scope,
    branchCode: scope === 'Company' ? '' : upper(source.branchCode),
    division: scope === 'Division' ? upper(source.division) : '',
    partyLedgerId: PARTY_TYPES.includes(source.partyType) ? idOf(source.partyLedgerId) : 0,
    from: isoDateOf(source.from),
    to: isoDateOf(source.to),
    status: STATUSES.includes(source.status) ? source.status : '',
    docket: upper(source.docket),
  };
};

/** What stops a search, in iCAFFE's words. */
export function jobQueryProblem(query) {
  if (!query.scope) return 'Please Select Scope';
  const needsDivision = query.scope === 'Division' && !query.division;
  if (query.scope !== 'Company' && (!query.branchCode || needsDivision))
    return 'Please Select relevant Branch/Division.';
  if (!query.status) return 'Please Select status';
  return query.from && query.to && query.from > query.to ? 'Date From cannot be after Date To' : null;
}

/** Whether a job of the list is of the status asked for. */
export const keepsJob = (job, query) => query.status === 'All' || job.isClosed === (query.status === 'Close');

/** The jobs ticked and the remark of a Closed / Open. */
export const cleanJobChange = (body) => {
  const source = body || {};
  const jobNos = [...new Set((Array.isArray(source.jobNos) ? source.jobNos : []).map(upper).filter(Boolean))];
  return { jobNos, remarks: text(source.remarks) };
};

/** What stops a Closed / Open: the remark first, then at least one job ticked - as on iCAFFE. */
export function jobChangeProblem(change) {
  if (!change.remarks) return 'Please Enter Remarks.';
  if (change.remarks.length > MAX_REMARKS) return 'Remarks can be at most ' + MAX_REMARKS + ' characters';
  if (!change.jobNos.length) return 'Please Select at least one record';
  return change.jobNos.length > MAX_JOBS ? 'Tick at most ' + MAX_JOBS + ' jobs at a time' : null;
}

/**
 * A job of the list. `closing` is the latest row of the job in the closing register: still active = closed (who,
 * when, remark of the close); not active = opened again (who, when, remark of the open, when that was noted).
 */
export function jobRowOf(job, closing, shipperName) {
  const isClosed = Boolean(closing && Number(closing.isActive) === 1);
  const day = (value) => String(value || '').slice(0, 10);
  return {
    jobNo: job.jobNo,
    docketDate: day(job.docketDate),
    shipperName: shipperName || '',
    isClosed,
    division: [upper(job.branchCode), upper(job.division)].filter(Boolean).join(' / '),
    remarks: !closing ? '' : isClosed ? closing.remarks || '' : closing.openRemarks || '',
    actionBy: !closing ? '' : isClosed ? closing.closedBy || '' : closing.openedBy || '',
    closedDate: !closing ? '' : isClosed ? day(closing.closedOn) : day(closing.openedOn),
    invoices: Number(job.invoices) || 0,
    expenses: Number(job.expenses) || 0,
  };
}
