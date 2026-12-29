// Scheme > License: what iCAFFE's licence master gives a licence row. EagleView's Licence master holds the licence
// with its export items (Sr No E) and import items (Sr No C) as iCAFFE's does; a licence not in it is worked out from
// the licence lines the exporter filed on its earlier jobs (newest first).
//
// iCAFFE: F7 on Reg No lists the exporter's licences (REGN NO, REGN DATE, LICENCE NO, LICENCE DATE, LIC TYPE) and the
// line picked fills those five boxes; leaving Sr No C fills the import item's description, unit, Imp / Ind, the licence
// type and the quantity from the licence. Qty = the import item's quantity / its export item's quantity x this row's
// Exp Qty (to 5 places, as iCAFFE does); without the licence in the master, the same rate of the last use of that line.

const text = (value) => String(value ?? '').trim();

/** I (indigenous) or M (imported). iCAFFE's Excel and the SB file write indigenous as N, a sheet may say IND. */
export const indImpOf = (value) => (/^(I|N|IND|INDIG.*)$/i.test(text(value)) ? 'I' : 'M');

const number = (value) => {
  const parsed = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
};
const same = (a, b) => text(a).toUpperCase() === text(b).toUpperCase();
// "01", "1" and " 1 " are the same serial
const sameSerial = (a, b) => {
  const left = text(a), right = text(b);
  if (/^\d+$/.test(left) && /^\d+$/.test(right)) return Number(left) === Number(right);
  return same(left, right);
};

/**
 * The lines of the search window: the exporter's licences of the Licence master, then each Reg No used before (its
 * newest use) that the master does not have.
 */
export function licenceSearchRows(history, licences, query = '') {
  const rows = [];
  const seenRegNos = new Set();
  const seenLicNos = new Set();
  for (const licence of Array.isArray(licences) ? licences : []) {
    if (!licence || licence.isActive === false) continue;
    const regNo = text(licence.regNo), licNo = text(licence.licenseNumber);
    if (regNo) seenRegNos.add(regNo.toUpperCase());
    if (licNo) seenLicNos.add(licNo.toUpperCase());
    rows.push({
      id: 'M' + (licence.id ?? licNo), regNo, regDate: text(licence.regDate), licNo, licDt: text(licence.licenseDate),
      licType: licenceTypeOf(licence.licenseType), source: 'Licence master',
    });
  }
  for (const line of Array.isArray(history) ? history : []) {
    const key = text(line && line.regNo).toUpperCase();
    if (!key || seenRegNos.has(key) || (text(line.licNo) && seenLicNos.has(text(line.licNo).toUpperCase()))) continue;
    seenRegNos.add(key);
    rows.push({
      id: 'R' + key, regNo: text(line.regNo), regDate: text(line.regDate), licNo: text(line.licNo), licDt: text(line.licDt),
      licType: text(line.licType), source: 'Job ' + (text(line.jobNo) || '-'),
    });
  }
  const wanted = text(query).toUpperCase();
  return wanted ? rows.filter((row) => row.regNo.toUpperCase().includes(wanted) || row.licNo.toUpperCase().includes(wanted)) : rows;
}

/** The Licence Type of the Scheme tab (DEEC / EPCG / DFIA) for a master's type; '' for a type the tab does not take. */
export function licenceTypeOf(type) {
  const value = text(type).toUpperCase();
  if (value === 'ADVANCE AUTHORISATION' || value === 'AA') return 'DEEC';
  return ['DEEC', 'EPCG', 'DFIA'].includes(value) ? value : '';
}

/** What a line picked in the search window puts in the row (an empty box of the line leaves the row's box as it is). */
export function pickedLicencePatch(row, line) {
  const keep = (field) => text(line[field]) || row[field] || '';
  return { regNo: keep('regNo'), regDate: keep('regDate'), licNo: keep('licNo'), licDt: keep('licDt'), licType: keep('licType') || 'DEEC' };
}

