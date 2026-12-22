// The unit lists of Customs and GST and the UQC master held against them (src/utils/customs/uqcLists.js).
// Run: node tests/uqcLists.test.mjs
import assert from 'node:assert/strict';
import { CUSTOMS_UNITS, GST_UNITS, uqcMasterReport } from '../src/utils/customs/uqcLists.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};
const codesOf = (units) => units.map((unit) => unit.code).join(' ');
const rowsOf = (codes, extra = {}) =>
  codes.split(' ').map((uqcCode) => ({ uqcCode, description: 'UNIT ' + uqcCode, isActive: 1, ...extra }));

// ---- the lists themselves
const isWellMade = (list) =>
  list.every(
    ([code, description]) => /^[A-Z]{3}$/.test(code) && description === description.trim().toUpperCase() && description,
  );
const repeatsIn = (list) => list.map(([code]) => code).filter((code, index, all) => all.indexOf(code) !== index);
check('Customs takes 37 units (MBT since 2021), the GST lists have 47', [CUSTOMS_UNITS.length, GST_UNITS.length], [37, 47]);
check(
  'every code is three letters with a description, and none is in a list twice',
  [isWellMade(CUSTOMS_UNITS), isWellMade(GST_UNITS), repeatsIn(CUSTOMS_UNITS), repeatsIn(GST_UNITS)],
  [true, true, [], []],
);
check(
  'a unit in both lists is described the same way in both',
  CUSTOMS_UNITS.filter(([code, description]) =>
    GST_UNITS.some(([other, text]) => other === code && text !== description),
  ),
  [],
);

// ---- the master of the old local copy (2-Dec-2026): 61 units
const OLD_MASTER =
  'BAG BKL BTL BUN CBM CCM CEN CGM CKM CMS CMT CRT CTM CTN DOZ DRM FTS GGK GIF GMS GRS GYD HKS INC KGA KGS KLR KME KWH LBS LTR MGM MGS MLT MMT MTR MTS MWH NOS OZA PAC PCS PRS QTL ROL SET SQF SQI SQM SQY TBS TGM THD THS TKW TON TUB UG UNT VLS YDS';
const old = uqcMasterReport(rowsOf(OLD_MASTER));
check(
  'of the Customs units it lacks only MBT, and nine of the GST ones',
  [old.total, old.inUse, codesOf(old.missingCustoms), codesOf(old.missingGst)],
  [61, 61, 'MBT', 'BAL BDL BOU BOX CAN GGR MLS OTH UGS'],
);
check(
  'those ten are what would be added, each with its description',
  old.toAdd.map((unit) => unit.code + ' ' + unit.description),
  [
    'MBT METRIC MILLION BRITISH THERMAL UNIT',
    'BAL BALE',
    'BDL BUNDLES',
    'BOU BILLION OF UNITS',
    'BOX BOX',
    'CAN CANS',
    'GGR GREAT GROSS',
    'MLS MILLILITRES',
    'OTH OTHERS',
    'UGS US GALLONS',
  ],
);
check(
  'what the master has beyond the lists is only shown',
  codesOf(old.notInLists),
  'CEN CGM CKM CMT CRT MGM MMT MWH OZA THS UG',
);

// ---- other masters
const empty = uqcMasterReport([]);
check(
  'an empty master lacks everything; a unit of both lists is added once, Customs first',
  [
    empty.total,
    empty.missingCustoms.length,
    empty.missingGst.length,
    empty.toAdd.length,
    codesOf(empty.toAdd.slice(0, 3)),
    new Set(empty.toAdd.map((unit) => unit.code)).size,
  ],
  [0, 37, 47, 60, 'CBM CCM CMS', 60],
);
const loose = uqcMasterReport([
  { uqcCode: ' kgs ', description: 'Kilograms' },
  { uqcCode: 'NOS', isActive: false },
  { uqcCode: 'nos', isActive: 0 },
  { uqcCode: 'XYZ', description: ' my unit ', isActive: '0' },
  { uqcCode: '' },
  null,
]);
check(
  'codes are read without their case and spaces; a row without a code is not a unit',
  [loose.total, loose.inUse, loose.missingCustoms.some((unit) => unit.code === 'KGS' || unit.code === 'NOS')],
  [4, 1, false],
);
check(
  'a list unit that is switched off is said, not added; a code there twice is said',
  [loose.switchedOff, loose.repeated, loose.toAdd.some((unit) => unit.code === 'NOS')],
  [['NOS'], ['NOS'], false],
);
check('a unit of neither list is shown with its description', loose.notInLists, [
  { code: 'XYZ', description: 'my unit' },
]);
check(
  'something that is not a list of rows is an empty master',
  [uqcMasterReport(null).total, uqcMasterReport('rows').toAdd.length],
  [0, 60],
);
const full = uqcMasterReport(rowsOf(OLD_MASTER + ' MBT BAL BDL BOU BOX CAN GGR MLS OTH UGS'));
check('with the ten added nothing is left to add', [full.total, full.toAdd, full.missingGst], [71, [], []]);

console.log('UQC lists: ' + passed + ' checks pass');
