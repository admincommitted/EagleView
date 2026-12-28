// Checks of the Shipping Bill file against iCAFFE's rules and the ICEGATE field sizes: exporter number by its type,
// containers, packing, re-export, SW control, e-Sanchit documents, wrong dates and too large numbers.
// Run: node tests/sbFileChecks.test.mjs
import assert from 'node:assert/strict';
import { validateIcegateJson } from '../src/utils/customs/icegateValidate.js';
import { validateExportSave } from '../src/utils/customs/exportJobValidate.js';
import { readShippingBill, writeFlat } from '../src/utils/customs/sbFileReader.js';
import { documentsWithoutIrn, goesInTheFile } from '../src/utils/customs/sbDocumentChecks.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};
const baseErrors = new Set(validateIcegateJson('SB', { headerField: {}, master: { sbModel: [{}] } }).errors);
// what the given tables add to the errors / warnings of an empty Shipping Bill
const said = (master, opts, kind = 'errors') =>
  validateIcegateJson('SB', { headerField: {}, master: { sbModel: [{}], ...master } }, opts)[kind].filter(
    (text) => !baseErrors.has(text),
  );
const has = (name, list, text) =>
  check(
    `${name}: ${text}`,
    list.some((line) => line.includes(text)),
    true,
  );
const hasNot = (name, list, text) =>
  check(
    `${name}: not ${text}`,
    list.some((line) => line.includes(text)),
    false,
  );

// exporter number by its type
has('junk GSTIN', said({ sbModel: [{ gstnType: 'GSN', gstnId: 'ZZZZZZZZZZZZZZZ' }] }), 'GSTIN format is wrong');
hasNot('good GSTIN', said({ sbModel: [{ gstnType: 'GSN', gstnId: '07AABCP1234Q1Z5' }] }), 'GSTIN format is wrong');
hasNot('passport', said({ sbModel: [{ gstnType: 'PSP', gstnId: '42600181' }] }), 'GSTIN format is wrong');
const saveErrors = (job) => validateExportSave(job).errors.join(' | ');
check('passport saves', saveErrors({ shipperGstinType: 'PASSPORT', shipperGstin: '42600181' }), '');
check('PAN saves', saveErrors({ shipperGstinType: 'PAN', shipperGstin: 'AABCP1234Q' }), '');
check(
  'wrong PAN',
  saveErrors({ shipperGstinType: 'PAN', shipperGstin: 'AABCP12' }).includes('valid 10-character PAN'),
  true,
);
check('short GSTIN', saveErrors({ shipperGstin: '07ABC' }).includes('15-character GSTIN'), true);
check(
  'class U',
  said({ sbModel: [{ exporterClass: 'U' }] }).some((text) => text.includes('Undertaking / Others is not allowed')),
  true,
);

// SB2 figures
check('comma is a number', saveErrors({ autoField_17: '1,250' }), '');
check('text is not', saveErrors({ autoField_17: '5 BAGS' }), 'Job: Total Loose Pkgs "5 BAGS" is not a number');
has('typed text at filing', said({}, { typedNumbers: { 'Gross Wt.': '12 KG' } }), 'Gross Wt. "12 KG" is not a number');

// containers and packing
const container = { containerNumber: 'CSQU3054383' };
has('container', said({ containerModel: [container] }), 'Container Size is mandatory');
has('container', said({ containerModel: [container] }), 'Seal Type is mandatory');
has('container', said({ containerModel: [container] }, {}, 'warnings'), 'Seal Date is empty');
has('container', said({ containerModel: [{ ...container, sealTypeIndicator: 'BOLT' }] }), 'Seal Type must be');
has(
  'packing',
  said({ packingListModel: [{ packingNumberFrom: '5', packingNumberTo: '2', packingCode: 'BOX' }] }),
  'To is below From',
);
check(
  'packing is right',
  said({ packingListModel: [{ packingNumberFrom: '1', packingNumberTo: '2', packingCode: 'BOX' }] }),
  [],
);

// re-export: declarations always, BE figures only for a manual BE, nothing of these under a DIR row
const item = { invoiceSerialNumber: '1', itemSerialNumberInvoice: '1' };
const be = {
  invoiceSerialNumber: '1',
  itemSerialNumber: '1',
  beSite: 'INDEL4',
  beNo: '1234567',
  beDate: '20260915',
  beQuantityUtilised: '5',
  manualBe: 'N',
};
const reexport = (row, more = {}) =>
  said({ itemModel: [item], reexport: [{ ...be, ...row }], ...more }).filter((text) => text.startsWith('Re-Export'));
