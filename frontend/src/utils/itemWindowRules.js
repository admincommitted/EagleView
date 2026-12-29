// Rules of the windows of the Items tab that are taken from iCAFFE's Shipping Bill screen: what the SW Statement list
// holds when the window opens, how a Re-Export row starts and which of its boxes follow another, and what a
// manufacturer picked from the Party Master brings with it. Kept free of the screen so the tests can run them.

const text = (value) => String(value ?? '').trim();
const listOf = (value) => (Array.isArray(value) ? value : []);
const isYes = (value) => /^y/i.test(text(value));

// ---- SW Statement

/** Schemes whose reward item claims RoSCTL: its claim is the declaration RS001. */
export const ROSCTL_SCHEMES = ['60', '61', '64', '65'];
// iCAFFE keeps an RS001 typed under these schemes, and takes it out under any other
const RS001_KEPT_SCHEMES = ['03', '21', '26', '50', '98', '99', ...ROSCTL_SCHEMES];

const isDeclaration = (row, code) => text(row?.typeCode).toUpperCase() === 'DEC' && text(row?.statementCode).toUpperCase() === code;
const declaration = (code) => ({ typeCode: 'DEC', statementCode: code, text: '', statementFor: 'I' });

/**
 * The statements of an item as the SW Statement window shows them when it opens. iCAFFE puts the claim of the item in
 * the list by itself: RD001 when RoDTEP is Y, RS001 for a RoSCTL reward item - and takes out the one that no longer
 * belongs. These are the same two rows the Shipping Bill file gets, so the operator now sees them before filing.
 * item: { rodtep, schemeCode (two digits), reward }.
 */
export function withClaimStatements(statements, item) {
  const rows = listOf(statements);
  const scheme = text(item?.schemeCode);
  const without = (code, list) => list.filter((row) => !isDeclaration(row, code));
  const withOne = (code, list) => (list.some((row) => isDeclaration(row, code)) ? list : [...list, declaration(code)]);
  if (isYes(item?.rodtep)) return withOne('RD001', without('RS001', rows));
  if (ROSCTL_SCHEMES.includes(scheme) && isYes(item?.reward)) return withOne('RS001', without('RD001', rows));
  const noRodtep = without('RD001', rows);
  return RS001_KEPT_SCHEMES.includes(scheme) ? noRodtep : without('RS001', noRodtep);
}

// ---- Re-Export (the screen keeps the row under these names; see ReExportModal)

const RE = {
  manual: 'reExpField7', used: 'reExpField8', desc: 'reExpField9', qty: 'reExpField10', uqc: 'reExpField11', assessed: 'reExpField12',
  duty: 'reExpField13', dutyDate: 'reExpField14', beDate: 'reExpField4', itemUsed: 'reExpField17',
};
const RE_DECLARATIONS = ['reExpField17', 'reExpField18', 'reExpField19', 'reExpField20', 'reExpField21', 'reExpField22'];
/** The figures of the BE itself: ICEGATE reads them from the BE, so they are typed only for a manual BE. */
export const RE_EXPORT_BE_FIGURES = [RE.desc, RE.qty, RE.uqc, RE.assessed, RE.duty, RE.dutyDate];

/**
 * A new Re-Export row, as iCAFFE's window opens: not a manual BE, the BE unit is the unit of the item, the goods were
 * used (Y) and the other five declarations are N. The operator changes whatever is different for the BE in hand.
 */
export function newReExportRow(itemUnit) {
  const row = { [RE.manual]: 'N', [RE.itemUsed]: 'Y' };
  RE_DECLARATIONS.slice(1).forEach((key) => { row[key] = 'N'; });
  const unit = text(itemUnit).toUpperCase();
  if (/^[A-Z]{3}$/.test(unit)) row[RE.uqc] = unit;
  return row;
}

/** Has the operator put anything in the row beyond what a new row starts with? */
export function isReExportRowTouched(row, itemUnit) {
  const start = newReExportRow(itemUnit);
  return Object.entries(row || {}).some(([key, value]) => key !== 'id' && text(value) !== text(start[key]));
}

