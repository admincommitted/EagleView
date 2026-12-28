// SW Info of a Shipping Bill item: the unit of CHR / SQC and DTY / RDT, the rows that may be saved, row tools,
// and what the Shipping Bill file and its checks do with them.
// Run: node --test tests/swInfoRules.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  infoKindOf,
  isLockedBox,
  isStandingRow,
  measureUnitOf,
  swInfoProblems,
  withRowsInserted,
  withoutBlankRows,
} from '../../frontend/src/utils/swInfoRules.js';
import {
  keepTariffUnits,
  measureUnitNote,
  standardQuantityOf,
  tariffUnitMap,
  tariffUnitsOf,
} from '../src/utils/customs/tariffUnits.js';
import { validateIcegateJson } from '../src/utils/customs/icegateValidate.js';
import fs from 'node:fs';
import {
  hasLongCodeList,
  ritcCodesFrom,
  ritcInfoRowOf,
  ritcInfoRows,
} from '../../frontend/src/utils/swInfoRitcRows.js';
import { ritcInfoRowOf as fileRitcRowOf, ritcInfoRows as fileRitcRows } from '../src/utils/customs/swInfoRitcRows.js';

const row = (type, qualifier, code = '', measure = '', unit = '') => ({
  swInfoField1: type,
  swInfoField2: qualifier,
  swInfoField3: code,
  swInfoField4: '',
  swInfoField5: measure,
  swInfoField6: unit,
});
const everyItemRows = () => [
  row('ORC', 'STO', '06'),
  row('ORC', 'DOO', '086'),
  row('ORC', 'EPT', 'NCPTI'),
  row('DTY', 'GCESS', '', '0', 'INR'),
  row('CHR', 'SQC', '', '20', 'NOS'),
  row('DTY', 'RDT', 'RODTEPN', '20', 'NOS'),
];

test('the unit is the tariff unit of the RITC, whatever the item is invoiced in', () => {
  // blouses (62064000) are counted in NOS and sold in PCS; the RoDTEP schedule has no line for them. Pieces are
  // numbers, so the item quantity is the quantity in NOS (2352 PCS -> 2352 NOS, iCAFFE sea job 33461)
  assert.deepEqual(measureUnitOf({ tariffUnit: 'NOS', scheduleUnit: '', itemUnit: 'PCS' }), {
    unit: 'NOS',
    isItemUnit: true,
  });
  assert.deepEqual(measureUnitOf({ tariffUnit: 'PCS', scheduleUnit: '', itemUnit: 'NOS' }), {
    unit: 'PCS',
    isItemUnit: true,
  });
  // a set or a metre is not a number of pieces: that quantity stays with the operator
  assert.deepEqual(measureUnitOf({ tariffUnit: 'NOS', scheduleUnit: '', itemUnit: 'SET' }), {
    unit: 'NOS',
    isItemUnit: false,
  });
  assert.deepEqual(measureUnitOf({ tariffUnit: 'MTR', scheduleUnit: '', itemUnit: 'PCS' }), {
    unit: 'MTR',
    isItemUnit: false,
  });
  assert.deepEqual(measureUnitOf({ tariffUnit: 'NOS', scheduleUnit: '', itemUnit: 'nos' }), {
    unit: 'NOS',
    isItemUnit: true,
  });
  // shoes (64039990): the tariff says PRS, the schedule NOS - the tariff wins, as in iCAFFE
  assert.deepEqual(measureUnitOf({ tariffUnit: 'PRS', scheduleUnit: 'NOS', itemUnit: 'PRS' }), {
    unit: 'PRS',
    isItemUnit: true,
  });
  assert.deepEqual(measureUnitOf({ tariffUnit: 'PRS', scheduleUnit: 'NOS', itemUnit: 'NOS' }), {
    unit: 'PRS',
    isItemUnit: false,
  });
});

test('without a tariff line the schedule unit is used, and without both the item unit', () => {
  assert.deepEqual(measureUnitOf({ tariffUnit: '', scheduleUnit: 'KGS', itemUnit: 'NOS' }), {
    unit: 'KGS',
    isItemUnit: false,
  });
  assert.deepEqual(measureUnitOf({ tariffUnit: '', scheduleUnit: '', itemUnit: 'PCS' }), {
    unit: 'PCS',
    isItemUnit: true,
  });
  assert.deepEqual(measureUnitOf({ tariffUnit: undefined, scheduleUnit: undefined, itemUnit: '' }), {
    unit: '',
    isItemUnit: true,
  });
});

