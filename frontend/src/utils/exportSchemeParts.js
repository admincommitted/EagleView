// Three parts of the Shipping Bill that iCAFFE keeps on its Scheme tab and under Other Details: EOU Detail, Bill of
// Entry Particulars - JOBWORK and Rotation, and the RoDTEP / Ex-Bond scheme code rule of every item. Here are the rows as the screen keeps them (exportData.eouRows and
// exportData.jobWorkRows, one row for every item of the job) and the checks iCAFFE makes before a job is saved, in
// its order and its words. A row nobody typed in is not checked and does not go into the Shipping Bill.
//
// The server makes the same checks before a Shipping Bill is made, from its own copy of these rules - keep the two
// the same: node-backend/src/utils/customs/sbSchemeParts.js (node-backend/tests/sbSchemeParts.test.mjs compares them).

const typed = (value) => String(value ?? '').trim();

/** A list of a saved job can come back as JSON text. */
export const rowsOf = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim().startsWith('[')) return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

// the boxes in iCAFFE's column order; `max` is the length its page gives the box
export const EOU_BOXES = [
  { key: 'iecCode', label: 'IEC Code', max: 10, width: 'tw:w-[104px]' },
  { key: 'branchSrNo', label: 'Branch Sr No', max: 3, digits: true, width: 'tw:w-[70px]' },
  { key: 'examDate', label: 'Examin. Date', type: 'date', width: 'tw:w-[112px]' },
  { key: 'examinerName', label: 'Examiner Name', max: 30, width: 'tw:w-[150px]' },
  { key: 'examinerDesig', label: 'Examiner Designation', max: 30, width: 'tw:w-[150px]' },
  { key: 'supervisorName', label: 'Supervisor Name', max: 30, width: 'tw:w-[150px]' },
  { key: 'supervisorDesig', label: 'Supervisor Designation', max: 30, width: 'tw:w-[150px]' },
  { key: 'commissionerate', label: 'Commissionerate', max: 20, width: 'tw:w-[120px]' },
  { key: 'division', label: 'Division', max: 20, width: 'tw:w-[110px]' },
  { key: 'range', label: 'Range', max: 20, width: 'tw:w-[110px]' },
  { key: 'sealNo', label: 'Seal No', max: 100, width: 'tw:w-[130px]' },
  { key: 'itemValueVerified', label: 'Item Value Verified', type: 'yn', width: 'tw:w-[70px]' },
  { key: 'sample', label: 'Sample', type: 'yn', width: 'tw:w-[70px]' },
];
export const JOB_WORK_BOXES = [
  { key: 'notificationNo', label: 'Notification No', max: 10, width: 'tw:w-[104px]' },
  { key: 'beNo', label: 'BE Number', max: 7, digits: true, width: 'tw:w-[84px]' },
  { key: 'beDate', label: 'BE Date', type: 'date', width: 'tw:w-[112px]' },
  { key: 'beInvSr', label: 'BE Invoice Sr No.', max: 2, digits: true, width: 'tw:w-[70px]' },
  { key: 'actualInvoice', label: 'Actual Invoice', max: 16, width: 'tw:w-[140px]' },
  { key: 'itemSrInInv', label: 'Itm Sr No in Inv', max: 4, digits: true, width: 'tw:w-[70px]' },
  { key: 'port', label: 'Port', max: 6, optional: true, width: 'tw:w-[84px]' },
  { key: 'unit', label: 'Unit', max: 3, width: 'tw:w-[60px]' },
  { key: 'qty', label: 'Quantity', type: 'number', optional: true, width: 'tw:w-[96px]' },
  { key: 'freight', label: 'Freight', type: 'number', optional: true, width: 'tw:w-[96px]' },
  { key: 'insurance', label: 'Insurance', type: 'number', optional: true, width: 'tw:w-[96px]' },
];

