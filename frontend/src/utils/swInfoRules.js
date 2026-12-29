// The rules of an item's SW Info rows on the Shipping Bill (Items > SW Info), kept the way iCAFFE keeps them.
//
// CHR / SQC and DTY / RDT give the quantity of the item in the standard unit of its RITC - the unit the customs tariff
// counts that RITC in - and not in the unit the goods are invoiced in: blouses sold in PCS are counted in NOS, shoes in
// PRS, 11 NOS of flexible tubing as 139.7 KGS. iCAFFE reads that unit from its tariff master and fills the quantity in
// only when the item is already in that unit; otherwise the operator keys the quantity.

const text = (value) => String(value ?? '').trim();
const capitals = (value) => text(value).toUpperCase();
const typeOf = (row) => capitals(row?.swInfoField1 || row?.type);
const qualifierOf = (row) => capitals(row?.swInfoField2 || row?.qual);
const codeOf = (row) => capitals(row?.swInfoField3 || row?.code);
const measureOf = (row) => text(row?.swInfoField5 || row?.msr);
const unitOf = (row) => capitals(row?.swInfoField6 || row?.uqc);

/** "CHR/SQC" for a row, whichever way its boxes are named. */
export const infoKindOf = (row) => `${typeOf(row)}/${qualifierOf(row)}`;

// the item form makes these rows itself and puts them back when one is taken out
export const STANDING_KINDS = ['ORC/STO', 'ORC/DOO', 'ORC/EPT', 'DTY/GCESS', 'CHR/SQC', 'DTY/RDT'];
/** Is this one of those rows? ritcKind is the kind of the row the item's RITC carries ("CTG/AAF"), when it has one. */
export const isStandingRow = (row, ritcKind = '') => STANDING_KINDS.includes(infoKindOf(row)) || (!!ritcKind && infoKindOf(row) === ritcKind);

// Pieces and numbers count the same thing: 2352 PCS of an item the tariff counts in NOS are 2352 NOS. Every such item
// of the office's filed sea Shipping Bills carries the item quantity on these two rows (120 of 120, December 2026),
// so it is not asked for a second time. A set, a pair or a metre is another matter and stays with the operator.
const COUNTED_UNITS = ['PCS', 'NOS'];
const isSameCount = (own, standard) => own === standard || (COUNTED_UNITS.includes(own) && COUNTED_UNITS.includes(standard));

/**
 * The unit CHR / SQC and DTY / RDT are stated in, and whether the item's own quantity is the quantity in that unit
 * (isItemUnit: the item is in the unit itself, or in PCS where the tariff says NOS).
 * The Tariff master's unit of the RITC comes first, as in iCAFFE; the RoDTEP schedule's unit only for a RITC the
 * Tariff master does not have, and the item's own unit when neither knows the RITC.
 */
export function measureUnitOf({ tariffUnit, scheduleUnit, itemUnit }) {
  const standard = capitals(tariffUnit) || capitals(scheduleUnit);
  const own = capitals(itemUnit);
  return { unit: standard || own, isItemUnit: !standard || isSameCount(own, standard) };
}

// The boxes that are shut on the rows every item carries, as in iCAFFE's window: what they would hold comes from the
// item (its RoDTEP box) or does not belong on that row at all. The state and the district are chosen by name in the
// Info Code box, here as well as on the item form.
const LOCKED_BOXES = {
  'ORC/STO': ['swInfoField4', 'swInfoField5', 'swInfoField6'],
  'ORC/DOO': ['swInfoField4', 'swInfoField5', 'swInfoField6'],
  'ORC/EPT': ['swInfoField4', 'swInfoField5', 'swInfoField6'],
  'DTY/GCESS': ['swInfoField3', 'swInfoField4'],
  'CHR/SQC': ['swInfoField3', 'swInfoField4'],
  'DTY/RDT': ['swInfoField3'],
};

/**
 * Is this box of the row shut? key is the row's box name (swInfoField1 type ... swInfoField6 UQC). The type and the
 * qualifier of a row that goes with the item are shut too: changed, the row would only be made again beside it.
 */
export function isLockedBox(row, key, ritcKind = '') {
  if (key === 'swInfoField1' || key === 'swInfoField2') return isStandingRow(row, ritcKind);
  return (LOCKED_BOXES[infoKindOf(row)] || []).includes(key);
}

const isBlankRow = (row) => !typeOf(row) && !qualifierOf(row) && !codeOf(row) && !text(row?.swInfoField4) && !measureOf(row) && !unitOf(row);

/** The rows without the ones nothing was typed into (a row added and left empty). */
export const withoutBlankRows = (rows) => (Array.isArray(rows) ? rows : []).filter((row) => !isBlankRow(row));

// what each kind of row cannot go without, in iCAFFE's order
const NEEDS = {
  'CHR/SQC': (row) => (unitOf(row) ? '' : 'give the Info UQC'),
  'ORC/STO': (row) => (codeOf(row) ? '' : 'choose the state of origin in Info Code'),
  'ORC/DOO': (row) => (codeOf(row) ? '' : 'choose the district of origin in Info Code'),
  'ORC/EPT': (row) => (codeOf(row) ? '' : 'give the Info Code (NCPTI when no trade agreement is claimed)'),
  'DTY/GCESS': (row) => (unitOf(row) ? '' : 'give the Info UQC (INR)'),
  'DTY/RDT': (row) => {
    if (!codeOf(row)) return 'give the Info Code (RODTEPY or RODTEPN)';
    if (!unitOf(row)) return 'give the Info UQC';
    if (codeOf(row) === 'RODTEPY' && !(parseFloat(measureOf(row)) > 0)) return `give the Info MSR - the quantity in ${unitOf(row)}`;
    return '';
  },
};

/**
 * Why these rows cannot be saved: [] when they can, else one line per row that is not complete.
 * A row needs its Info Type and Info Qualifier, and the rows every item carries need what is listed above.
 */
export function swInfoProblems(rows) {
  const problems = [];
  (Array.isArray(rows) ? rows : []).forEach((row, index) => {
    const place = `Row ${index + 1}`;
    if (!typeOf(row) || !qualifierOf(row)) {
      problems.push(`${place}: choose the Info Type and the Info Qualifier, or remove the row`);
      return;
    }
    const need = NEEDS[infoKindOf(row)];
    const missing = need ? need(row) : '';
    if (missing) problems.push(`${place} (${typeOf(row)} / ${qualifierOf(row)}): ${missing}`);
  });
  return problems;
}

/** The rows with `count` empty rows put in after row `afterIndex` (at the end when no row is given). */
export function withRowsInserted(rows, afterIndex, count, makeRow) {
  const list = Array.isArray(rows) ? rows : [];
  const fresh = Array.from({ length: Math.max(1, count) }, makeRow);
  const at = afterIndex >= 0 && afterIndex < list.length ? afterIndex + 1 : list.length;
  return [...list.slice(0, at), ...fresh, ...list.slice(at)];
}