/** The newest earlier line of the same licence and Sr No C, the one with the same Sr No E first; null when none. */
export function earlierLicenceLine(history, { regNo, snC, snE } = {}) {
  if (!text(regNo) || !text(snC)) return null;
  const lines = (Array.isArray(history) ? history : []).filter((line) => line && same(line.regNo, regNo) && sameSerial(line.snC, snC));
  return lines.find((line) => text(snE) && sameSerial(line.snE, snE)) || lines[0] || null;
}

/**
 * The import quantity per unit of export of an earlier line; 0 when it cannot be worked out (no quantities, or the
 * export unit of that line is not the unit of this row's item: a rate per KGS is no rate per PCS).
 */
export function licenceQtyRate(line, expUnit) {
  if (!line) return 0;
  const imported = number(line.qty), exported = number(line.expQty);
  if (!(imported > 0) || !(exported > 0)) return 0;
  if (text(line.expUnit) && text(expUnit) && !same(line.expUnit, expUnit)) return 0;
  return imported / exported;
}

/** Qty at that rate for an Exp Qty, to 5 places ('' when either is missing). */
export function qtyAtRate(rate, expQty) {
  const exported = number(expQty);
  if (!(rate > 0) || !(exported > 0)) return '';
  return String(Number((rate * exported).toFixed(5)));
}

/**
 * What leaving Sr No C fills from that earlier line: the import item's description, unit, Imp / Ind, the licence
 * details and Qty at the rate of that line (qtyRate and qtyAuto are kept with the row, so a changed Exp Qty works Qty
 * out again until Qty is typed by hand); the export description only when Sr No E is the same too. A Qty typed by hand
 * is left alone.
 */
export function licenceLinePatch(row, line, { expUnit } = {}) {
  if (!line) return null;
  const patch = {};
  const rate = licenceQtyRate(line, expUnit);
  const qty = qtyAtRate(rate, row.expQty);
  if (qty && (!text(row.qty) || row.qtyAuto)) Object.assign(patch, { qty, qtyRate: rate, qtyAuto: true });
  if (text(line.impDesc)) patch.impDesc = text(line.impDesc);
  if (text(line.uqc)) patch.uqc = text(line.uqc).toUpperCase();
  if (text(line.indImp)) patch.indImp = indImpOf(line.indImp);
  if (text(line.licType)) patch.licType = text(line.licType).toUpperCase();
  if (!text(row.regDate) && text(line.regDate)) patch.regDate = text(line.regDate);
  if (!text(row.licNo) && text(line.licNo)) patch.licNo = text(line.licNo);
  if (!text(row.licDt) && text(line.licDt)) patch.licDt = text(line.licDt);
  if (text(row.snE) && sameSerial(line.snE, row.snE) && text(line.expDesc)) patch.expDesc = text(line.expDesc);
  return Object.keys(patch).length ? patch : null;
}

/** iCAFFE's next row of the same item: the same licence, the next Sr No C. */
export function nextLicenceRow(row) {
  const snC = text(row.snC);
  return {
    regNo: row.regNo || '', regDate: row.regDate || '', licNo: row.licNo || '', licDt: row.licDt || '', licType: row.licType || 'DEEC',
    snE: row.snE || '', snC: /^\d+$/.test(snC) ? String(Number(snC) + 1) : '', qty: '', qtyRate: 0, qtyAuto: false, licQty: 0, usedQty: 0, impDesc: '', eoQty: '', eoVal: '',
  };
}

const rowIsEmpty = (row) => !text(row.regNo) && !text(row.licNo) && !text(row.snE) && !text(row.snC) && !(number(row.qty) > 0);
const sameItemRow = (a, b) => (a.itemId != null && b.itemId != null ? a.itemId === b.itemId : sameSerial(a.invNo || 1, b.invNo || 1) && sameSerial(a.itemNo, b.itemNo));
// 1, 2, 3 ... again for the rows of one item, in the order they stand
function withSerialsOfItem(rows, like) {
  let srNo = 0;
  return rows.map((row) => (sameItemRow(row, like) ? { ...row, srNo: ++srNo } : row));
}