test('complete rows can be saved', () => {
  assert.deepEqual(swInfoProblems(everyItemRows()), []);
  assert.deepEqual(swInfoProblems([...everyItemRows(), row('CTG', 'AAF', 'AVDM001')]), []);
  assert.deepEqual(swInfoProblems([]), []);
  assert.deepEqual(swInfoProblems(null), []);
});

test('a row needs its type and its qualifier', () => {
  assert.deepEqual(swInfoProblems([row('CTG', '')]), [
    'Row 1: choose the Info Type and the Info Qualifier, or remove the row',
  ]);
  assert.deepEqual(swInfoProblems([row('', 'AAF', 'AVDM001')]), [
    'Row 1: choose the Info Type and the Info Qualifier, or remove the row',
  ]);
  const problems = swInfoProblems([...everyItemRows(), row('CTG', '')]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^Row 7:/);
});

test('the rows every item carries need what iCAFFE asks for', () => {
  const said = (changed) => swInfoProblems([changed]).join(' | ');
  assert.match(said(row('CHR', 'SQC', '', '20', '')), /CHR \/ SQC\): give the Info UQC/);
  assert.match(said(row('ORC', 'STO', '')), /state of origin/);
  assert.match(said(row('ORC', 'DOO', '')), /district of origin/);
  assert.match(said(row('ORC', 'EPT', '')), /NCPTI/);
  assert.match(said(row('DTY', 'GCESS', '', '0', '')), /Info UQC \(INR\)/);
  assert.match(said(row('DTY', 'RDT', '', '20', 'NOS')), /RODTEPY or RODTEPN/);
  assert.match(said(row('DTY', 'RDT', 'RODTEPN', '20', '')), /give the Info UQC/);
});

test('a RoDTEP claim needs its quantity, a refusal does not', () => {
  assert.match(swInfoProblems([row('DTY', 'RDT', 'RODTEPY', '', 'KGS')]).join(), /Info MSR - the quantity in KGS/);
  assert.match(swInfoProblems([row('DTY', 'RDT', 'RODTEPY', '0.000000', 'KGS')]).join(), /Info MSR/);
  assert.deepEqual(swInfoProblems([row('DTY', 'RDT', 'RODTEPY', '139.7', 'KGS')]), []);
  assert.deepEqual(swInfoProblems([row('DTY', 'RDT', 'RODTEPN', '', 'KGS')]), []);
});

test('rows are read whichever way their boxes are named', () => {
  assert.equal(infoKindOf({ type: 'chr', qual: 'sqc' }), 'CHR/SQC');
  assert.equal(infoKindOf(row('dty', 'rdt')), 'DTY/RDT');
  assert.equal(isStandingRow({ type: 'ORC', qual: 'STO' }), true);
  assert.equal(isStandingRow(row('CTG', 'AAF')), false);
  assert.match(swInfoProblems([{ type: 'CHR', qual: 'SQC', msr: '5', uqc: '' }]).join(), /Info UQC/);
});

test('rows left empty are dropped, rows with anything in them stay', () => {
  const rows = [row('ORC', 'STO', '06'), { id: 1 }, row('', '', '', '', '5'), { id: 2, swInfoField4: ' ' }];
  assert.deepEqual(withoutBlankRows(rows), [rows[0], rows[2]]);
  assert.deepEqual(withoutBlankRows(undefined), []);
});

test('new rows go in under the chosen row, or at the end', () => {
  const rows = ['a', 'b', 'c'];
  let made = 0;
  const fresh = () => `new${(made += 1)}`;
  assert.deepEqual(withRowsInserted(rows, 0, 2, fresh), ['a', 'new1', 'new2', 'b', 'c']);
  assert.deepEqual(withRowsInserted(rows, 2, 1, fresh), ['a', 'b', 'c', 'new3']);
  assert.deepEqual(withRowsInserted(rows, -1, 1, fresh), ['a', 'b', 'c', 'new4']);
  assert.deepEqual(withRowsInserted(rows, 9, 0, fresh), ['a', 'b', 'c', 'new5']);
  assert.deepEqual(withRowsInserted(null, -1, 1, fresh), ['new6']);
});

