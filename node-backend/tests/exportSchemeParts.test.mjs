// The rows and checks of EOU Detail, Job Work and Rotation of the Export job (a screen file with no imports).
// Run: node tests/exportSchemeParts.test.mjs
import assert from 'node:assert/strict';
import {
  EOU_BOXES,
  IEC_SEARCH_MIN,
  IEC_SEARCH_TOO_SHORT,
  JOB_WORK_BOXES,
  eouRowProblem,
  eouRowsFor,
  eouRowsFromSheet,
  eouSheetRows,
  exporterBranchRows,
  iecPickOf,
  iecSearchRows,
  isEouRowTyped,
  isJobWorkRowTyped,
  isKnownUnit,
  jobWorkRowProblem,
  jobWorkRowsFor,
  jobWorkRowsFromSheet,
  jobWorkSheetRows,
  isExBondJob,
  rodtepFlagFor,
  rodtepItemProblem,
  rotationProblem,
  rowsOf,
  schemeCodeOf,
  schemePartProblems,
  unitCodesOf,
} from '../../frontend/src/utils/exportSchemeParts.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};
const items = [{ invSr: 1, itemSr: 1, jobWorkNotificationNo: '32/97' }, { invSr: 1, itemSr: 2 }, { invSr: 2, itemSr: 1 }];
const eou = { iecCode: 'AAACM1234F', branchSrNo: '2', examDate: '2026-12-09', examinerName: 'R K SHARMA', examinerDesig: 'INSPECTOR', supervisorName: 'S P VERMA', supervisorDesig: 'SUPDT', commissionerate: 'NOIDA', division: 'DIV II', range: 'RANGE 5', sealNo: 'OTS 44', itemValueVerified: 'Y', sample: 'N' };

check('the boxes in iCAFFE order', [EOU_BOXES.map((box) => box.label).join(' | '), JOB_WORK_BOXES.map((box) => box.label).join(' | ')], [
  'IEC Code | Branch Sr No | Examin. Date | Examiner Name | Examiner Designation | Supervisor Name | Supervisor Designation | Commissionerate | Division | Range | Seal No | Item Value Verified | Sample',
  'Notification No | BE Number | BE Date | BE Invoice Sr No. | Actual Invoice | Itm Sr No in Inv | Port | Unit | Quantity | Freight | Insurance',
]);
check('a saved list comes back as it is, or from JSON text', [rowsOf([{ a: 1 }]), rowsOf('[{"a":1}]'), rowsOf('oops'), rowsOf(null)], [[{ a: 1 }], [{ a: 1 }], [], []]);

// ---- EOU Detail
const eouRows = eouRowsFor([{ invSr: 1, itemSr: 2, ...eou }], items);
check('EOU Detail has one row for every item, with what was typed for it', eouRows.map((row) => [row.id, row.invSr, row.itemSr, row.iecCode, row.itemValueVerified, row.sample]), [
  ['eou-1/1', '1', '1', '', 'N', 'N'],
  ['eou-1/2', '1', '2', 'AAACM1234F', 'Y', 'N'],
  ['eou-2/1', '2', '1', '', 'N', 'N'],
]);
check('only a row with something typed counts', eouRows.map(isEouRowTyped), [false, true, false]);
check('a typed row of an item that is gone stays, marked', eouRowsFor('[{"invSr":9,"itemSr":9,"sealNo":"X"}]', items).slice(-1).map((row) => [row.isGone, row.sealNo, eouRowProblem(row)]), [[true, 'X', 'Error while saving data. Please Update Item.']]);
check('a complete EOU row passes', eouRowProblem(eouRows[1]), '');
check('a dot in the two Y / N boxes (a job read from an iCAFFE file) passes, any other letter does not', [eouRowProblem({ ...eou, itemValueVerified: '.', sample: '.' }), eouRowProblem({ ...eou, itemValueVerified: 'X' })], ['', 'Item Value Verified must be Y or N']);
check('Commissionerate is asked for last, after the Y / N boxes, as on iCAFFE', [eouRowProblem({ ...eou, commissionerate: ' ' }), eouRowProblem({ ...eou, commissionerate: '', sample: 'X' }), EOU_BOXES.find((box) => box.key === 'commissionerate').optional], ['Enter Commissionerate.', 'Sample must be Y or N', undefined]);
const eouMessages = ['examDate', 'division', 'range', 'examinerName', 'examinerDesig', 'supervisorName', 'supervisorDesig', 'sealNo', 'iecCode', 'branchSrNo'].map((key) => eouRowProblem({ ...eou, [key]: ' ' }));
check('EOU asks in the order and words of iCAFFE', eouMessages, [
  'Enter Examination Date.', 'Enter Division.', 'Enter Range.', 'Enter Examiner Name.', 'Enter Examining Officer designation.', 'Enter Supervising Officer Name.',
  'Enter Supervising Officer designation.', 'Enter Seal NO.', 'Enter IE Code of the EOU .', 'Enter Branch Sr Number of IE.',
]);
check('with several boxes empty the first one of that order is asked', eouRowProblem({ ...eou, sealNo: '', division: '' }), 'Enter Division.');
check('Item Value Verified and Sample must be Y or N', [eouRowProblem({ ...eou, itemValueVerified: 'X' }), eouRowProblem({ ...eou, sample: '' }), eouRowProblem({ ...eou, sample: 'y' })], ['Item Value Verified must be Y or N', 'Sample must be Y or N', '']);