check('six declarations', reexport({}).length, 6);
check('manual BE', reexport({ manualBe: 'Y' }).length, 10);
// a BE cleared at nil duty: 0 duty is taken, the other figures of a manual BE are still asked for
const manualBe = {
  manualBe: 'Y',
  beItemDescription: 'NUT',
  beUqc: 'NOS',
  beAssessedValue: '100',
  beDutyPaymentDate: '20260916',
};
check('manual BE at nil duty', reexport({ ...manualBe, beDutyPaid: '0' }).length, 6);
has('manual BE', reexport({ ...manualBe, beDutyPaid: '-5' }), 'BE Duty Paid cannot be less than 0');
hasNot('manual BE', reexport({ ...manualBe, beDutyPaid: '0' }), 'Duty Payment Date');

// cess: the Cess Serial No is needed, the quantity only when the cess is worked out on it; STR: the item code
const cessSaid = (row) =>
  said({ itemModel: [item], cessModel: [{ ...item, srno: 1, ...row }] }).filter((text) => text.startsWith('Cess'));
check('cess without quantity', cessSaid({ cessActCode: '6.9.1' }), []);
has('cess', cessSaid({ quantity: '2' }), 'Cess Serial No');
const strSaid = (row) =>
  said({ itemModel: [item], servTaxRefund: [{ invoiceSerialNumber: '1', itemNo: '1', srNo: 1, ...row }] }).filter(
    (text) => text.startsWith('STR Detail'),
  );
check('STR with its item code', strSaid({ itemCode: 'S101' }), []);
has('STR', strSaid({}), 'Item Code as per STR Directory');
has('STR', strSaid({ itemCode: 'S101', itemNo: '9' }), 'No item with this invoice / item number');
check(
  'MOOWR goods',
  reexport({}, { infoType: [{ invoiceSerialNumber: '1', itemSerialNumber: '1', infoType: 'DIR' }] }),
  [],
);

// SW control, documents
has(
  'SW control',
  said({ itemModel: [item], controlType: [{ ...be, controlTypeCode: 'A' }] }),
  'Start date is mandatory',
);
const documentErrors = said({ supportingDocs: [{ imageReferenceNumber: '2026122100181159' }] });
['Document reference no', 'Issuing party address 1', 'Beneficiary address 1'].forEach((label) =>
  has('document', documentErrors, label),
);

// a document with wrong dates or a long ICEGATE ID; a PDF with no IRN yet is not in the file and is named
const dated = (row, kind) => said({ supportingDocs: [{ imageReferenceNumber: '2026122100181159', ...row }] }, {}, kind);
has('document', dated({ documentIssueDate: '20990101' }), 'Issue date is in the future');
has(
  'document',
  dated({ documentIssueDate: '20261220', documentExpiryDate: '20260101' }),
  'Expiry date is before the issue date',
);
hasNot('document', dated({ documentIssueDate: '20261220', documentExpiryDate: '20270131' }), 'Expiry date');
has('document', dated({ icegateId: 'OTHERUSERIDLONGERTHAN15' }, 'warnings'), 'flat file takes 15');
hasNot('document', dated({ icegateId: 'CCCPL1998' }, 'warnings'), 'flat file takes 15');
const waiting = { docCode: '380000', fileName: 'invoice.pdf' };
const itemsWithDocs = [
  { invSr: 1, itemSr: 2, eSanchitList: JSON.stringify([waiting, { irn: '2026122100181159', docCode: '271000' }]) },
  { invSr: 1, itemSr: 3, additionalData: { eSanchitList: [{ docCode: '331000', drn: 'DRN9', signedOnly: true }] } },
];
const jobWithDocs = { eSanchitList: [{ docCode: '740000' }, { _icegate: { imageReferenceNumber: '' } }] };
check(
  'documents without IRN',
  documentsWithoutIrn(jobWithDocs, itemsWithDocs).map((line) => line.split(' has no IRN')[0]),
  ['Invoice 1 item 2: 380000 invoice.pdf', 'Invoice 1 item 3: 331000 DRN9', 'Whole SB: 740000'],
);
check('documents all with IRN', documentsWithoutIrn({}, [{ eSanchitList: [{ irn: '2026122100181159' }] }]), []);
// the file is built with the same rule: what the check calls "not in the Shipping Bill" is really left out
check(
  'documents the file takes',
  [
    { irn: '2026122100181159', docCode: '380000' },
    { drn: 'DRN9', docCode: '331000' },
    { irn: '  ', drn: 'DRN9' },
    waiting,
    { _icegate: { imageReferenceNumber: '2026122100181159' } },
    null,
  ].map(goesInTheFile),
  [true, false, false, false, true, false],
);
has(
  'document',
  said({}, { schemeParts: { job: jobWithDocs, items: itemsWithDocs, unitCodes: [] } }),
  'NOT in the Shipping Bill',
);