// STR Detail (service tax refund) of an item with STR = Y, kept on the item itself (item.strRows): iCAFFE's boxes
// SRNO (the row's number), Item Code as per STR Dir, Description, Rate. Only the item code goes into the Shipping Bill.
export const STR_BOXES = [
  { key: 'itemCode', label: 'Item Code as per STR Dir', max: 8, width: 'tw:w-[190px]' },
  { key: 'description', label: 'Description', max: 100, optional: true },
  { key: 'rate', label: 'Rate', type: 'number', optional: true, width: 'tw:w-[120px]' },
];
export const STR_CODE_MISSING = 'Enter Item Code as per STR Directory.';
export const claimsStr = (item) => /^y/i.test(typed(item && item.str));
export const isStrRowTyped = (row) => STR_BOXES.some((box) => typed(row && row[box.key]));
/** '' or what stops the STR Detail of an item with STR = Y: it needs a row, and every row its item code. */
export function strItemProblem(item) {
  if (!claimsStr(item)) return '';
  const rows = rowsOf(item.strRows).filter(isStrRowTyped);
  return !rows.length || rows.some((row) => !typed(row.itemCode)) ? STR_CODE_MISSING : '';
}

const invOf = (item) => String((item && (item.invSr || item.invNo)) || 1);
const itemNoOf = (item, index) => String((item && (item.itemSr || item.itemNo)) || index + 1);
const itemOf = (row) => String(row.invSr || 1) + '/' + String(row.itemSr || 1);
const blankBoxes = (boxes) => Object.fromEntries(boxes.map((box) => [box.key, '']));

/** Has anything been typed in the row? (The Y / N boxes and, for Job Work, the item's notification number do not count.) */
export const isEouRowTyped = (row) => EOU_BOXES.some((box) => box.type !== 'yn' && typed(row && row[box.key]));
export const isJobWorkRowTyped = (row) => JOB_WORK_BOXES.some((box) => box.key !== 'notificationNo' && typed(row && row[box.key]));

/** EOU Detail: one row for every item, in item order, with what was typed for it; a typed row of an item that is gone stays at the end. */
export function eouRowsFor(saved, items) {
  const kept = rowsOf(saved);
  const used = new Set();
  const rows = (items || []).map((item, index) => {
    const key = invOf(item) + '/' + itemNoOf(item, index);
    const own = kept.find((row) => itemOf(row) === key && !used.has(row));
    if (own) used.add(own);
    return { ...blankBoxes(EOU_BOXES), itemValueVerified: 'N', sample: 'N', ...own, id: 'eou-' + key, invSr: invOf(item), itemSr: itemNoOf(item, index) };
  });
  const orphans = kept.filter((row) => !used.has(row) && isEouRowTyped(row)).map((row, index) => ({ ...blankBoxes(EOU_BOXES), ...row, id: 'eou-gone-' + index, isGone: true }));
  return [...rows, ...orphans];
}

/**
 * Bill of Entry Particulars - JOBWORK: every item has a row, and may have more (Insert). Notification No is the
 * item's own job-work notification number, shown on each of its rows.
 */
export function jobWorkRowsFor(saved, items) {
  const kept = rowsOf(saved);
  const used = new Set();
  const rows = (items || []).flatMap((item, index) => {
    const key = invOf(item) + '/' + itemNoOf(item, index);
    const own = kept.filter((row) => itemOf(row) === key);
    own.forEach((row) => used.add(row));
    return (own.length ? own : [{}]).map((row, position) => ({
      ...blankBoxes(JOB_WORK_BOXES),
      ...row,
      notificationNo: typed(item.jobWorkNotificationNo) || typed(row.notificationNo),
      id: 'jw-' + key + '-' + (position + 1),
      invSr: invOf(item),
      itemSr: itemNoOf(item, index),
    }));
  });
  const orphans = kept.filter((row) => !used.has(row) && isJobWorkRowTyped(row)).map((row, index) => ({ ...blankBoxes(JOB_WORK_BOXES), ...row, id: 'jw-gone-' + index, isGone: true }));
  return [...rows, ...orphans];
}