// ---- F7 on Branch Sr No: the addresses of the job's exporter
const PARTY_LIST = [
  { id: 5, taxId: 'AAACB1111B', name: 'B EXPORTS LTD', isShipper: true, branches: [{ branchSrNo: '2', address1: 'PLOT 9', address2: 'SECTOR 63', city: 'NOIDA', state: 'UP', pinCode: '201301', gstin: '09aaacb1111b1z5' }, { branchSrNo: '1', address1: 'A-1', city: 'DELHI' }, { address1: 'NO SR NO' }] },
  { id: 6, taxId: 'AAACB1111B', name: 'A BUYER ABROAD', isShipper: false, branches: [{ branchSrNo: '9' }] },
];
check('the exporter picked on the job gives its branches, by Sr No', exporterBranchRows(PARTY_LIST, { shipperId: 5 }).map((line) => [line.branchSrNo, line.street1, line.street2, line.city, line.state, line.pin, line.gstin]), [
  ['1', 'A-1', '', 'DELHI', '', '', ''],
  ['2', 'PLOT 9', 'SECTOR 63', 'NOIDA', 'UP', '201301', '09AAACB1111B1Z5'],
]);
check('without a picked exporter the exporter IEC finds it (only an exporter)', exporterBranchRows(PARTY_LIST, { shipperIec: 'aaacb1111b' }).map((line) => line.branchSrNo), ['1', '2']);
check('no exporter on the job, or an unknown one, gives no line', [exporterBranchRows(PARTY_LIST, {}), exporterBranchRows(PARTY_LIST, { shipperId: 99 }), exporterBranchRows(null, { shipperId: 5 })], [[], [], []]);