// ---- the Shipping Bill file ----
const units = tariffUnitMap([
  { hsnCode: '62064000', uqc: 'nos' },
  { hsnCode: '64039990', uqc: 'PRS' },
  { hsnCode: '99999999', uqc: '' },
]);

test('the Tariff master lines become RITC -> unit', () => {
  assert.equal(units.get('62064000'), 'NOS');
  assert.equal(units.get('64039990'), 'PRS');
  assert.equal(units.has('99999999'), false);
  assert.equal(tariffUnitMap(null).size, 0);
});

test('the SQC row made for an item without one is in the tariff unit', () => {
  assert.deepEqual(standardQuantityOf({ qty: '20', unit: 'NOS', ritc: '62064000' }, units), {
    measure: '20',
    unit: 'NOS',
  });
  // sold in PCS: the unit is the tariff's, and 20 pieces are 20 numbers
  assert.deepEqual(standardQuantityOf({ qty: '20', unit: 'PCS', ritc: '6206 4000' }, units), {
    measure: '20',
    unit: 'NOS',
  });
  // sold in sets: the unit is the tariff's and the quantity is left for the operator
  assert.deepEqual(standardQuantityOf({ qty: '20', unit: 'SET', ritc: '62064000' }, units), {
    measure: '',
    unit: 'NOS',
  });
  // a RITC the master does not know keeps the item's own unit and quantity
  assert.deepEqual(standardQuantityOf({ qty: 5, unit: 'kgs', ritc: '12345678' }, units), { measure: '5', unit: 'KGS' });
  assert.deepEqual(standardQuantityOf({ qty: '', unit: '', ritc: '' }), { measure: '', unit: '' });
});

test('a row in another unit than the tariff is pointed out', () => {
  assert.match(
    measureUnitNote('CHR / SQC', 'PCS', '62064000', units),
    /is in PCS, but the tariff counts RITC 62064000 in NOS/,
  );
  assert.equal(measureUnitNote('CHR / SQC', 'nos', '62064000', units), '');
  assert.equal(measureUnitNote('CHR / SQC', '', '62064000', units), '');
  assert.equal(measureUnitNote('DTY / RDT', 'PCS', '12345678', units), '');
  assert.equal(measureUnitNote('DTY / RDT', 'PCS', '62064000'), '');
});

const item = { invoiceSerialNumber: 1, itemSerialNumberInvoice: 1, ritcCode: '62064000', schemeCode: '19' };
const info = (infoType, infoQualifier, infoCode = '', infoMeasure = '', infouqc = '') => ({
  invoiceSerialNumber: 1,
  itemSerialNumber: 1,
  infoType,
  infoQualifier,
  infoCode,
  infoText: '',
  infoMeasure,
  infouqc,
});
const fileWith = (infoRows) => ({ headerField: {}, master: { sbModel: [{}], itemModel: [item], infoType: infoRows } });
const fileRows = (sqcUnit) => [
  info('ORC', 'STO', '06'),
  info('ORC', 'DOO', '086'),
  info('ORC', 'EPT', 'NCPTI'),
  info('DTY', 'GCESS', '', '0', 'INR'),
  info('CHR', 'SQC', '', '20', sqcUnit),
  info('DTY', 'RDT', 'RODTEPN', '20', sqcUnit),
];

test('the units stay with the built file', () => {
  const file = fileWith([]);
  assert.equal(tariffUnitsOf(file).size, 0);
  assert.equal(keepTariffUnits(file, units), file);
  assert.equal(tariffUnitsOf(file).get('62064000'), 'NOS');
  assert.equal(tariffUnitsOf(null).size, 0);
});

test('the checks warn about SQC / RDT in the item unit instead of the tariff unit', () => {
  const wrong = validateIcegateJson('SB', keepTariffUnits(fileWith(fileRows('PCS')), units));
  const notes = wrong.warnings.filter((line) => line.includes('but the tariff counts'));
  assert.equal(notes.length, 2);
  assert.match(notes[0], /CHR \/ SQC is in PCS/);
  assert.match(notes[1], /DTY \/ RDT is in PCS/);
  const right = validateIcegateJson('SB', keepTariffUnits(fileWith(fileRows('NOS')), units));
  assert.equal(right.warnings.filter((line) => line.includes('but the tariff counts')).length, 0);
  // a file built without the master says nothing
  const unknown = validateIcegateJson('SB', fileWith(fileRows('PCS')));
  assert.equal(unknown.warnings.filter((line) => line.includes('but the tariff counts')).length, 0);
});