const EOU_NEEDS = [
  ['examDate', 'Enter Examination Date.'],
  ['division', 'Enter Division.'],
  ['range', 'Enter Range.'],
  ['examinerName', 'Enter Examiner Name.'],
  ['examinerDesig', 'Enter Examining Officer designation.'],
  ['supervisorName', 'Enter Supervising Officer Name.'],
  ['supervisorDesig', 'Enter Supervising Officer designation.'],
  ['sealNo', 'Enter Seal NO.'],
  ['iecCode', 'Enter IE Code of the EOU .'],
  ['branchSrNo', 'Enter Branch Sr Number of IE.'],
];
// Y or N; a dot stands for "not said", as a job read from an iCAFFE file can have it (and the file takes it)
const isYesNo = (value) => ['Y', 'N', '.'].includes(typed(value).toUpperCase());

/** What iCAFFE would stop an EOU Detail row for ('' = nothing). */
export function eouRowProblem(row) {
  if (row.isGone) return 'Error while saving data. Please Update Item.';
  const missing = EOU_NEEDS.find(([key]) => !typed(row[key]));
  if (missing) return missing[1];
  if (!isYesNo(row.itemValueVerified)) return 'Item Value Verified must be Y or N';
  if (!isYesNo(row.sample)) return 'Sample must be Y or N';
  // iCAFFE asks for the Commissionerate last, after the two Y / N boxes
  return typed(row.commissionerate) ? '' : 'Enter Commissionerate.';
}

const isZero = (value) => !typed(value) || Number(typed(value)) === 0;

/** The unit codes of the UQC master (Masters > UQC) that are in use, as a set of upper-case codes. */
export const unitCodesOf = (uqcRows) => new Set(
  (Array.isArray(uqcRows) ? uqcRows : []).filter((row) => row && row.isActive !== false).map((row) => typed(row.uqcCode ?? row.code).toUpperCase()).filter(Boolean),
);

/**
 * iCAFFE takes a unit only when its unit list has it ("Enter valid Unit Code"). Here the list is the UQC master;
 * when it is not at hand (not read yet, or the server did not answer) two or three letters pass, so a job is never
 * stopped just because the master could not be read.
 */
export function isKnownUnit(unit, unitCodes) {
  const code = typed(unit).toUpperCase();
  // anything but a set or a list of codes counts as "no master" (a row check used as a .map() callback gets an index here)
  const known = unitCodes instanceof Set ? unitCodes : new Set(Array.isArray(unitCodes) ? unitCodes : []);
  return known.size ? known.has(code) : /^[A-Z]{2,3}$/.test(code);
}

/** What iCAFFE would stop a Job Work row for ('' = nothing). `unitCodes`: the codes of the UQC master, when at hand. */
export function jobWorkRowProblem(row, unitCodes) {
  if (row.isGone) return 'Error while saving data. Please Update Item.';
  if (!typed(row.notificationNo)) return 'Enter Notification No.';
  if (isZero(row.beNo)) return 'Enter BE No.';
  if (!typed(row.beDate)) return 'Enter BE Date.';
  if (isZero(row.beInvSr)) return 'Enter BE Invoice Sr No .';
  if (!typed(row.actualInvoice)) return 'Enter Actual Invoice No.';
  if (isZero(row.itemSrInInv)) return 'Enter Itm Sr No in Inv.';
  return isKnownUnit(row.unit, unitCodes) ? '' : 'Enter valid Unit Code';
}

// ---- RoDTEP of an item and the scheme codes of an Ex-Bond job (iCAFFE ExpItem.js: CheckRodtepSchemeWise and
// ValidateRodTep). iCAFFE's message also names schemes 03, 21, 26 and 50, but it only stops these six; scheme 03
// (Advance Authorisation) does claim RoDTEP, at the Appendix 4RE rates.

