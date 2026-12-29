// The unit the customs tariff counts a RITC in (NOS, KGS, PRS ...), kept with a Shipping Bill while it is built.
//
// An item states its quantity twice: in the unit it is invoiced in, and - on its SW Info rows CHR / SQC and DTY / RDT -
// in the standard unit of its RITC. Blouses sold in PCS are counted in NOS, shoes in PRS, and iCAFFE takes that unit
// from its tariff master. The builder reads the units of the Shipping Bill's RITCs from the Tariff master once; they
// stay with the built file, where the checks find them again.

const unitsOfFile = new WeakMap();
const NO_UNITS = new Map();

export const ritcOf = (value) => String(value ?? '').replace(/\D/g, '');
const unitText = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase();

/** Lines of the Tariff master ({ hsnCode, uqc }) as a Map of RITC -> unit; a line without a unit is left out. */
export function tariffUnitMap(lines) {
  const units = new Map();
  for (const line of lines || []) {
    const unit = unitText(line && line.uqc);
    if (unit) units.set(ritcOf(line.hsnCode), unit);
  }
  return units;
}

/** Keeps the units with the built file and hands the file back. */
export function keepTariffUnits(file, units) {
  if (file && typeof file === 'object' && units instanceof Map) unitsOfFile.set(file, units);
  return file;
}

/** The units kept with this file: Map of RITC -> unit (empty for a file built without them). */
export const tariffUnitsOf = (file) => (file && unitsOfFile.get(file)) || NO_UNITS;

// pieces and numbers count the same thing: 2352 PCS of an item the tariff counts in NOS are 2352 NOS (the Items tab
// has the same rule, frontend swInfoRules.js)
const COUNTED_UNITS = ['PCS', 'NOS'];
const isSameCount = (own, standard) =>
  own === standard || (COUNTED_UNITS.includes(own) && COUNTED_UNITS.includes(standard));

/**
 * The quantity and unit of the CHR / SQC row made for an item that has none. The item's own quantity is the
 * statistical quantity only when the item is in the tariff's unit (or in PCS where the tariff says NOS); in any other
 * unit the quantity is left empty for the operator to key in (Items > SW Info), as iCAFFE leaves it. A RITC the
 * Tariff master does not know keeps the item's own unit.
 */
export function standardQuantityOf({ qty, unit, ritc }, units = NO_UNITS) {
  const own = unitText(unit);
  const standard = units.get(ritcOf(ritc)) || '';
  if (!standard) return { measure: String(qty ?? ''), unit: own };
  return { measure: isSameCount(own, standard) ? String(qty ?? '') : '', unit: standard };
}

/** '' or why the unit of a CHR / SQC or DTY / RDT row looks wrong for an item of this RITC. */
export function measureUnitNote(kind, rowUnit, ritc, units = NO_UNITS) {
  const standard = units.get(ritcOf(ritc)) || '';
  const given = unitText(rowUnit);
  if (!standard || !given || given === standard) return '';
  return `SW Info ${kind} is in ${given}, but the tariff counts RITC ${ritcOf(ritc)} in ${standard} - open the item and give the quantity in ${standard} (Items > SW Info)`;
}