// ---- EOU from an Excel sheet (iCAFFE's "EOU Excel")
const eouSample = eouSheetRows(eouRowsFor([{ invSr: 1, itemSr: 2, ...eou }], items));
check('the EOU sample has INV NO, ITEM NO and the 13 boxes, a row for every item', [eouSample.length, Object.keys(eouSample[0]).join(' | '), eouSample[1]['IEC Code'], eouSample[1]['Commissionerate']], [
  3,
  'INV NO | ITEM NO | IEC Code | Branch Sr No | Examin. Date | Examiner Name | Examiner Designation | Supervisor Name | Supervisor Designation | Commissionerate | Division | Range | Seal No | Item Value Verified | Sample',
  'AAACM1234F',
  'NOIDA',
]);
const fromSheet = eouRowsFromSheet(
  [
    { 'INV NO': 2, 'ITEM NO': 1, 'IEC Code': 'aaacm1234f', 'Branch Sr No': 'B-3', 'Examin. Date': '09/12/2026', 'Seal No': 'ots 9', 'Item Value Verified': 'yes', Sample: 'no', Commissionerate: 'Noida' },
    { inv: 1, itm: 2, 'Seal No': 'NEW SEAL' },
    { 'INV NO': 7, 'ITEM NO': 7, 'Seal No': 'X' },
    { 'INV NO': 1, 'ITEM NO': 1, Range: 'R'.repeat(25) },
  ],
  [{ invSr: 1, itemSr: 2, ...eou }],
  items,
  (value) => (String(value).includes('/') ? String(value).split('/').reverse().join('-') : String(value)),
);
const row21 = fromSheet.rows.find((row) => row.id === 'eou-2/1');
check('a sheet row fills its item: capitals, digits only in Branch Sr No, the date read, Y / N from yes / no', [row21.iecCode, row21.branchSrNo, row21.examDate, row21.sealNo, row21.itemValueVerified, row21.sample, row21.commissionerate], ['AAACM1234F', '3', '2026-12-09', 'OTS 9', 'Y', 'N', 'NOIDA']);
check('an empty or missing cell leaves the box as it was', [fromSheet.rows.find((row) => row.id === 'eou-1/2').sealNo, fromSheet.rows.find((row) => row.id === 'eou-1/2').examinerName], ['NEW SEAL', 'R K SHARMA']);
check('used / not found / too long are counted; no row is added', [fromSheet.used, fromSheet.notFound, fromSheet.tooLong, fromSheet.rows.length], [3, ['7/7'], ['1/1 Range'], 3]);

// ---- Job Work
const jw = { invSr: 1, itemSr: 1, beNo: '7654321', beDate: '2026-06-15', beInvSr: '1', actualInvoice: 'IMP/1', itemSrInInv: '3', port: '', unit: 'KGS', qty: '', freight: '', insurance: '' };
const jobRows = jobWorkRowsFor([jw, { ...jw, beNo: '7654322' }], items);
check('every item has a Job Work row, an item may have more; Notification No is the item\'s own', jobRows.map((row) => [row.id, row.notificationNo, row.beNo]), [
  ['jw-1/1-1', '32/97', '7654321'],
  ['jw-1/1-2', '32/97', '7654322'],
  ['jw-1/2-1', '', ''],
  ['jw-2/1-1', '', ''],
]);
check('a Job Work row counts once a box other than the notification is typed', jobRows.map(isJobWorkRowTyped), [true, true, false, false]);
check('a complete Job Work row passes; Port, Quantity, Freight and Insurance are not asked for', jobWorkRowProblem(jobRows[0]), '');
const full = { ...jw, notificationNo: '32/97' };
check('Job Work asks in the order and words of iCAFFE', [
  jobWorkRowProblem({ ...full, notificationNo: '' }), jobWorkRowProblem({ ...full, beNo: '0' }), jobWorkRowProblem({ ...full, beDate: '' }), jobWorkRowProblem({ ...full, beInvSr: '' }),
  jobWorkRowProblem({ ...full, actualInvoice: ' ' }), jobWorkRowProblem({ ...full, itemSrInInv: '0' }), jobWorkRowProblem({ ...full, unit: '' }), jobWorkRowProblem({ ...full, unit: 'K1' }),
], ['Enter Notification No.', 'Enter BE No.', 'Enter BE Date.', 'Enter BE Invoice Sr No .', 'Enter Actual Invoice No.', 'Enter Itm Sr No in Inv.', 'Enter valid Unit Code', 'Enter valid Unit Code']);

// ---- Rotation
check('Rotation No and its date go together', [rotationProblem({}), rotationProblem({ rotationNo: '44', rotationDate: '2026-12-11' }), rotationProblem({ rotationNo: '44' }), rotationProblem({ rotationDate: '2026-12-11' })], [
  '', '', 'Please Enter Rotation Date with Rotation No', 'Please Enter Rotation No with Rotation Date',
]);

// ---- the whole job
check('a job without these parts has no problem; untouched rows are not checked', schemePartProblems({ eouRows: eouRowsFor([], items), jobWorkRows: JSON.stringify(jobWorkRowsFor([], items)) }), []);
check('each problem is said with its place', schemePartProblems({ rotationNo: '5', eouRows: [{ invSr: 1, itemSr: 2, ...eou, range: '' }], jobWorkRows: [{ ...full, invSr: 2, itemSr: 1, beDate: '' }] }), [
  'Other Details: Please Enter Rotation Date with Rotation No',
  'EOU Detail, Inv 1 Item 2: Enter Range.',
  'Job Work, Inv 2 Item 1: Enter BE Date.',
]);