/** Scheme codes that never claim RoDTEP. */
export const RODTEP_BARRED_SCHEMES = ['60', '61', '64', '65', '98', '99'];
/** The only scheme codes an item of an Ex-Bond job may carry. */
export const EX_BOND_SCHEMES = ['00', '98', '99'];

/** "19 - DRAWBACK" -> "19" */
export const schemeCodeOf = (scheme) => typed(scheme).split(/[\s-]/)[0];
/** The job's Ex-Bond Job box: 'Y' on the screen, true in the database. */
export const isExBondJob = (job) => Boolean(job) && (job.exBondJob === true || /^(y|yes|true|1)$/i.test(typed(job.exBondJob)));
const claimsRodtep = (item) => /^y/i.test(typed(item && item.rodtep));

// ---- NFEI (no foreign exchange involved) and scheme 99 go together (iCAFFE ExpItem.js: ValidateSchemeCode)

const NFEI_SCHEME = '99';
// an item read from a file may have its code only under schemeCode
const itemSchemeCode = (item) => schemeCodeOf(item && (item.scheme || item.schemeCode));

// ---- The EOU Detail the office files
// Every item under an EOU scheme goes to Customs with an EOU Detail row, also when nobody examined the goods at the
// unit: the unit's own IEC and branch, the invoice date as the examination date, a dot in the officer,
// commissionerate, division, range and seal boxes, value verified Y, sample N. That is how the office's jobs stand in
// iCAFFE, and what iCAFFE writes into the Shipping Bill file (job 33300, read 27-Dec-2026):
// "0288049306|7|20261226|.|.|.|.|.|.|.|.|Y|N". The screen puts that row by itself; the operator changes what differs.
export const EOU_SCHEME_CODES = ['21', '49'];
const EOU_DOT_BOXES = ['examinerName', 'examinerDesig', 'supervisorName', 'supervisorDesig', 'commissionerate', 'division', 'range', 'sealNo'];
const invoiceDateOf = (job, invSr) => {
  const invoice = rowsOf(job && job.invoices)[Number(invSr) - 1] || {};
  return typed(invoice.date || invoice.invoiceDate).slice(0, 10);
};

/** The EOU Detail row of the office for an item of invoice `invSr` of this job. */
export function officeEouRow(job, invSr) {
  return {
    iecCode: typed(job && job.shipperIec).toUpperCase(),
    branchSrNo: typed(job && job.shipperBranchSrNo),
    examDate: invoiceDateOf(job, invSr),
    ...Object.fromEntries(EOU_DOT_BOXES.map((key) => [key, '.'])),
    itemValueVerified: 'Y',
    sample: 'N',
  };
}

/**
 * The EOU rows after Reset on the EOU tab: one empty row per item, marked `leftEmpty` so the office's row is not put
 * back at once (it used to be, and Reset looked as if it did nothing). Rows of items that are gone are dropped.
 */
export function clearedEouRows(items) {
  return eouRowsFor([], items).map((row) => ({ ...row, byOffice: false, leftEmpty: true }));
}

/**
 * The EOU rows of the job with the office's row on every item under an EOU scheme that has none; null when nothing
 * changes. A row the office put (`byOffice`) follows the job - another exporter, branch or invoice date - until the
 * operator changes a box of it, and goes again when its item leaves the EOU scheme. A row typed by hand is left alone,
 * and so is a row emptied with Reset (`leftEmpty`).
 */