// the CHA No box of the SB Header must be filled: the file would otherwise carry the ICEGATE ID as the CHA
has('CHA', said({}, { chaTyped: '' }), 'CHA No is not chosen');
hasNot('CHA', said({}, { chaTyped: 'AAACC1234ACH001' }), 'CHA No is not chosen');
hasNot('CHA', said({}), 'CHA No is not chosen');

// dates and sizes
has('31 February', said({ ar4Model: [{ ar4Date: '20260231' }] }), '"20260231" is not a valid date');
has('words for a date', said({ licenceModel: [{ registrationDate: 'abc' }] }), '"abc" is not a valid date');
has('too large', said({ sbModel: [{ totalNumberOfPackages: '123456789' }] }), 'too large');
hasNot('largest allowed', said({ sbModel: [{ totalNumberOfPackages: '99999999' }] }), 'too large');
hasNot(
  'SW info quantity as iCAFFE files it',
  said({ infoType: [{ infoMeasure: '12345.678900' }] }, {}, 'warnings'),
  '12 characters',
);

// empty party code / PIN: a filler in the flat file only, gone again when the file is read
const document = {
  invoiceSerialNumber: '1',
  itemSerialNumber: '1',
  imageReferenceNumber: '2026122100181159',
  documentIssuingPartyCode: '',
  documentBeneficiaryPartyNamePin: '110016',
};
const flat = writeFlat({
  headerField: { jobNumber: 1, receiverID: 'INDEL4' },
  master: { sbModel: [{}], itemModel: [item], supportingDocs: [document] },
});
const row = flat
  .split('\r\n')
  .find((line) => line.includes('2026122100181159'))
  .split('\x1d');
check('fillers', [row[11], row[15], row[20], row[24]], ['00', '000000', '00', '110016']);
const back = readShippingBill(flat).items[0].eSanchitList[0]._icegate;
check(
  'read back',
  [back.documentIssuingPartyCode, back.documentIssuingPartyNamePin, back.documentBeneficiaryPartyNamePin],
  ['', '', '110016'],
);

// filed by iCAFFE like this: empty packages on an air job, letters in the AD code, a third party without PIN
const air = { mode: 'Air' };
hasNot('air, no packages', said({}, air), 'Total Packages');
has('air, no packages', said({}, air, 'warnings'), 'Total Packages is empty');
const minus = { sbModel: [{ grossWeight: '-5' }] };
check(
  'air, minus weight',
  validateIcegateJson('SB', { headerField: {}, master: minus }, air).errors.some((t) =>
    t.includes('Gross Weight must'),
  ),
  true,
);
hasNot('sea, no packages', said({}, { mode: 'Sea' }), 'Total Packages');
has('sea, no packages', said({}, { mode: 'Sea' }, 'warnings'), 'Total Packages is empty');
const sea = (master, opts, kind) => said(master, { mode: 'Sea', ...opts }, kind);
const cargoC = { sbModel: [{ natureOfCargo: 'C' }] };
hasNot('cargo C', sea(cargoC), 'containerised');
has('cargo C', sea(cargoC, {}, 'warnings'), 'no container is given');
const oneBox = { ...cargoC, containerModel: [{ containerNumber: 'CSQU3054383' }] };
has('count differs', sea(oneBox, { containersTyped: '3' }, 'warnings'), 'says 3 but 1 are listed');
hasNot('count agrees', sea(oneBox, { containersTyped: '1' }, 'warnings'), 'are listed');
const buyerThird = (more) => ({ invoiceModel: [{ thirdPartyName: 'ABB', thirdPartyAddress1: 'DOCK 73', ...more }] });
hasNot('invoice third party', said(buyerThird()), 'Third party');
has('invoice third party', said(buyerThird(), {}, 'warnings'), 'country code is empty');
has('invoice third party', said(buyerThird({ thirdPartyAddress1: '' })), 'Address 1 is mandatory');
has('invoice third party', said(buyerThird({ thirdPartCountryCode: 'USA' })), 'must be a 2-letter code');
hasNot('indigenous', said({ licenceModel: [{ whetherIndigenousImported: 'N' }] }), 'Ind/Imp must');
has('indigenous', said({ licenceModel: [{ whetherIndigenousImported: 'I' }] }), 'Ind/Imp must');