// ---- the IEC search of the EOU row (F7)
const parties = [
  { id: 1, name: 'B EXPORTS LTD', taxId: 'aaacb1111b', isShipper: true, branches: [{ branchSrNo: '2' }, { branchSrNo: '1' }] },
  { id: 2, name: 'A GARMENTS', taxId: 'AAACA0000A', branches: [] },
  { id: 3, name: 'A FOREIGN BUYER', taxId: 'AAZZ99', isShipper: false },
  { id: 4, name: 'NO IEC LTD', isShipper: true },
];
const lines = (text, limit) => iecSearchRows(parties, text, limit).rows.map((row) => [row.branchSrNo, row.iecCode, row.name].join(' | '));
check('iCAFFE wants two characters before it searches', [IEC_SEARCH_MIN, IEC_SEARCH_TOO_SHORT, lines(''), lines('A'), lines(' a ')], [2, 'Enter First 2 digits for IEC Code', [], [], []]);
check('exporters whose IEC begins with the text, a line for every branch, in IEC then branch order', lines('aa'), [' | AAACA0000A | A GARMENTS', '1 | AAACB1111B | B EXPORTS LTD', '2 | AAACB1111B | B EXPORTS LTD']);
check('the IEC must begin with the text, not just hold it; a party that is not an exporter is left out', [lines('ACB'), lines('AAZZ'), lines('AAACB1111B').length], [[], [], 2]);
check('a long list is cut and says so', [iecSearchRows(parties, 'AA', 2).rows.length, iecSearchRows(parties, 'AA', 2).isMore, iecSearchRows(parties, 'AA').isMore, iecSearchRows(null, 'AA')], [2, true, false, { rows: [], isMore: false }]);
check('a picked line gives the IEC and its branch; a line without a branch leaves Branch Sr No alone', [iecPickOf({ iecCode: 'AAACB1111B', branchSrNo: '02' }), iecPickOf({ iecCode: 'AAACA0000A', branchSrNo: '' })], [
  { iecCode: 'AAACB1111B', branchSrNo: '02' },
  { iecCode: 'AAACA0000A' },
]);

// ---- Job Work from an Excel sheet
const sheetNames = ['INV NO', 'ITEM NO', 'Notification No', 'BE Number', 'BE Date', 'BE Invoice Sr No', 'Actual Invoice', 'Itm Sr No in Inv', 'Port', 'Unit', 'Quantity', 'Freight', 'Insurance'];
const sample = jobWorkSheetRows(jobWorkRowsFor([jw], items));
check('the sample sheet has a row for every row of the tab, under the names of its boxes', [Object.keys(sample[0]), sample.map((row) => [row['INV NO'], row['ITEM NO'], row['Notification No'], row['BE Number']].join(' '))], [
  sheetNames,
  ['1 1 32/97 7654321', '1 2  ', '2 1  '],
]);
const asDate = (value) => (value === 46188 ? '2026-06-15' : String(value));
const read = jobWorkRowsFromSheet([
  { 'INV NO': 1, 'ITEM NO': 2, 'Notification No': '50/2000', 'BE Number': 1234567, 'BE Date': 46188, 'BE Invoice Sr No': 1, 'Actual Invoice': 'imp/7', 'Itm Sr No in Inv': 2, Port: 'innsa1', Unit: 'kgs', Quantity: 10.5 },
  { 'Inv Sr No.': 1, 'Itm Sr No.': 2, 'be number': '12345678', 'BE DATE': '2026-06-16', Unit: 'NOS' },
  { 'INV NO': 2, 'ITEM NO': 1, 'BE Number': '', Port: 'INDEL4' },
  { 'INV NO': 9, 'ITEM NO': 1, 'BE Number': 5 },
  { 'ITEM NO': 1, 'BE Number': 5 },
], [{ ...jw, port: 'INBOM1' }], items, asDate);
check('a sheet row goes to its item; a second one for the same item adds a row; an empty cell leaves the box', read.rows.map((row) => [row.invSr + '/' + row.itemSr, row.notificationNo, row.beNo, row.beDate, row.actualInvoice, row.port, row.unit, row.qty].join(' | ')), [
  '1/1 | 32/97 | 7654321 | 2026-06-15 | IMP/1 | INBOM1 | KGS | ',
  '1/2 | 50/2000 | 1234567 | 2026-06-15 | IMP/7 | INNSA1 | KGS | 10.5',
  '1/2 | 50/2000 | 12345678 | 2026-06-16 |  |  | NOS | ',
  '2/1 |  |  |  |  | INDEL4 |  | ',
]);
check('it says what it did: rows used and added, items not found, values too long, the notification of an item', [read.used, read.added, read.notFound, read.tooLong, read.notifications], [3, 1, ['9/1', '?/1'], ['1/2 BE Number'], { '1/2': '50/2000' }]);
const again = jobWorkRowsFromSheet(jobWorkSheetRows(read.rows), read.rows, items);
check('the sample filled and read back changes nothing and adds no row', [again.added, again.used, again.rows.map((row) => row.beNo)], [0, 4, read.rows.map((row) => row.beNo)]);
check('rows read from a sheet are checked like typed ones', read.rows.map(jobWorkRowProblem), ['', '', 'Enter BE Invoice Sr No .', 'Enter Notification No.']);