export function withOfficeEouRows(saved, items, job) {
  const list = items || [];
  let changed = false;
  const rows = eouRowsFor(saved, list).map((row, index) => {
    if (row.isGone || index >= list.length) return row;
    const isEouItem = EOU_SCHEME_CODES.includes(itemSchemeCode(list[index]));
    if (!isEouItem) {
      if (!row.byOffice && !row.leftEmpty) return row;
      changed = true;
      // the item left the EOU scheme: the office's row goes, and a Reset is forgotten - back under the scheme it is filled again
      return row.byOffice
        ? { ...row, ...blankBoxes(EOU_BOXES), itemValueVerified: 'N', sample: 'N', byOffice: false, leftEmpty: false }
        : { ...row, leftEmpty: false };
    }
    // emptied with Reset: it stays empty until the operator types in it himself
    if (row.leftEmpty && !isEouRowTyped(row)) return row;
    if (isEouRowTyped(row) && !row.byOffice) return row;
    const office = { ...row, ...officeEouRow(job, row.invSr), byOffice: true };
    if (row.byOffice && EOU_BOXES.every((box) => typed(office[box.key]) === typed(row[box.key]))) return row;
    changed = true;
    return office;
  });
  return changed ? rows : null;
}
/** The job's NFEI box: 'Yes' / 'No' on the screen, 'Y' / 'N' in an iCAFFE file. */
export const isNfeiJob = (job) => /^y/i.test(typed(job && job.nfeiFlag));
/** What is wrong between the job's NFEI box and an item's scheme code; '' when they agree (or no scheme is typed). */
export function nfeiSchemeProblem(item, job) {
  const code = itemSchemeCode(item);
  if (!code || (code === NFEI_SCHEME) === isNfeiJob(job)) return '';
  return code === NFEI_SCHEME
    ? 'Scheme 99 is only for an NFEI job. Set NFEI to Yes on the SB Header, or choose another scheme.'
    : 'The job is NFEI: the scheme must be 99, not ' + code + '.';
}

/** The item as an NFEI job files it: scheme 99, and no RoDTEP claim (flag and the DTY / RDT line of its SW info). */
export function asNfeiItem(item) {
  if (itemSchemeCode(item) === NFEI_SCHEME && !claimsRodtep(item)) return item;
  const swInfos = rowsOf(item.swInfos).filter((row) => !(/^DTY$/i.test(typed(row.swInfoField1 || row.type)) && /^RDT$/i.test(typed(row.swInfoField2 || row.qual))));
  return { ...item, scheme: '99 - NFEI', schemeCode: NFEI_SCHEME, rodtep: 'N', ...(item.swInfos === undefined ? {} : { swInfos }) };
}

/** What stops an item for its RoDTEP flag or its scheme code; '' when nothing does. */
export function rodtepItemProblem(item, job) {
  const code = schemeCodeOf(item && item.scheme);
  if (isExBondJob(job)) {
    if (code && !EX_BOND_SCHEMES.includes(code)) return 'Only scheme code 00, 98 and 99 apply to an Ex-Bond job.';
    if (claimsRodtep(item)) return 'RoDTEP does not apply to an Ex-Bond job. Set RoDTEP to N.';
  }
  if (claimsRodtep(item) && RODTEP_BARRED_SCHEMES.includes(code)) {
    return 'RoDTEP is not applicable for scheme ' + code + ' (60, 61, 64, 65, 98, 99). Set RoDTEP to N.';
  }
  return '';
}

/**
 * The RoDTEP flag iCAFFE gives an item once its RITC or scheme code is changed: N for scheme 60, 61, 64, 65, 98 and
 * 99 and on an Ex-Bond job, else Y when the RITC is in the RoDTEP schedule and N when it is not. '' leaves the flag as
 * it is (no two-digit scheme yet, RITC not yet eight digits, or the schedule not read). ended: the scheme's last
 * day is over for this job's Shipping Bill - every item is then N.
 */
export function rodtepFlagFor(item, job, rodtepRows, { ended = false } = {}) {
  const code = schemeCodeOf(item && item.scheme);
  if (!/^\d{2}$/.test(code)) return '';
  if (isExBondJob(job) || RODTEP_BARRED_SCHEMES.includes(code)) return 'N';
  // after the last day of the scheme (utils/rodtepDue.js) no tariff line is eligible: N, as iCAFFE answers now
  if (ended) return 'N';
  const ritc = typed(item.ritc).replace(/\D/g, '');
  const rows = Array.isArray(rodtepRows) ? rodtepRows : [];
  if (ritc.length !== 8 || !rows.length) return '';
  return rows.some((row) => typed(row && row.tariffItem).replace(/\D/g, '') === ritc) ? 'Y' : 'N';
}