/**
 * The row after one box is typed. Two boxes follow another, as in iCAFFE: the duty payment date takes the BE date, and
 * the BE quantity takes the quantity utilised - each only while it was empty or still the same as the box it follows,
 * so a figure typed on its own (or found in the import job) is not written over.
 */
export function withReExportValue(row, key, value) {
  const next = { ...row, [key]: value };
  const follows = (follower, leader) => {
    if (key !== leader) return;
    if (!text(row?.[follower]) || text(row[follower]) === text(row[leader])) next[follower] = value;
  };
  follows(RE.dutyDate, RE.beDate);
  follows(RE.qty, RE.used);
  return next;
}

/** Are the BE's own figures typed here? Only for a manual BE, or on an Ex-Bond job (iCAFFE: ValidatemManaualBE). */
export const areBeFiguresTyped = (row, isExBond) => isYes(row?.[RE.manual]) || Boolean(isExBond);

// ---- Manf. Details and Third Party: a party picked from the Party Master

const cut = (value, max) => text(value).slice(0, max);
const GSTN_TYPES = ['GSN', 'GSG', 'GSD', 'PAN', 'TAN', 'PSP', 'ADH'];
const defaultBranchOf = (party) => {
  const branches = listOf(party?.branches);
  return branches.find((row) => row.isDefault) || branches[0] || null;
};

/**
 * The boxes of the Manufacturer window that a party of the Party Master fills, as picking the name does in iCAFFE:
 * the address of its default branch (else its own), city, state, PIN and country. The code and its type stay with the
 * operator - the Party Master does not say which of GSTIN / PAN / IEC the maker is to be declared by.
 */
export function manufacturerFromParty(party) {
  const branch = defaultBranchOf(party);
  const country = text(party?.countryCode).toUpperCase();
  return {
    manfProdName: cut(party?.name, 70),
    manfProdAddress1: cut(branch?.address1 || party?.street, 70),
    manfProdAddress2: cut(branch?.address2, 35),
    manfProdCity: cut(branch?.city || party?.city, 35),
    manfProdSubDiv: cut(branch?.state || party?.stateProvince, 35),
    manfProdPin: cut(branch?.pinCode || party?.zipPostcode, 10),
    manfProdCountry: /^[A-Z]{2}$/.test(country) ? country : '',
  };
}

/**
 * The boxes of the Third Party Exporter window that a party fills, as picking the exporter does on iCAFFE's Scheme
 * tab: its IEC and name, and of its default branch the Sr No, the two address lines, city, PIN and registration (GSTIN)
 * with its type - GSN when the master does not say. A box the party has nothing for is emptied, so nothing of the party picked before stays.
 */
export function thirdPartyFromParty(party, ofBranch) {
  // F7 on Branch Sr No gives the branch picked; a party picked by its name or IEC brings its default branch
  const branch = ofBranch || defaultBranchOf(party);
  const upper = (value, max) => cut(value, max).toUpperCase();
  const iec = upper(party?.taxId, 10);
  const pin = text(branch?.pinCode ?? party?.zipPostcode).replace(/\D/g, '');
  // the Party Master keeps the registration of a branch under regNo, with the kind of registration beside it
  const gstin = upper(branch?.gstin || branch?.regNo, 20);
  const kind = upper(branch?.ctxType, 3);
  return {
    tpExpIec: /^[A-Z0-9]{10}$/.test(iec) ? iec : '',
    tpExpBranch: text(branch?.branchSrNo).replace(/\D/g, '').slice(0, 3),
    tpExpName: upper(party?.name, 50),
    tpExpAddress1: upper(branch?.address1 || party?.street, 35),
    tpExpAddress2: upper(branch?.address2, 35),
    tpExpCity: upper(branch?.city || party?.city, 35),
    tpExpPin: /^[1-9][0-9]{5}$/.test(pin) ? pin : '',
    tpExpGstnType: gstin ? (GSTN_TYPES.includes(kind) ? kind : 'GSN') : '',
    tpExpGstnId: gstin,
  };
}