/**
 * iCAFFE's "Insert Multiple Rows": `count` rows under the picked row, for the same item. Each is the next row of the
 * one before it (the same licence, the next Sr No C), so three rows after Sr No C 4 are 5, 6 and 7. `newId(row)` gives
 * a row its id. Answers the new list and the id of the last row put in (iCAFFE moves its mark there); null when the
 * picked row is not in the list or the count is not a number from 1 up.
 */
export function withInsertedLicenceRows(rows, pickedId, count, newId) {
  const list = Array.isArray(rows) ? rows : [];
  const at = list.findIndex((row) => row.id === pickedId);
  const howMany = Math.floor(Number(count));
  if (at < 0 || !(howMany >= 1)) return null;
  const added = [];
  let before = list[at];
  for (let done = 0; done < howMany; done++) {
    const next = { ...before, ...nextLicenceRow(before) };
    next.id = newId(next);
    added.push(next);
    before = next;
  }
  return { rows: withSerialsOfItem([...list.slice(0, at + 1), ...added, ...list.slice(at + 1)], list[at]), lastId: before.id };
}

/**
 * iCAFFE's "Copy Licence Item Wise": the picked licence row as a row of another item (`target`, an item of the job
 * that has a licence scheme). Exp Qty is the new item's quantity and Qty is worked out at the rate of the copied row,
 * as Copy Licence on the Items tab does. It takes the place of the item's empty row, else goes under its last row.
 * Answers { rows, id } or { problem }.
 */
export function withLicenceRowForItem(rows, pickedId, source, target, newId) {
  const list = Array.isArray(rows) ? rows : [];
  const picked = list.find((row) => row.id === pickedId);
  if (!picked) return { problem: 'Please select a row.' };
  if (!text(picked.regNo) && !text(picked.licNo)) return { problem: 'The selected row has no licence yet: fill its Reg No first.' };
  const [copy] = copiedLicenceRows([picked], source || {}, target);
  copy.id = newId(copy);
  const own = list.filter((row) => sameItemRow(row, copy));
  const empty = own.length === 1 && rowIsEmpty(own[0]) ? own[0] : null;
  let next;
  if (empty) next = list.map((row) => (row === empty ? copy : row));
  else {
    const lastOwn = own.length ? list.lastIndexOf(own[own.length - 1]) : list.length - 1;
    next = [...list.slice(0, lastOwn + 1), copy, ...list.slice(lastOwn + 1)];
  }
  return { rows: withSerialsOfItem(next, copy), id: copy.id };
}

/** The licence rows of an item: by its id, else by invoice / item no among the rows no item on the screen owns. */
export function licenceRowsOfItem(rows, item, items) {
  const list = Array.isArray(rows) ? rows : [];
  const own = list.filter((row) => row.itemId != null && row.itemId === item.id);
  if (own.length) return own;
  const liveIds = new Set((items || []).map((one) => one.id).filter((id) => id != null));
  return list.filter((row) => !(row.itemId != null && liveIds.has(row.itemId))
    && sameSerial(row.invNo || 1, item.invSr || 1) && sameSerial(row.itemNo, item.itemSr));
}

/**
 * Copy Licence: the filled licence rows of one item as rows of another. Exp Qty is the new item's quantity and Qty is
 * worked out at the rate of the copied row; it stays empty when the two items are in different units.
 */
export function copiedLicenceRows(sourceRows, source, target) {
  const unitOf = (item) => item.unit || item.uqc || '';
  const stamp = Date.now().toString(36);
  return sourceRows.filter((row) => text(row.regNo) || text(row.licNo)).map((row, index) => {
    const rate = !text(unitOf(source)) || same(unitOf(source), unitOf(target)) ? (number(row.qtyRate) || licenceQtyRate(row)) : 0;
    return {
      ...row, id: `L${target.id}-${stamp}c${index}`, itemId: target.id, srNo: index + 1, invNo: String(target.invSr || 1), itemNo: String(target.itemSr),
      expQty: String(target.qty || ''), expDesc: text(target.desc).slice(0, 60), qty: qtyAtRate(rate, target.qty), qtyRate: rate, qtyAuto: true, eoQty: '', eoVal: '',
    };
  });
}

