// Checks of the Bill of Entry file against the files iCAFFE made for filed BEs: the item text in the flat file,
// ex-bond rows, what a file read in keeps, and what only warns.
// Run: node tests/beFileChecks.test.mjs
import assert from 'node:assert/strict';
import { writeBeFlat } from '../src/utils/customs/beFlatFile.js';
import { parseFlatFileToBE } from '../src/utils/customs/ErpFileParser.js';
import { validateIcegateJson } from '../src/utils/customs/icegateValidate.js';
import { validateImportSave } from '../src/utils/customs/importJobValidate.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};
const GS = '\x1d';
const rowOf = (text, table) =>
  text
    .split('<TABLE>' + table + '\r\n')[1]
    .split('\r\n')[0]
    .split(GS);

// the item text: 60 raw characters a line, the space at the split stays
const line1 = 'LINEAR DRIVE KA00183 (40001263) (MACHINERY PARTS) FOR LINES ';
const item = { itemDescription1: line1.trim(), itemDescription2: 'TWO', brandName: 'ABB', model: 'M1' };
Object.defineProperty(item, 'rawDescriptions', { value: [line1, 'TWO'] });
const be = (beType, rows) => ({
  headerField: { senderID: 'X', receiverID: 'INDEL4', jobNumber: 7, jobDate: '20261222' },
  master: { beModel: [{ beType }], itemsModel: rows },
});
const home = rowOf(writeBeFlat(be('H', [item])), 'ITEMS');
check('description split', [home[11], home[12]], [line1, 'TWO']);
const changed = { ...item, itemDescription1: 'CHANGED' };
Object.defineProperty(changed, 'rawDescriptions', { value: [line1, 'TWO'] });
check('a changed description wins', rowOf(writeBeFlat(be('H', [changed])), 'ITEMS')[11], 'CHANGED');
check('nothing extra in the JSON', JSON.stringify(item).includes('rawDescriptions'), false);
const exBond = rowOf(writeBeFlat(be('X', [item])), 'ITEMS');
check('ex-bond flat file does not name the goods', [exBond[11], exBond[12], exBond.includes('ABB')], ['', '', false]);

// a file read in
const file = writeBeFlat({
  headerField: { senderID: 'X', receiverID: 'INDEL4', jobNumber: 7, jobDate: '20261222' },
  master: {
    beModel: [{ beType: 'H', pin: '0' }],
    exchangeModel: [
      {
        currencyCode: 'THB',
        standardCurrency: 'N',
        unitInRs: '1.00',
        rate: '2.7000',
        banknamefornonstandardcurrency: 'SBI',
        certificateNumber: 'C1',
        certificateDate: '20261221',
      },
      { currencyCode: 'USD', standardCurrency: 'Y', unitInRs: '1.00', rate: '93.2000' },
    ],
    invoiceModel: [{ invoiceSerialNumber: '1' }],
    itemsModel: [{ invoiceSerialNumber: '1', itemSerialNumber: '1', bcdNotificationSrNo: '5D(a)' }],
  },
});
const read = parseFlatFileToBE(file);
const [baht, dollar] = read.exchangeRates;
check('0 is no PIN', read.jobData.autoField_10 || '', '');
check('bank rate', [baht.standardCurrency, baht.bankName, baht.certificateNo], ['N', 'SBI', 'C1']);
check('notified rate', dollar.standardCurrency, undefined);

// filed by iCAFFE like this: warnings, not errors
const said = (master, kind) => validateIcegateJson('BE', { headerField: {}, master })[kind];
const has = (list, text) => list.some((line) => line.includes(text));
const empty = { beModel: [{ beType: 'H' }] };
for (const text of ['PIN is empty', 'City is empty']) {
  check(text, has(said(empty, 'warnings'), text), true);
  check(`${text}: no error`, has(said(empty, 'errors'), text), false);
}
check('wrong PIN', has(said({ beModel: [{ pin: '1234' }] }, 'errors'), 'PIN must be 6 digits'), true);
const maker = (more) => ({ beModel: [{}], itemsModel: [{ itemManufacturerAddress1: 'STREET 1', ...more }] });
check('maker without city', has(said(maker({}), 'warnings'), 'Manufacturer city is empty'), true);
check('maker without city: no error', has(said(maker({}), 'errors'), 'Manufacturer'), false);
check('maker country', has(said(maker({ itemManufacturerCntry: 'CHINA' }), 'errors'), 'must be a 2-letter code'), true);

// sea BEs at an ICD: a truck number as container, an inward date before the IGM and an invoice newer than the job
const kept = validateImportSave({
  igmDate: '2026-07-18',
  inwardDate: '2026-07-17',
  containers: [{ containerNo: 'RJ11GD4773' }, { containerNo: 'TRHU6547946' }],
});
for (const text of ['RJ11GD4773', 'before the IGM date']) {
  check(`save: ${text}`, has(kept.warnings, text), true);
  check(`save: ${text} is no error`, has(kept.errors, text), false);
}
check('a real container number says nothing', has([...kept.warnings, ...kept.errors], 'TRHU6547946'), false);
const dated = (invoiceDate) => ({
  headerField: { jobDate: '20260702' },
  master: {
    beModel: [{ beType: 'H' }],
    invoiceModel: [{ invoiceDate }],
    igmsModel: [{ igmDate: '20260718', inwardDate: '20260717' }],
  },
});
const newer = validateIcegateJson('BE', dated('20260708'));
for (const text of ['after the job date', 'before the IGM date']) {
  check(`file: ${text}`, has(newer.warnings, text), true);
  check(`file: ${text} is no error`, has(newer.errors, text), false);
}
check(
  'an invoice of the future',
  has(validateIcegateJson('BE', dated('20990101')).errors, 'cannot be a future date'),
  true,
);

console.log(`beFileChecks: ${passed} checks passed`);