// ---- the Unit of a Job Work row and the UQC master
const codes = unitCodesOf([{ uqcCode: 'KGS', description: 'KILOGRAMS' }, { uqcCode: 'nos' }, { uqcCode: 'MTR', isActive: false }, { code: 'LTR' }, null, {}]);
check('the unit codes of the master that are in use, upper-case', [[...codes].sort(), [...unitCodesOf(null)], [...unitCodesOf('oops')]], [['KGS', 'LTR', 'NOS'], [], []]);
check('with the master a unit must be one of its codes', ['KGS', 'kgs', ' nos ', 'MTR', 'KGM', 'XX', ''].map((unit) => isKnownUnit(unit, codes)), [true, true, true, false, false, false, false]);
check('without the master two or three letters pass, so a job is not stopped because the master could not be read', ['KGM', 'XX', 'K1', 'KILO', ''].map((unit) => [isKnownUnit(unit), isKnownUnit(unit, new Set()), isKnownUnit(unit, [])].join()), [
  'true,true,true', 'true,true,true', 'false,false,false', 'false,false,false', 'false,false,false',
]);
check('a Job Work row with a unit the master does not have is stopped in the words of iCAFFE', [jobWorkRowProblem({ ...full, unit: 'KGM' }, codes), jobWorkRowProblem({ ...full, unit: 'kgs' }, codes), jobWorkRowProblem({ ...full, unit: 'KGM' })], [
  'Enter valid Unit Code', '', '',
]);
const mixed = {
  eouRows: [{ invSr: 7, itemSr: 7, sealNo: 'S 1' }],
  jobWorkRows: [{ ...jw, notificationNo: '' }, { ...jw, invSr: 1, itemSr: 2, notificationNo: '50/2000', unit: 'KGM' }, { ...jw, invSr: 7, itemSr: 7, notificationNo: '9/99' }],
};
check('with the items of the job the rows are the ones the tab shows: the item\'s own notification, a typed row of an item that is gone', schemePartProblems(mixed, { items, unitCodes: codes }), [
  'EOU Detail, Inv 7 Item 7: Error while saving data. Please Update Item.',
  'Job Work, Inv 1 Item 2: Enter valid Unit Code',
  'Job Work, Inv 7 Item 7: Error while saving data. Please Update Item.',
]);
check('without the items each saved row is checked as it is', schemePartProblems(mixed, { unitCodes: codes }), [
  'EOU Detail, Inv 7 Item 7: Enter Examination Date.',
  'Job Work, Inv 1 Item 1: Enter Notification No.',
  'Job Work, Inv 1 Item 2: Enter valid Unit Code',
]);
check('a job with no such rows has nothing to say, with or without the masters', [schemePartProblems({}, { items, unitCodes: codes }), schemePartProblems({ eouRows: '[]', jobWorkRows: null }, { items: [] }), schemePartProblems(null)], [[], [], []]);