// ---- the Licence master (iCAFFE: CalculateLicQty)

/** The licence of the master a row is for: by Reg No, else by Licence No. */
export function masterLicenceOf(licences, row) {
  const list = Array.isArray(licences) ? licences : [];
  return list.find((licence) => text(row.regNo) && same(licence.regNo, row.regNo))
    || list.find((licence) => text(row.licNo) && same(licence.licenseNumber, row.licNo))
    || null;
}

/** The import item (Sr No C) of the row under its export item (Sr No E); by Sr No C alone when only one has it. */
export function masterImportItemOf(licence, { snE, snC } = {}) {
  if (!licence || !text(snC)) return null;
  const items = (licence.importItems || []).filter((item) => sameSerial(item.slnoC, snC));
  return items.find((item) => text(snE) && sameSerial(item.slnoE, snE)) || (items.length === 1 && !text(snE) ? items[0] : null);
}

/**
 * What leaving Sr No C fills from the Licence master: the import item's description, unit and Imp / Ind, the licence
 * details, the export item's description, and Qty = import qty / export qty x Exp Qty when the export item's unit is
 * the unit of the job's item (licQty / usedQty are kept with the row for the balance check). A Qty typed by hand is
 * left alone. null when the master has no such import item.
 */
export function masterLicencePatch(row, licence, { expUnit } = {}) {
  const importItem = masterImportItemOf(licence, row);
  if (!importItem) return null;
  const exportItem = (licence.exportItems || []).find((item) => sameSerial(item.slnoE, importItem.slnoE)) || null;
  const patch = {
    impDesc: text(importItem.itemDesc),
    indImp: text(importItem.itemType).toUpperCase() === 'IND' ? 'I' : 'M',
    licQty: number(importItem.qty),
    usedQty: number(importItem.usedQty),
  };
  if (text(importItem.unit)) patch.uqc = text(importItem.unit).toUpperCase();
  if (!text(row.snE)) patch.snE = String(importItem.slnoE);
  if (text(licence.regNo) && !text(row.regNo)) patch.regNo = text(licence.regNo);
  if (text(licence.regDate)) patch.regDate = text(licence.regDate);
  if (text(licence.licenseNumber)) patch.licNo = text(licence.licenseNumber);
  if (text(licence.licenseDate)) patch.licDt = text(licence.licenseDate);
  if (licenceTypeOf(licence.licenseType)) patch.licType = licenceTypeOf(licence.licenseType);
  if (exportItem && text(exportItem.itemDesc)) patch.expDesc = text(exportItem.itemDesc).slice(0, 60);
  const sameUnit = !exportItem || !text(exportItem.unit) || !text(expUnit) || same(exportItem.unit, expUnit);
  const rate = exportItem && sameUnit && number(exportItem.qty) > 0 ? number(importItem.qty) / number(exportItem.qty) : 0;
  const qty = qtyAtRate(rate, row.expQty);
  if (qty && (!text(row.qty) || row.qtyAuto)) Object.assign(patch, { qty, qtyRate: rate, qtyAuto: true });
  return patch;
}

/** The import item's quantity left for this row, when the row came from the Licence master; null otherwise. */
export function licenceBalanceOf(row) {
  if (!(number(row && row.licQty) > 0)) return null;
  return Number((number(row.licQty) - number(row.usedQty)).toFixed(5));
}

/** '' or the warning of a Qty more than the import item has left after EagleView's other jobs. */
export function licenceBalanceWarning(row) {
  const left = licenceBalanceOf(row);
  if (left === null || !(number(row.qty) > left)) return '';
  return 'Qty ' + number(row.qty) + ' is more than the ' + Math.max(left, 0) + ' left of this import item (licence ' + number(row.licQty) + ', used ' + number(row.usedQty) + ')';
}