for (const code of ['0288049', '02403W3', '02902XB'])
  hasNot(code, said({ sbModel: [{ authorizedDealerCode: code }] }), 'AD Code must');
for (const code of ['HDFC001', '02403', '02403W34'])
  has(code, said({ sbModel: [{ authorizedDealerCode: code }] }), 'AD Code must');
hasNot('third party', said({ thirdPartyModel: [{ pin: '' }] }), 'PIN must be');
has('third party', said({ thirdPartyModel: [{ pin: '1234' }] }), 'PIN must be');

// a file read in keeps every table it has
const at = { invoiceSerialNumber: 1, itemSerialNumberInvoice: 1 };
const swAt = { invoiceSerialNumber: 1, itemSerialNumber: 1 };
const line1 = 'EB WELDED SHUNT STRIPS COPPER SHEETS &'; // 38: two spaces were trimmed at its end
const line2 = 'STRIPS OF OTHER COPPER ALLOYS AND PARTS ';
const fullFile = writeFlat(
  {
    headerField: { senderID: 'X', receiverID: 'INDEL4', jobNumber: 7, jobDate: '20261222' },
    master: {
      sbModel: [{ impExpPin: '0', numberOfContainers: 2 }],
      invoiceModel: [{ invoiceSerialNumber: 1 }],
      itemModel: [
        { ...at, schemeCode: '60', rewardItem: 'Y', thirdParty: 'Y', descOfGoods1: line1, descOfGoods2: line2.trim() },
        { ...at, itemSerialNumberInvoice: 2, schemeCode: '19', rewardItem: 'Y', descOfGoods1: 'BOLTS' },
      ],
      thirdPartyModel: [{ ...at, iec: 'AFKFS1951B', exporterName: 'SAHU', city: 'NOIDA', gstnType: 'GSN' }],
      itemAccessModel: [{ ...at, descriptionOfAccessories: 'KEY' }],
      cessModel: [{ ...at, srno: 1, cessActCode: 'C1', quantity: '2' }],
      servTaxRefund: [
        { invoiceSerialNumber: 1, itemNo: 1, srNo: 1, itemCode: 'S101' },
        { invoiceSerialNumber: 1, itemNo: 1, srNo: 2, itemCode: 'S102' },
      ],
      statement: [
        {
          invoiceSerialNumber: 0,
          itemSerialNumber: 0,
          statementSerialNo: 1,
          statementType: 'DEC',
          statementCode: 'DB001',
        },
        {
          invoiceSerialNumber: 1,
          itemSerialNumber: 0,
          statementSerialNo: 2,
          statementType: 'REM',
          statementText: 'FOR THE INVOICE',
        },
      ],
      ar4Model: [{ ...at, ar4Number: 'A4', ar4Date: '20261201', range: 'R1' }],
      jobWorkModel: [{ ...at, srno: 1, beNumber: '123', beDate: '20261101', bePortCode: 'INDEL4', beQtyUsed: '5' }],
      packingListModel: [{ packingNumberFrom: 1, packingNumberTo: 9, packingCode: 'BOX' }],
      rotationModel: [{ rotationDate: '20261220', rotationNumber: 55 }],
      eouModel: [{ ieCodeOfTheEOU: '0288049306', examinationDate: '20261222', sealNo: '.' }],
      constituentFinal: [{ ...swAt, constituentSerialNo: 1, constituentElementName: 'ZINC' }],
      production: [{ ...swAt, productionSerialNo: 1, productionBatchIdentifier: 'B1' }],
      controlType: [{ ...swAt, controlSerialNo: 1, controlTypeCode: 'T1' }],
      reexport: [
        {
          ...swAt,
          serialNo: 1,
          beAssessedValue: '1000.50',
          beSite: 'INDEL4',
          beNo: '9876543',
          beDate: '20260101',
          modvaAvailed: 'N',
        },
      ],
    },
  },
  {},
);
const read = readShippingBill(fullFile);
const [first, second] = read.items;
check('description', first.desc, line1 + '  ' + line2.trim());
check('RoSCTL is not RoDTEP', [first.reward, first.rodtep, second.reward, second.rodtep], ['Y', 'N', 'Y', 'Y']);
check('third party read', [first.tpExpIec, first.tpExpCity, first.tpExpPin], ['AFKFS1951B', 'NOIDA', '']);
check('accessory read', [first.accessory, first.accessoryDesc], ['Y', 'KEY']);
check('AR4 read', [first.ar4No, first.ar4Date, first.ar4Range], ['A4', '2026-12-01', 'R1']);
check('cess read', [first.cess, first.cessRows[0].cessActCode], ['Y', 'C1']);
check(
  'STR read',
  [first.str, first.strRows.map((row) => row.itemCode), second.str],
  ['Y', ['S101', 'S102'], undefined],
);
check(
  'STR table written',
  fullFile.includes('<TABLE>STR') && fullFile.indexOf('<TABLE>STR') < fullFile.indexOf('<TABLE>SW_CONST'),
  true,
);
check(
  'statements of the Shipping Bill and of the invoice are kept with the job',
  read.exportData._statements.map((row) => [
    Number(row.invoiceSerialNumber),
    Number(row.itemSerialNumber),
    row.statementCode || row.statementText,
  ]),
  [
    [0, 0, 'DB001'],
    [1, 0, 'FOR THE INVOICE'],
  ],
);
check(
  'SW rows read',
  [first.constRows[0].name, first.prodRows[0].batch, first.ctrlRows[0].typeCode],
  ['ZINC', 'B1', 'T1'],
);
check(
  're-export read',
  [first.reExport, first.reExports[0].reExpField3, first.reExports[0].reExpField4, first.reExports[0].reExpField21],
  ['Y', '9876543', '2026-01-01', 'N'],
);
check(
  'rows stay with their item',
  [second.reExports, second.cessRows, second.tpExpIec],
  [undefined, undefined, undefined],
);
check(
  'EOU read',
  [read.exportData.eouRows[0].iecCode, read.exportData.eouRows[0].examDate],
  ['0288049306', '2026-12-22'],
);
check('job work read', [read.exportData.jobWorkRows[0].beNo, read.exportData.jobWorkRows[0].port], ['123', 'INDEL4']);
check('packing read', read.exportData.PackingDetails[0].PackingCode, 'BOX');
check('0 is no PIN', read.exportData.shipperPin, undefined);
check('container count read', read.exportData.autoField_20, '2');
check('rotation read', [read.exportData.rotationNo, read.exportData.rotationDate], ['55', '2026-12-20']);

// a rate for 100 units ("Per" of the item): 9000 NOS at 38.23 per 100 are 3440.70 on the item and in the invoice value
const perHundred = readShippingBill(
  writeFlat({
    headerField: { jobNumber: 1, receiverID: 'INDER6' },
    master: {
      sbModel: [{}],
      invoiceModel: [{ invoiceSerialNumber: '1', invoiceNumber: 'X/1', invoiceCurrency: 'EUR' }],
      itemModel: [
        {
          invoiceSerialNumber: '1',
          itemSerialNumberInvoice: '1',
          quantity: '9000',
          unitPrice: '38.23',
          noOfUnit: '100',
        },
        { invoiceSerialNumber: '1', itemSerialNumberInvoice: '2', quantity: '10', unitPrice: '2.5', noOfUnit: '1' },
      ],
    },
  }),
);
check(
  'rate per 100',
  [perHundred.items[0].per, perHundred.items[0].totalFc, perHundred.items[1].totalFc, perHundred.invoices[0].value],
  ['100', '3440.7', '25', '3465.7'],
);

console.log(`sbFileChecks: ${passed} checks passed`);