/** Rotation No and Rotation / LEO Date go together. */
export function rotationProblem(job) {
  const hasNo = Boolean(typed(job && job.rotationNo));
  const hasDate = Boolean(typed(job && job.rotationDate));
  if (hasNo && !hasDate) return 'Please Enter Rotation Date with Rotation No';
  return hasDate && !hasNo ? 'Please Enter Rotation No with Rotation Date' : '';
}

/**
 * Every problem of the three parts of a job, each said with its place, for Validate Job and before the job is sent.
 * With the job's `items` the rows are the ones the Scheme tab shows (an item's own notification number, a typed row
 * of an item that is gone); `unitCodes` are the codes of the UQC master.
 */
export function schemePartProblems(job, { items, unitCodes } = {}) {
  const problems = [];
  const rotation = rotationProblem(job);
  if (rotation) problems.push('Other Details: ' + rotation);
  const where = (name, row) => name + ', Inv ' + (row.invSr || 1) + ' Item ' + (row.itemSr || 1) + ': ';
  for (const item of Array.isArray(items) ? items : []) {
    for (const problem of [nfeiSchemeProblem(item, job), rodtepItemProblem(item, job)]) {
      if (problem) problems.push(where('Items', item) + problem);
    }
  }
  const eouRows = Array.isArray(items) ? eouRowsFor(job && job.eouRows, items) : rowsOf(job && job.eouRows);
  const jobWorkRows = Array.isArray(items) ? jobWorkRowsFor(job && job.jobWorkRows, items) : rowsOf(job && job.jobWorkRows);
  for (const row of eouRows.filter(isEouRowTyped)) {
    const problem = eouRowProblem(row);
    if (problem) problems.push(where('EOU Detail', row) + problem);
  }
  for (const row of jobWorkRows.filter(isJobWorkRowTyped)) {
    const problem = jobWorkRowProblem(row, unitCodes);
    if (problem) problems.push(where('Job Work', row) + problem);
  }
  for (const [index, item] of (Array.isArray(items) ? items : []).entries()) {
    const problem = strItemProblem(item);
    if (problem) problems.push(where('STR Detail', { invSr: invOf(item), itemSr: itemNoOf(item, index) }) + problem);
  }
  return problems;
}

// ---- iCAFFE's "Search" window of the EOU Detail row (F7 on IEC Code)

/** iCAFFE will not look before two characters are typed: "Enter First 2 digits for IEC Code". */
export const IEC_SEARCH_MIN = 2;
export const IEC_SEARCH_TOO_SHORT = 'Enter First 2 digits for IEC Code';

/**
 * The exporters of the Party Master whose IEC begins with what was typed, one line for every branch, as iCAFFE lists
 * them: Sr No. (the branch), IEC, Shipper Name. `isMore` says the list was cut at `limit`.
 */
export function iecSearchRows(parties, text, limit = 200) {
  const wanted = typed(text).toUpperCase();
  if (wanted.length < IEC_SEARCH_MIN) return { rows: [], isMore: false };
  const found = [];
  for (const party of parties || []) {
    const iecCode = typed(party && party.taxId).toUpperCase();
    if (!iecCode || party.isShipper === false || !iecCode.startsWith(wanted)) continue;
    const branches = Array.isArray(party.branches) && party.branches.length ? party.branches : [{}];
    for (const branch of branches) {
      const branchSrNo = typed(branch && branch.branchSrNo);
      found.push({ id: (party.id ?? iecCode) + '/' + branchSrNo + '/' + found.length, branchSrNo, iecCode, name: typed(party.name) });
    }
  }
  found.sort((one, other) => one.iecCode.localeCompare(other.iecCode) || one.name.localeCompare(other.name) || Number(one.branchSrNo) - Number(other.branchSrNo));
  return { rows: found.slice(0, limit), isMore: found.length > limit };
}

