// Rotation, EOU Detail and Bill of Entry Particulars - JOBWORK of an Export job, and the RoDTEP / Ex-Bond scheme code
// rule of its items: what stops the job before its Shipping Bill is made, in the order and the words of iCAFFE.
//
// This is the server's copy of the rules the Export screen uses - keep the two the same:
//   frontend/src/utils/exportSchemeParts.js   (schemePartProblems and the row helpers under it)
// tests/sbSchemeParts.test.mjs puts the same jobs through both and fails when they differ.
//
// The screen makes these checks too, but a screen can be gone around and a request to the server cannot. They are
// made on the job itself and not on the file: the file cannot show a Rotation No typed without its date (it is
// simply left out), nor a typed row of an item that is no longer in the job.

const typed = (value) => String(value ?? '').trim();

/** A list of a saved job can come back as JSON text; anything in it that is not a row is dropped. */
function rowsOf(value) {
  let list = value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      list = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(list) ? list.filter((row) => row && typeof row === 'object') : [];
}

// a row counts once one of these is typed (the Y / N boxes and the item's notification number do not count)
const EOU_TYPED_BOXES = [
  'iecCode',
  'branchSrNo',
  'examDate',
  'examinerName',
  'examinerDesig',
  'supervisorName',
  'supervisorDesig',
  'commissionerate',
  'division',
  'range',
  'sealNo',
];
const JOB_WORK_TYPED_BOXES = [
  'beNo',
  'beDate',
  'beInvSr',
  'actualInvoice',
  'itemSrInInv',
  'port',
  'unit',
  'qty',
  'freight',
  'insurance',
];
const isEouRowTyped = (row) => EOU_TYPED_BOXES.some((box) => typed(row && row[box]));
const isJobWorkRowTyped = (row) => JOB_WORK_TYPED_BOXES.some((box) => typed(row && row[box]));

// STR Detail (service tax refund): an item with STR = Y needs a row, and every row its item code of the STR directory
const STR_TYPED_BOXES = ['itemCode', 'description', 'rate'];
const claimsStr = (item) => /^y/i.test(typed(item && item.str));
function strItemProblem(item) {
  if (!claimsStr(item)) return '';
  const rows = rowsOf(item.strRows).filter((row) => STR_TYPED_BOXES.some((box) => typed(row[box])));
  return !rows.length || rows.some((row) => !typed(row.itemCode)) ? 'Enter Item Code as per STR Directory.' : '';
}

const invOf = (item) => String((item && (item.invSr || item.invNo)) || 1);
const itemNoOf = (item, index) => String((item && (item.itemSr || item.itemNo)) || index + 1);
const itemOf = (row) => String(row.invSr || 1) + '/' + String(row.itemSr || 1);

/** EOU Detail as the Scheme tab shows it: a row for every item, then the typed rows of items that are gone. */
function eouRowsFor(saved, items) {
  const kept = rowsOf(saved);
  const used = new Set();
  const rows = (items || []).map((item, index) => {
    const key = invOf(item) + '/' + itemNoOf(item, index);
    const own = kept.find((row) => itemOf(row) === key && !used.has(row));
    if (own) used.add(own);
    return { itemValueVerified: 'N', sample: 'N', ...own, invSr: invOf(item), itemSr: itemNoOf(item, index) };
  });
  const gone = kept.filter((row) => !used.has(row) && isEouRowTyped(row)).map((row) => ({ ...row, isGone: true }));
  return [...rows, ...gone];
}

/** Job Work as the Scheme tab shows it: the rows of every item, each with the item's own notification number. */
function jobWorkRowsFor(saved, items) {
  const kept = rowsOf(saved);
  const used = new Set();
  const rows = (items || []).flatMap((item, index) => {
    const key = invOf(item) + '/' + itemNoOf(item, index);
    const own = kept.filter((row) => itemOf(row) === key);
    own.forEach((row) => used.add(row));
    return (own.length ? own : [{}]).map((row) => ({
      ...row,
      notificationNo: typed(item && item.jobWorkNotificationNo) || typed(row.notificationNo),
      invSr: invOf(item),
      itemSr: itemNoOf(item, index),
    }));
  });
  const gone = kept.filter((row) => !used.has(row) && isJobWorkRowTyped(row)).map((row) => ({ ...row, isGone: true }));
  return [...rows, ...gone];
}

const ITEM_GONE = 'Error while saving data. Please Update Item.';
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
const isYesNo = (value) => ['Y', 'N'].includes(typed(value).toUpperCase());

function eouRowProblem(row) {
  if (row.isGone) return ITEM_GONE;
  const missing = EOU_NEEDS.find(([box]) => !typed(row[box]));
  if (missing) return missing[1];
  if (!isYesNo(row.itemValueVerified)) return 'Item Value Verified must be Y or N';
  if (!isYesNo(row.sample)) return 'Sample must be Y or N';
  // iCAFFE asks for the Commissionerate last, after the two Y / N boxes
  return typed(row.commissionerate) ? '' : 'Enter Commissionerate.';
}