test('the checks refuse a SW Info row that is not complete', () => {
  const errorsOf = (extra) =>
    validateIcegateJson('SB', fileWith([...fileRows('NOS'), ...extra])).errors.filter((line) =>
      line.includes('SW Info (inv 1 item 1)'),
    );
  assert.deepEqual(errorsOf([]), []);
  assert.deepEqual(errorsOf([info('CTG', 'AAF', 'AVDM001')]), []);
  assert.match(errorsOf([info('CTG', '')]).join(), /a row has no Info Qualifier/);
  assert.match(errorsOf([info('', 'AAF')]).join(), /a row has no Info Type/);
  const bare = validateIcegateJson(
    'SB',
    fileWith([
      info('CHR', 'SQC', '', '20', ''),
      info('DTY', 'GCESS', '', '0', ''),
      info('ORC', 'EPT', ''),
      info('ORC', 'DOO', ''),
    ]),
  ).errors.join(' | ');
  assert.match(bare, /CHR \/ SQC has no Info UQC/);
  assert.match(bare, /DTY \/ GCESS has no Info UQC/);
  assert.match(bare, /ORC \/ EPT has no Info Code/);
  assert.match(bare, /ORC \/ DOO has no Info Code/);
});

// ---- the row some RITCs carry ----
test('22 RITCs carry a row of their own, the same on the screen and in the file checks', () => {
  assert.deepEqual(ritcInfoRows(), fileRitcRows());
  assert.equal(Object.keys(ritcInfoRows()).length, 22);
  for (const [ritc, row] of Object.entries(ritcInfoRows())) {
    assert.match(ritc, /^\d{8}$/);
    assert.equal(row.length, 3);
    assert.ok(
      row.every((part) => /^[A-Z0-9]+$/.test(part)),
      ritc,
    );
  }
});

test('the row of a RITC', () => {
  assert.deepEqual(ritcInfoRowOf('30049011'), { type: 'CTG', qualifier: 'AAF', code: 'AVDM001', kind: 'CTG/AAF' });
  assert.deepEqual(ritcInfoRowOf('3003 9012'), { type: 'CTG', qualifier: 'AUF', code: 'UNNN001', kind: 'CTG/AUF' });
  assert.deepEqual(ritcInfoRowOf(12119029), { type: 'PNM', qualifier: 'MPX', code: 'MPL1348', kind: 'PNM/MPX' });
  assert.deepEqual(fileRitcRowOf('84195011'), { type: 'CHR', qualifier: 'SMC', code: 'SMC999' });
  assert.equal(ritcInfoRowOf('62064000'), null);
  assert.equal(ritcInfoRowOf(''), null);
  assert.equal(fileRitcRowOf(undefined), null);
});

test('the row of the RITC stays on the item like the rows every item carries', () => {
  const ayurveda = row('CTG', 'AAF', 'AVDM001');
  assert.equal(isStandingRow(ayurveda), false);
  assert.equal(isStandingRow(ayurveda, 'CTG/AAF'), true);
  assert.equal(isStandingRow(ayurveda, 'PNM/MPX'), false);
  assert.equal(isStandingRow(row('CHR', 'SQC'), 'CTG/AAF'), true);
});

test('the checks point out a missing row of the RITC, or one without its code', () => {
  const ayush = { ...item, ritcCode: '30049011' };
  const notesOf = (extra) =>
    validateIcegateJson('SB', {
      headerField: {},
      master: { sbModel: [{}], itemModel: [ayush], infoType: [...fileRows('KGS'), ...extra] },
    }).warnings.filter((line) => line.includes('CTG / AAF'));
  assert.match(notesOf([]).join(), /RITC 30049011 carries SW Info CTG \/ AAF, which is missing/);
  assert.match(notesOf([info('CTG', 'AAF', '')]).join(), /SW Info CTG \/ AAF has no Info Code/);
  assert.deepEqual(notesOf([info('CTG', 'AAF', 'AAKM001')]), []);
  // any other RITC is not asked for it
  assert.equal(
    validateIcegateJson('SB', fileWith(fileRows('NOS'))).warnings.filter((line) => line.includes('carries SW Info'))
      .length,
    0,
  );
});

// ---- iCAFFE's code lists for those rows ----
const listsFile = JSON.parse(
  fs.readFileSync(
    new URL('../../frontend/src/components/ExportEntry/Tabs/ExportItemTabParts/swRitcCodeLists.json', import.meta.url),
    'utf8',
  ),
);