/**
 * iCAFFE's F7 on Branch Sr No of an EOU row: the addresses of the job's own exporter (not of the EOU's IEC) - Sr No,
 * the two street lines, city, state, pin and GSTIN. The exporter is the one picked on the job, else the party whose
 * IEC is the job's exporter IEC. Picking a line puts only its Sr No in the box.
 */
export function exporterBranchRows(parties, { shipperId, shipperIec } = {}) {
  const list = Array.isArray(parties) ? parties : [];
  const iec = typed(shipperIec).toUpperCase();
  const exporter = (shipperId != null && typed(shipperId) && list.find((party) => String(party && party.id) === String(shipperId)))
    || (iec && list.find((party) => party && party.isShipper !== false && typed(party.taxId).toUpperCase() === iec));
  if (!exporter) return [];
  return (Array.isArray(exporter.branches) ? exporter.branches : [])
    .map((branch, index) => ({
      id: 'branch-' + index,
      branchSrNo: typed(branch && branch.branchSrNo).replace(/\D/g, ''),
      street1: typed(branch && (branch.address1 ?? branch.street)),
      street2: typed(branch && branch.address2),
      city: typed(branch && branch.city),
      state: typed(branch && (branch.state ?? branch.stateProvince)),
      pin: typed(branch && (branch.pinCode ?? branch.pin)),
      gstin: typed(branch && (branch.gstin ?? branch.gstinNo)).toUpperCase(),
    }))
    .filter((line) => line.branchSrNo)
    .sort((one, other) => Number(one.branchSrNo) - Number(other.branchSrNo));
}

/** What picking a line of that window puts in the EOU row: the IEC, and the branch when the line has one. */
export function iecPickOf(line) {
  const branchSrNo = typed(line && line.branchSrNo).replace(/\D/g, '');
  return branchSrNo ? { iecCode: typed(line.iecCode), branchSrNo } : { iecCode: typed(line && line.iecCode) };
}

// ---- EOU and Job Work from an Excel sheet (iCAFFE's "Read Excel"; here the sheet is this screen's own Download Sample)

// INV NO and ITEM NO say which item, then every box of the grid under its own name
const sheetNameOf = (box) => box.label.replace(/\.$/, '');
const sameName = (name) => String(name).toLowerCase().replace(/[^a-z0-9]/g, '');
const INV_NAMES = ['INV NO', 'Inv Sr No', 'INV'];
const ITEM_NAMES = ['ITEM NO', 'Itm Sr No', 'Item Sr No', 'ITEM', 'ITM'];

/** The rows of the Job Work tab as sheet rows, for the sample to fill in. */
export function jobWorkSheetRows(rows) {
  return (rows || []).filter((row) => !row.isGone).map((row) => ({
    'INV NO': row.invSr,
    'ITEM NO': row.itemSr,
    ...Object.fromEntries(JOB_WORK_BOXES.map((box) => [sheetNameOf(box), row[box.key] ?? ''])),
  }));
}

const sheetText = (box, value, toDate) => {
  if (box.type === 'date') return typed(toDate(value));
  if (box.digits) return typed(value).replace(/\D/g, '');
  if (box.type === 'yn') return /^Y/i.test(typed(value)) ? 'Y' : /^N/i.test(typed(value)) ? 'N' : typed(value).toUpperCase();
  return box.type === 'number' ? typed(value) : typed(value).toUpperCase();
};

// the cells of one sheet row, found by their heading whatever its spacing or case
const cellsOf = (sheetRow) => {
  const cells = new Map(Object.entries(sheetRow || {}).map(([name, value]) => [sameName(name), value]));
  return (...names) => names.map((name) => cells.get(sameName(name))).find((value) => typed(value) !== '');
};

/** The rows of the EOU tab as sheet rows, for the sample to fill in: INV NO, ITEM NO, then iCAFFE's 13 boxes. */
export function eouSheetRows(rows) {
  return (rows || []).filter((row) => !row.isGone).map((row) => ({
    'INV NO': row.invSr,
    'ITEM NO': row.itemSr,
    ...Object.fromEntries(EOU_BOXES.map((box) => [sheetNameOf(box), row[box.key] ?? ''])),
  }));
}