/** The unit codes of the UQC master that are in use, as a set of upper-case codes. */
export const unitCodesOf = (uqcRows) =>
  new Set(
    (Array.isArray(uqcRows) ? uqcRows : [])
      .filter((row) => row && row.isActive !== false)
      .map((row) => typed(row.uqcCode ?? row.code).toUpperCase())
      .filter(Boolean),
  );

/** A unit the UQC master has; when the master has no codes to offer (not read, empty), two or three letters. */
function isKnownUnit(unit, unitCodes) {
  const code = typed(unit).toUpperCase();
  const known = unitCodes instanceof Set ? unitCodes : new Set(Array.isArray(unitCodes) ? unitCodes : []);
  return known.size ? known.has(code) : /^[A-Z]{2,3}$/.test(code);
}

const isZero = (value) => !typed(value) || Number(typed(value)) === 0;

function jobWorkRowProblem(row, unitCodes) {
  if (row.isGone) return ITEM_GONE;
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
const RODTEP_BARRED_SCHEMES = ['60', '61', '64', '65', '98', '99'];
/** The only scheme codes an item of an Ex-Bond job may carry. */
const EX_BOND_SCHEMES = ['00', '98', '99'];

/** "19 - DRAWBACK" -> "19" */
const schemeCodeOf = (scheme) => typed(scheme).split(/[\s-]/)[0];
/** The job's Ex-Bond Job box: 'Y' on the screen, true in the database. */
const isExBondJob = (job) => Boolean(job) && (job.exBondJob === true || /^(y|yes|true|1)$/i.test(typed(job.exBondJob)));
const claimsRodtep = (item) => /^y/i.test(typed(item && item.rodtep));

// ---- NFEI (no foreign exchange involved) and scheme 99 go together (iCAFFE ExpItem.js: ValidateSchemeCode)

const NFEI_SCHEME = '99';
// an item read from a file may have its code only under schemeCode
const itemSchemeCode = (item) => schemeCodeOf(item && (item.scheme || item.schemeCode));
/** The job's NFEI box: 'Yes' / 'No' on the screen, 'Y' / 'N' in an iCAFFE file. */
const isNfeiJob = (job) => /^y/i.test(typed(job && job.nfeiFlag));
/** What is wrong between the job's NFEI box and an item's scheme code; '' when they agree (or no scheme is typed). */
function nfeiSchemeProblem(item, job) {
  const code = itemSchemeCode(item);
  if (!code || (code === NFEI_SCHEME) === isNfeiJob(job)) return '';
  return code === NFEI_SCHEME
    ? 'Scheme 99 is only for an NFEI job. Set NFEI to Yes on the SB Header, or choose another scheme.'
    : 'The job is NFEI: the scheme must be 99, not ' + code + '.';
}

/**
 * Puts the NFEI box and the scheme codes of a job in line before it is saved, and answers what can not be put right:
 * an item without a scheme on an NFEI job gets 99; a job that says nothing about NFEI (read from a file) is NFEI when
 * all its items carry 99. `items` are the job's own objects - they are changed in place.
 */
export function alignNfei(job, items) {
  const coded = items.filter(itemSchemeCode);
  if (!typed(job.nfeiFlag) && coded.length && coded.every((item) => itemSchemeCode(item) === NFEI_SCHEME))
    job.nfeiFlag = 'Yes';
  if (isNfeiJob(job)) items.filter((item) => !itemSchemeCode(item)).forEach((item) => (item.scheme = '99 - NFEI'));
  return items.map((item) => ({ item, problem: nfeiSchemeProblem(item, job) })).filter(({ problem }) => problem);
}

/** What stops an item for its RoDTEP flag or its scheme code; '' when nothing does. */
function rodtepItemProblem(item, job) {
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

/** Rotation No and Rotation / LEO Date go together. */
function rotationProblem(job) {
  const hasNo = Boolean(typed(job && job.rotationNo));
  const hasDate = Boolean(typed(job && job.rotationDate));
  if (hasNo && !hasDate) return 'Please Enter Rotation Date with Rotation No';
  return hasDate && !hasNo ? 'Please Enter Rotation No with Rotation Date' : '';
}

/**
 * Every problem of the three parts of a job, each said with its place. With the job's `items` the rows are the ones
 * the Scheme tab shows (the item's own notification number, a typed row of an item that is gone); `unitCodes` are
 * the codes of the UQC master (unitCodesOf).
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
  const hasItems = Array.isArray(items);
  const eouRows = hasItems ? eouRowsFor(job && job.eouRows, items) : rowsOf(job && job.eouRows);
  const jobWorkRows = hasItems ? jobWorkRowsFor(job && job.jobWorkRows, items) : rowsOf(job && job.jobWorkRows);
  for (const row of eouRows.filter(isEouRowTyped)) {
    const problem = eouRowProblem(row);
    if (problem) problems.push(where('EOU Detail', row) + problem);
  }
  for (const row of jobWorkRows.filter(isJobWorkRowTyped)) {
    const problem = jobWorkRowProblem(row, unitCodes);
    if (problem) problems.push(where('Job Work', row) + problem);
  }
  for (const [index, item] of (hasItems ? items : []).entries()) {
    const problem = strItemProblem(item);
    if (problem) problems.push(where('STR Detail', { invSr: invOf(item), itemSr: itemNoOf(item, index) }) + problem);
  }
  return problems;
}