test('every Ayush and plant RITC has its code list, and the starting code is in it', () => {
  for (const [ritc, [type, , startCode]] of Object.entries(ritcInfoRows())) {
    const codes = ritcCodesFrom(listsFile, ritc);
    if (type === 'CHR') {
      assert.equal(hasLongCodeList(ritc), false, ritc);
      assert.deepEqual(codes, [], ritc);
      continue;
    }
    assert.equal(hasLongCodeList(ritc), true, ritc);
    assert.ok(codes.length >= 232, `${ritc}: ${codes.length} codes`);
    assert.ok(
      codes.some(([code]) => code === startCode),
      `${ritc}: ${startCode} is not in its list`,
    );
    assert.ok(
      codes.every(([code, name]) => /^[A-Z0-9]{7}$/.test(code) && name.trim()),
      ritc,
    );
    assert.equal(new Set(codes.map(([code]) => code)).size, codes.length, `${ritc}: a code twice`);
  }
});

test('the lists are the ones read from iCAFFE', () => {
  assert.equal(ritcCodesFrom(listsFile, '30049011').length, 1024);
  assert.equal(ritcCodesFrom(listsFile, '30039012').length, 250);
  assert.equal(ritcCodesFrom(listsFile, '30049013').length, 232);
  assert.equal(ritcCodesFrom(listsFile, '30039014').length, 468);
  assert.deepEqual(ritcCodesFrom(listsFile, '30049011')[0], ['AAKM001', 'Yavanyarka']);
  assert.deepEqual(ritcCodesFrom(listsFile, '30039011')[0], ['AAKN001', 'Yavanyarka']);
});

test('a medicinal plant takes the letters of its part and the number of the plant', () => {
  const seeds = ritcCodesFrom(listsFile, '12119019');
  const leaves = ritcCodesFrom(listsFile, '12119029');
  assert.equal(seeds.length, 1348);
  assert.deepEqual(seeds[0], ['MPS0001', 'Abelia chinensis R.Br.']);
  assert.deepEqual(leaves[0], ['MPL0001', 'Abelia chinensis R.Br.']);
  assert.deepEqual(seeds.at(-1), ['MPS1348', 'OTHER']);
  assert.deepEqual(ritcCodesFrom(listsFile, '12119090').at(-1), ['MPO1348', 'OTHER']);
});

test('no list for any other RITC, or before the file has arrived', () => {
  assert.deepEqual(ritcCodesFrom(listsFile, '62064000'), []);
  assert.deepEqual(ritcCodesFrom(null, '30049011'), []);
  assert.equal(hasLongCodeList('62064000'), false);
  assert.equal(hasLongCodeList(''), false);
});

// ---- the boxes iCAFFE keeps shut ----
test('the boxes of the rows every item carries that are shut', () => {
  const shut = (kindRow, ritcKind) =>
    ['swInfoField1', 'swInfoField2', 'swInfoField3', 'swInfoField4', 'swInfoField5', 'swInfoField6']
      .filter((key) => isLockedBox(kindRow, key, ritcKind))
      .map((key) => key.slice(-1))
      .join('');
  assert.equal(shut(row('ORC', 'STO')), '12456'); // the state is chosen in the code box
  assert.equal(shut(row('ORC', 'DOO')), '12456'); // and so is the district
  assert.equal(shut(row('ORC', 'EPT')), '12456'); // the agreement code stays open
  assert.equal(shut(row('DTY', 'GCESS')), '1234'); // amount and INR stay open
  assert.equal(shut(row('CHR', 'SQC')), '1234'); // quantity and unit stay open
  assert.equal(shut(row('DTY', 'RDT')), '123'); // the code follows the RoDTEP box of the item
  // a row typed by the operator is open everywhere
  assert.equal(shut(row('CTG', 'AAF')), '');
  // the row of the item's RITC keeps its type and qualifier, its code is chosen
  assert.equal(shut(row('CTG', 'AAF'), 'CTG/AAF'), '12');
  assert.equal(shut({}), '');
});

test('an empty state or district row says where to fill it', () => {
  assert.match(swInfoProblems([row('ORC', 'STO', '')]).join(), /choose the state of origin in Info Code/);
  assert.match(swInfoProblems([row('ORC', 'DOO', '')]).join(), /choose the district of origin in Info Code/);
});
