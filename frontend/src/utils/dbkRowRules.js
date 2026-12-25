// Scheme > Dbk: the unit and the quantity of a drawback row, as iCAFFE's Scheme tab keeps them (its F7 pick of a DBK
// No and SetRawMtrlDetail). The drawback schedule counts some lines in its own unit - KGS for goods sold in PCS -
// and the quantity of a row is a quantity in that unit. Only the DBK No, the quantity and Avail. go to ICEGATE, so
// the item's quantity must never be filed as a quantity in another unit.

const typed = (value) => String(value ?? '').trim();
const unitOf = (value) => typed(value).toUpperCase();
const isOn = (value) => value === true || value === 1 || /^(1|true|y|yes)$/i.test(typed(value));
const number = (value) => parseFloat(typed(value).replace(/,/g, '')) || 0;

export const itemUnitOf = (item) => unitOf(item && (item.unit || item.uqc));
const itemQtyOf = (item) => typed(item && (item.qty ?? item.quantity));

/** The unit a drawback row counts in: the unit of its schedule line, else the unit the item is sold in. */
export const dbkUnitFor = (scheduleRow, item) => unitOf(scheduleRow && scheduleRow.uqc) || itemUnitOf(item);

/** Is the row counted in the unit the item is sold in? A row or an item with no unit yet says nothing against it. */
export function isDbkInItemUnit(row, item) {
  const rowUnit = unitOf(row && row.accUnit);
  const itemUnit = itemUnitOf(item);
  return !rowUnit || !itemUnit || rowUnit === itemUnit;
}

/**
 * What a schedule line puts in the Unit and Quantity of a row when its DBK No is picked or typed.
 * - the unit is the schedule's, else the item's;
 * - a schedule that counts in another unit than the item: the quantity is emptied for the operator to give it in that
 *   unit (iCAFFE puts 0.00), unless it was already keyed in that unit;
 * - back to a schedule in the item's own unit: a quantity keyed in the other unit gives way to the item's quantity.
 */
export function dbkUnitPatch(row, item, scheduleRow) {
  const unit = dbkUnitFor(scheduleRow, item);
  if (!unit) return {};
  const patch = { accUnit: unit };
  const itemUnit = itemUnitOf(item);
  const wasUnit = unitOf(row && row.accUnit);
  if (itemUnit && unit !== itemUnit) {
    const keyedInThatUnit = wasUnit === unit && !isOn(row && row.dbkQtyAuto) && number(row && row.dbkQty) > 0;
    if (!keyedInThatUnit) patch.dbkQty = '';
  } else if (wasUnit && wasUnit !== unit && itemQtyOf(item)) {
    patch.dbkQty = itemQtyOf(item);
  }
  return patch;
}

/**
 * '' or what is wrong with the quantity of a row counted in another unit than its item: nothing keyed yet, or the
 * figure is still the item's own quantity (10 PCS is not 10 KGS).
 */
export function dbkQtyUnitProblem(row, item) {
  if (isDbkInItemUnit(row, item)) return '';
  const unit = unitOf(row.accUnit);
  const itemUnit = itemUnitOf(item);
  if (!(number(row.dbkQty) > 0)) return `Give the DBK Qty in ${unit} - the schedule counts in ${unit}, the item is in ${itemUnit}`;
  if (number(row.dbkQty) === number(itemQtyOf(item))) return `DBK Qty is the item quantity in ${itemUnit}, but the schedule counts in ${unit} - check it`;
  return '';
}
