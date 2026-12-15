// Job Closing: the boxes of the search in the order of the iCAFFE page, the columns of the Job List and what stops a
// Closed / Open before it is sent. Which jobs a search finds is decided on the server
// (hub/job-closing/jobClosingRules.js).

export const SCOPES = ['Company', 'Branch', 'Division'];
export const PARTY_TYPES = ['Shipper', 'Sub Agent'];
export const STATUSES = ['Close', 'Open', 'All'];
/** A shipper is picked from the debtors, a sub agent from the creditors. */
export const PARTY_GROUPS = { Shipper: 'Sundry Debtors', 'Sub Agent': 'Sundry Creditors' };

export const SEARCH_BOXES = [
  { key: 'scope', label: 'Scope', type: 'select', options: SCOPES, required: true }, { key: 'unit', label: 'Select Company Branch Division', type: 'unit' },
  { key: 'partyType', label: 'Party Type', type: 'select', options: PARTY_TYPES }, { key: 'partyLedgerId', label: 'Select Shipper Sub Agent', type: 'party' },
  { key: 'from', label: 'Date From', type: 'date' }, { key: 'to', label: 'Date To', type: 'date' },
  { key: 'status', label: 'Status', type: 'select', options: STATUSES, required: true }, { key: 'docket', label: 'Docket', type: 'text', max: 100 },
];
export const blankSearch = (today) => ({ scope: '', unit: '', partyType: '', partyLedgerId: '', from: today, to: today, status: '', docket: '' });
export const REMARKS_BOX = { key: 'remarks', label: 'Remarks', type: 'text', max: 300, required: true, span: 4 };

/** What stops Search before it is sent, in iCAFFE's words. */
export function searchProblem(filters) {
  if (!filters.scope) return 'Please Select Scope';
  if (filters.scope !== 'Company' && !filters.unit) return 'Please Select relevant Branch/Division.';
  return filters.status ? '' : 'Please Select status';
}
/** The boxes as the server takes them: the branch, or the branch and division, of the Scope. */
export function queryOf(filters) {
  const [branchCode = '', division = ''] = String(filters.unit || '').split('|');
  return { scope: filters.scope, branchCode, division, partyType: filters.partyType, partyLedgerId: filters.partyType ? filters.partyLedgerId : '', from: filters.from, to: filters.to, status: filters.status, docket: filters.docket };
}

/** What stops Closed / Open: the remark, a list, and a job ticked in it - asked for in iCAFFE's order. */
export function changeProblem(remarks, rows, ticked) {
  if (!String(remarks || '').trim()) return 'Please Enter Remarks.';
  if (!rows.length) return 'No data found';
  return rows.some((row) => ticked[row.jobNo]) ? '' : 'Please Select at least one record';
}

/** Job List; Select comes before these. */
export const GRID_COLUMNS = [
  { key: 'jobNo', label: 'Docket No' }, { key: 'docketDate', label: 'Docket Date', type: 'date' }, { key: 'shipperName', label: 'Shipper Name' }, { key: 'isClosed', label: 'IsClosed' },
  { key: 'division', label: 'Division' }, { key: 'remarks', label: 'Remarks' }, { key: 'actionBy', label: 'Closed By / Open By' }, { key: 'closedDate', label: 'Closed Date', type: 'date' },
];
