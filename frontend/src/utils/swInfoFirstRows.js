// The SW Info rows an item starts with when it is put on the job without passing through the item form (AI Read
// Documents): the same six rows the form makes for every item - ORC/STO, ORC/DOO, ORC/EPT, DTY/GCESS, CHR/SQC and
// DTY/RDT - with the same values, so the form finds nothing to change when the item is opened. Without them the
// Shipping Bill of an item that claims RoDTEP is refused (the claim is the row DTY / RDT / RODTEPY). DTY/RDT is left
// out where the form leaves it out: "RoDTEP: no" is not said for a tariff line customs takes no RoDTEP row for.
import { measureUnitOf } from './swInfoRules.js';
import { showsRodtepRow } from './rodtepDue.js';

const text = (value) => String(value ?? '').trim();
const capitals = (value) => text(value).toUpperCase();

// places whose name on invoices is not the name of the district in the list of Customs
const DISTRICT_NAMES = { GURGAON: 'GURUGRAM', MEWAT: 'NUH', BANGALORE: 'BENGALURU', ALLAHABAD: 'PRAYAGRAJ' };

/**
 * The code of the district the papers name, out of the districts of the state ([[code, name]]): the district read,
 * or one that is written in the address. '' when none is named - the operator then chooses it, nothing is guessed.
 */
export function districtCodeFor(districts, ...papers) {
  const list = Array.isArray(districts) ? districts : [];
  const written = ` ${papers.map(capitals).join(' ').replace(/[^A-Z]+/g, ' ')} `;
  const named = Object.entries(DISTRICT_NAMES).reduce((all, [old, now]) => all.replace(` ${old} `, ` ${old} ${now} `), written);
  // the longest name first, so that "IMPHAL WEST" is not taken for another district that is one of its words
  const found = [...list].sort((one, other) => other[1].length - one[1].length).find(([, name]) => named.includes(` ${capitals(name)} `));
  return found ? String(found[0]) : '';
}

/**
 * The district of origin for the items of a read shipment, out of the districts of the state ([[code, name]]): the
 * one set on the exporter's branch in the Party Master; else the district the AI read on the papers or worked out
 * from the exporter's address - a suggestion the Read window asks the operator to check. Words of the address are
 * no longer matched here: "New Delhi" in an address is the city, not the district.
 * { code, name, from }: from is 'branch', 'read' or '' (none - the operator chooses it).
 */
export function districtOfOrigin({ districts, branchDistrictCode, readDistrict }) {
  const list = Array.isArray(districts) ? districts : [];
  const named = (code) => {
    const found = code ? list.find(([district]) => String(district) === String(code)) : null;
    return found ? { code: String(found[0]), name: String(found[1]) } : null;
  };
  const ofBranch = named(text(branchDistrictCode));
  if (ofBranch) return { ...ofBranch, from: 'branch' };
  const ofRead = named(districtCodeFor(list, readDistrict));
  return ofRead ? { ...ofRead, from: 'read' } : { code: '', name: '', from: '' };
}

const row = (id, type, qual, code, msr, uqc) => ({
  id, type, qual, code, msr, uqc,
  swInfoField1: type, swInfoField2: qual, swInfoField3: code, swInfoField4: '', swInfoField5: msr, swInfoField6: uqc,
});

/**
 * The six rows of a new item. The quantity of CHR/SQC and DTY/RDT is in the unit the customs tariff counts the RITC
 * in (the RoDTEP schedule's unit when the Tariff master has no line); it is filled only when the item is in that
 * unit (pieces count as numbers: PCS for NOS), otherwise it stays empty for the operator - 11 NOS are not 11 KGS.
 * One case more: the unit is KGS and the papers gave the item's own net weight (item.netWeightKg, from the packing
 * list) - that weight is the quantity.
 * rodtep: { ended, listed } as utils/rodtepDue.js gives them - the row DTY/RDT of an item that does not claim RoDTEP
 * is then made only while customs wants it said; without it the six rows are made as before.
 */
export function firstSwInfoRows({ item, stateCode, districtCode, tariffUnit, scheduleUnit, firstId = Date.now(), rodtep = {} }) {
  const measure = measureUnitOf({ tariffUnit, scheduleUnit, itemUnit: item?.unit });
  const weight = parseFloat(text(item?.netWeightKg)) || 0;
  const byWeight = measure.unit === 'KGS' && weight > 0 ? String(weight) : '';
  const quantity = measure.isItemUnit ? text(item?.qty) : byWeight;
  const claim = /^Y/i.test(text(item?.rodtep)) ? 'RODTEPY' : 'RODTEPN';
  const rows = [
    row(firstId, 'ORC', 'STO', text(stateCode), '', ''),
    row(firstId + 1, 'ORC', 'DOO', text(districtCode), '', ''),
    row(firstId + 2, 'ORC', 'EPT', 'NCPTI', '', ''),
    row(firstId + 3, 'DTY', 'GCESS', '', '0', 'INR'),
    row(firstId + 4, 'CHR', 'SQC', '', quantity, measure.unit),
  ];
  if (showsRodtepRow({ claims: claim === 'RODTEPY', ended: rodtep.ended, listed: rodtep.listed, ritc: item?.ritc })) {
    rows.push(row(firstId + 5, 'DTY', 'RDT', claim, quantity, measure.unit));
  }
  return rows;
}