// ---- RoDTEP and the scheme codes of an Ex-Bond job (iCAFFE ExpItem.js)
const exBond = { exBondJob: 'Y' };
check('the scheme code is read from the box as the screen fills it', ['19 - DRAWBACK', '00', ' 60-X', ''].map(schemeCodeOf), ['19', '00', '60', '']);
check('Ex-Bond Job is read from the screen and from the database', [{ exBondJob: 'Y' }, { exBondJob: true }, { exBondJob: 'N' }, { exBondJob: false }, {}, null].map(isExBondJob), [true, true, false, false, false, false]);
check('an item of a normal job may claim RoDTEP under scheme 19, 00 and 03', [
  rodtepItemProblem({ scheme: '19 - DRAWBACK', rodtep: 'Y' }, {}),
  rodtepItemProblem({ scheme: '00', rodtep: 'Y' }, {}),
  rodtepItemProblem({ scheme: '03', rodtep: 'Y' }, { exBondJob: 'N' }),
], ['', '', '']);
check('scheme 60, 61, 64, 65, 98 and 99 never claim RoDTEP', ['60', '61', '64', '65', '98', '99'].map((code) => rodtepItemProblem({ scheme: code + ' - X', rodtep: 'Y' }, {})),
  ['60', '61', '64', '65', '98', '99'].map((code) => 'RoDTEP is not applicable for scheme ' + code + ' (60, 61, 64, 65, 98, 99). Set RoDTEP to N.'));
check('with RoDTEP N those schemes are fine', rodtepItemProblem({ scheme: '98', rodtep: 'N' }, {}), '');
check('an Ex-Bond job takes only scheme 00, 98 and 99, and no RoDTEP', [
  rodtepItemProblem({ scheme: '19 - DRAWBACK', rodtep: 'N' }, exBond),
  rodtepItemProblem({ scheme: '00', rodtep: 'Y' }, exBond),
  rodtepItemProblem({ scheme: '99', rodtep: 'N' }, { exBondJob: true }),
  rodtepItemProblem({ scheme: '', rodtep: 'N' }, exBond),
], ['Only scheme code 00, 98 and 99 apply to an Ex-Bond job.', 'RoDTEP does not apply to an Ex-Bond job. Set RoDTEP to N.', '', '']);
const schedule = [{ tariffItem: '61091000' }, { tariffItem: '8307.10.00' }];
check('a changed RITC or scheme sets the flag as iCAFFE does', [
  rodtepFlagFor({ scheme: '19 - DRAWBACK', ritc: '61091000' }, {}, schedule),
  rodtepFlagFor({ scheme: '00', ritc: '83071000' }, {}, schedule),
  rodtepFlagFor({ scheme: '19', ritc: '99999999' }, {}, schedule),
  rodtepFlagFor({ scheme: '98', ritc: '61091000' }, {}, schedule),
  rodtepFlagFor({ scheme: '00', ritc: '61091000' }, exBond, schedule),
], ['Y', 'Y', 'N', 'N', 'N']);
check('and leaves it alone while the boxes are not filled or the schedule is not read', [
  rodtepFlagFor({ scheme: '1', ritc: '61091000' }, {}, schedule),
  rodtepFlagFor({ scheme: '19', ritc: '6109' }, {}, schedule),
  rodtepFlagFor({ scheme: '19', ritc: '61091000' }, {}, []),
  rodtepFlagFor({ scheme: '19', ritc: '61091000' }, {}, undefined),
], ['', '', '', '']);
check('Validate Job names each item that breaks the rule', schemePartProblems(exBond, { items: [
  { invSr: 1, itemSr: 1, scheme: '00', rodtep: 'N' },
  { invSr: 1, itemSr: 2, scheme: '19 - DRAWBACK', rodtep: 'Y' },
  { invSr: 2, itemSr: 1, scheme: '98', rodtep: 'Y' },
] }), [
  'Items, Inv 1 Item 2: Only scheme code 00, 98 and 99 apply to an Ex-Bond job.',
  'Items, Inv 2 Item 1: RoDTEP does not apply to an Ex-Bond job. Set RoDTEP to N.',
]);

console.log('Export scheme parts: ' + passed + ' checks pass');