/**
 * Fills the EOU rows from a sheet (iCAFFE's "EOU Excel"). EOU Detail has one row per item, so a sheet row goes to the
 * row of its item (INV NO + ITEM NO) and a second sheet row of the same item overwrites the first. An empty cell
 * leaves the box as it is; Y / YES and N / NO become Y and N. `toDate` turns a sheet date into yyyy-mm-dd. Comes back
 * with the rows, how many sheet rows were used, the items not found and the values longer than their box.
 */
export function eouRowsFromSheet(sheetRows, saved, items, toDate = typed) {
  const rows = eouRowsFor(saved, items).map((row) => ({ ...row }));
  const result = { rows, used: 0, notFound: [], tooLong: [] };
  for (const sheetRow of sheetRows || []) {
    const cell = cellsOf(sheetRow);
    const key = typed(cell(...INV_NAMES)) + '/' + typed(cell(...ITEM_NAMES));
    const target = rows.find((row) => !row.isGone && itemOf(row) === key);
    if (!target) {
      result.notFound.push(key.replace(/^\//, '?/').replace(/\/$/, '/?'));
      continue;
    }
    for (const box of EOU_BOXES) {
      const value = cell(sheetNameOf(box), box.key);
      if (value === undefined) continue;
      const text = sheetText(box, value, toDate);
      if (box.max && text.length > box.max) result.tooLong.push(key + ' ' + box.label);
      target[box.key] = text;
    }
    result.used += 1;
  }
  return result;
}

/**
 * Fills the Job Work rows from a sheet. A sheet row goes to its item (INV NO + ITEM NO): to the item's next row this
 * sheet has not filled yet, and when the item has no row left, to a new one under its last - so three Bills of Entry
 * of one item are three sheet rows. An empty cell leaves the box as it is. `toDate` turns a sheet date into
 * yyyy-mm-dd. Comes back with the rows, how many sheet rows were used, how many rows were added, the items not
 * found, the values longer than their box and the notification number each item got (it lives on the item).
 */
export function jobWorkRowsFromSheet(sheetRows, saved, items, toDate = typed) {
  const rows = jobWorkRowsFor(saved, items).map((row) => ({ ...row }));
  const filled = new Set();
  const result = { rows, used: 0, added: 0, notFound: [], tooLong: [], notifications: {} };
  for (const sheetRow of sheetRows || []) {
    const cell = cellsOf(sheetRow);
    const key = typed(cell(...INV_NAMES)) + '/' + typed(cell(...ITEM_NAMES));
    const own = rows.filter((row) => !row.isGone && itemOf(row) === key);
    if (!own.length) {
      result.notFound.push(key.replace(/^\//, '?/').replace(/\/$/, '/?'));
      continue;
    }
    let target = own.find((row) => !filled.has(row));
    if (!target) {
      target = { ...blankBoxes(JOB_WORK_BOXES), invSr: own[0].invSr, itemSr: own[0].itemSr, notificationNo: own[0].notificationNo, id: own[0].id + '-sheet-' + rows.length };
      rows.splice(rows.indexOf(own[own.length - 1]) + 1, 0, target);
      result.added += 1;
    }
    filled.add(target);
    for (const box of JOB_WORK_BOXES) {
      const value = cell(sheetNameOf(box), box.key);
      if (value === undefined) continue;
      const text = sheetText(box, value, toDate);
      if (box.max && text.length > box.max) result.tooLong.push(key + ' ' + box.label);
      if (box.key !== 'notificationNo') target[box.key] = text;
      else {
        result.notifications[key] = text;
        rows.filter((row) => !row.isGone && itemOf(row) === key).forEach((row) => { row.notificationNo = text; });
      }
    }
    result.used += 1;
  }
  return result;
}
