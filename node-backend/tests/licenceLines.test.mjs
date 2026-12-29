// Scheme > License: the licence search lines and what they fill (a screen file with no imports).
// Run: node tests/licenceLines.test.mjs
import assert from 'node:assert/strict';
import {
  earlierLicenceLine,
  licenceLinePatch,
  licenceBalanceOf,
  licenceBalanceWarning,
  licenceQtyRate,
  licenceTypeOf,
  masterImportItemOf,
  masterLicenceOf,
  masterLicencePatch,
  qtyAtRate,
  licenceSearchRows,
  nextLicenceRow,
  pickedLicencePatch,
  withInsertedLicenceRows,
  withLicenceRowForItem,
} from '../../frontend/src/components/ExportEntry/Tabs/Schemes/licenceLines.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};

// newest first, as the server sends them
const history = [
  { regNo: 'R100', regDate: '2026-03-01', snE: '1', snC: '2', uqc: 'kgs', impDesc: 'COTTON YARN', expDesc: 'T SHIRTS', indImp: 'M', licNo: '0512345678', licDt: '2026-02-20', licType: 'deec', jobNo: 'E/120', qty: '45', expQty: '200', expUnit: 'PCS' },
  { regNo: 'R100', regDate: '2026-03-01', snE: '2', snC: '2', uqc: 'KGS', impDesc: 'COTTON YARN OLD', expDesc: 'SHORTS', indImp: 'M', licNo: '0512345678', licDt: '2026-02-20', licType: 'DEEC', jobNo: 'E/100' },
  { regNo: 'r100', regDate: '2026-03-01', snE: '1', snC: '1', uqc: 'NOS', impDesc: 'BUTTONS', indImp: 'I', licNo: '0512345678', licDt: '2026-02-20', licType: 'DEEC', jobNo: 'E/90' },
  { regNo: 'R200', regDate: '2025-11-05', snE: '1', snC: '1', licNo: '0599999999', licType: 'EPCG', jobNo: 'E/50' },
];
// the exporter's licences of the Licence master, as the server sends them (with what other jobs used)
const licences = [
  {
    id: 1, licenseNumber: '0512345678', licenseDate: '2026-02-20', regNo: 'R100', regDate: '2026-03-01', licenseType: 'ADVANCE AUTHORISATION',
    exportItems: [{ slnoE: 1, itemDesc: 'COTTON T SHIRTS', qty: '10000', unit: 'PCS' }, { slnoE: 2, itemDesc: 'SHORTS', qty: '500', unit: 'KGS' }],
    importItems: [
      { slnoE: 1, slnoC: 1, itemDesc: 'COTTON YARN', itemType: 'IMP', qty: '2250', unit: 'KGS', usedQty: 2000 },
      { slnoE: 1, slnoC: 2, itemDesc: 'BUTTONS', itemType: 'IND', qty: '20000', unit: 'NOS', usedQty: 0 },
      { slnoE: 2, slnoC: 1, itemDesc: 'POLYESTER YARN', itemType: 'IMP', qty: '400', unit: 'KGS', usedQty: 0 },
    ],
  },
  { id: 2, licenseNumber: '0577777777', regNo: '', licenseType: 'dfia', exportItems: [], importItems: [] },
  { id: 3, licenseNumber: '0566666666', regNo: 'R300', licenseType: 'DEEC', isActive: false },
];

const rows = licenceSearchRows(history, licences);
check('the Licence master first, then each Reg No used before that the master does not have (its newest use)',
  rows.map((row) => [row.regNo, row.licNo, row.licType, row.source]),
  [['R100', '0512345678', 'DEEC', 'Licence master'], ['', '0577777777', 'DFIA', 'Licence master'], ['R200', '0599999999', 'EPCG', 'Job E/50']]);
check('the typed text narrows the lines by Reg No or Licence No', licenceSearchRows(history, licences, '0577').map((row) => row.licNo), ['0577777777']);
check('nothing for no licence and no history', licenceSearchRows([], []), []);
check('the master\'s licence type as the Scheme tab takes it', ['DEEC', 'epcg', 'Advance Authorisation', 'STPI', ''].map(licenceTypeOf), ['DEEC', 'EPCG', 'DEEC', '', '']);

check('a picked line fills the five boxes; an empty box of the line keeps the row\'s',
  pickedLicencePatch({ regNo: 'X', regDate: '2026-01-01', licNo: '', licDt: '', licType: 'EPCG' }, rows[1]),
  { regNo: 'X', regDate: '2026-01-01', licNo: '0577777777', licDt: '', licType: 'DFIA' });

check('leaving Sn C finds the newest use of that licence line, the same Sn E first',
  [earlierLicenceLine(history, { regNo: 'r100', snC: '02', snE: '2' }).jobNo, earlierLicenceLine(history, { regNo: 'R100', snC: '2', snE: '9' }).jobNo, earlierLicenceLine(history, { regNo: 'R100', snC: '1' }).jobNo],
  ['E/100', 'E/120', 'E/90']);
check('and nothing without Reg No, Sn C or an earlier use', [earlierLicenceLine(history, { regNo: '', snC: '1' }), earlierLicenceLine(history, { regNo: 'R100', snC: '' }), earlierLicenceLine(history, { regNo: 'R100', snC: '5' })], [null, null, null]);

const row = { regNo: 'R100', regDate: '', snE: '1', snC: '2', qty: '', expQty: '300', uqc: 'NOS', licNo: '', licDt: '', impDesc: '', expDesc: 'MY T SHIRTS' };
check('it fills the import item, the licence and Qty at the rate of the last use (45 KGS for 200 PCS -> 67.5 for 300)', licenceLinePatch(row, earlierLicenceLine(history, row), { expUnit: 'pcs' }), {
  qty: '67.5', qtyRate: 0.225, qtyAuto: true,
  impDesc: 'COTTON YARN', uqc: 'KGS', indImp: 'M', licType: 'DEEC', regDate: '2026-03-01', licNo: '0512345678', licDt: '2026-02-20', expDesc: 'T SHIRTS',
});
check('the rate needs both quantities and the same export unit', [
  licenceQtyRate(history[0], 'PCS'), licenceQtyRate(history[0], 'KGS'), licenceQtyRate(history[0], ''), licenceQtyRate(history[1], 'PCS'), licenceQtyRate(null),
], [0.225, 0, 0.225, 0, 0]);
check('Qty at a rate is rounded to 5 places', [qtyAtRate(1 / 3, '10'), qtyAtRate(0.225, '0'), qtyAtRate(0, '10'), qtyAtRate(2, '1,000')], ['3.33333', '', '', '2000']);
check('a Qty typed by hand is left alone; one worked out before is worked out again', [
  'qty' in licenceLinePatch({ ...row, qty: '50' }, history[0], { expUnit: 'PCS' }),
  licenceLinePatch({ ...row, qty: '50', qtyAuto: true }, history[0], { expUnit: 'PCS' }).qty,
  'qty' in licenceLinePatch({ ...row, expQty: '' }, history[0], { expUnit: 'PCS' }),
], [false, '67.5', false]);
check('the export description only when Sn E is the same', 'expDesc' in licenceLinePatch({ ...row, snE: '9' }, history[0]), false);
check('a date or licence already in the row stays', licenceLinePatch({ ...row, licNo: 'MINE', regDate: '2026-01-01' }, history[0]).licNo, undefined);
check('no line, no change', licenceLinePatch(row, null), null);

check('another row of the item: the same licence and the next Sn C', nextLicenceRow({ regNo: 'R100', regDate: 'd', licNo: 'L', licDt: 'ld', licType: 'DEEC', snE: '1', snC: '2', qty: '5', impDesc: 'X' }),
  { regNo: 'R100', regDate: 'd', licNo: 'L', licDt: 'ld', licType: 'DEEC', snE: '1', snC: '3', qty: '', qtyRate: 0, qtyAuto: false, licQty: 0, usedQty: 0, impDesc: '', eoQty: '', eoVal: '' });
check('a Sn C that is not a number is not guessed', nextLicenceRow({ snC: 'A' }).snC, '');

// ---- the Licence master (iCAFFE CalculateLicQty)
check('the licence of a row: by Reg No, else by Licence No', [
  masterLicenceOf(licences, { regNo: 'r100' }).id, masterLicenceOf(licences, { regNo: 'X', licNo: '0577777777' }).id, masterLicenceOf(licences, { regNo: 'X' }),
], [1, 2, null]);
check('the import item: Sn C under Sn E; Sn C alone only when one item has it', [
  masterImportItemOf(licences[0], { snE: '2', snC: '01' }).itemDesc, masterImportItemOf(licences[0], { snC: '2' }).itemDesc,
  masterImportItemOf(licences[0], { snC: '1' }), masterImportItemOf(licences[0], { snE: '3', snC: '1' }),
], ['POLYESTER YARN', 'BUTTONS', null, null]);
const fresh = { regNo: 'R100', snE: '1', snC: '1', qty: '', expQty: '1200', regDate: '', licNo: '', licDt: '', licType: 'EPCG' };
check('leaving Sn C: Qty = import qty / export qty x Exp Qty (2250 KGS / 10000 PCS x 1200 PCS = 270)', masterLicencePatch(fresh, licences[0], { expUnit: 'PCS' }), {
  impDesc: 'COTTON YARN', indImp: 'M', licQty: 2250, usedQty: 2000, uqc: 'KGS', regDate: '2026-03-01', licNo: '0512345678', licDt: '2026-02-20',
  licType: 'DEEC', expDesc: 'COTTON T SHIRTS', qty: '270', qtyRate: 0.225, qtyAuto: true,
});
check('an indigenous item is I; Sn E is filled when it was empty', [
  masterLicencePatch({ ...fresh, snC: '2' }, licences[0], { expUnit: 'PCS' }).indImp,
  masterLicencePatch({ ...fresh, snE: '', snC: '2' }, licences[0], { expUnit: 'PCS' }).snE,
], ['I', '1']);
check('another export unit gives no Qty; a typed Qty stays', [
  'qty' in masterLicencePatch(fresh, licences[0], { expUnit: 'KGS' }),
  'qty' in masterLicencePatch({ ...fresh, qty: '300' }, licences[0], { expUnit: 'PCS' }),
  masterLicencePatch({ ...fresh, qty: '300', qtyAuto: true }, licences[0], { expUnit: 'PCS' }).qty,
], [false, false, '270']);
check('no such import item in the master: nothing (the last use is tried instead)', masterLicencePatch({ ...fresh, snC: '9' }, licences[0]), null);
const filled = { ...fresh, ...masterLicencePatch(fresh, licences[0], { expUnit: 'PCS' }) };
check('the balance left after the other jobs: 2250 - 2000 = 250, so 270 is too much', [licenceBalanceOf(filled), licenceBalanceWarning(filled)],
  [250, 'Qty 270 is more than the 250 left of this import item (licence 2250, used 2000)']);
check('within the balance, or a row not from the master: no warning', [
  licenceBalanceWarning({ ...filled, qty: '250' }), licenceBalanceOf({ qty: '5' }), licenceBalanceWarning({ qty: '5' }),
], ['', null, '']);

// ---- Insert Multiple Rows / Copy Licence Item Wise (iCAFFE's two buttons over the licence grid)
let made = 0;
const idFor = (row) => `N${row.itemId}-${++made}`;
const brief = (rows) => rows.map((row) => [row.id, row.itemNo, row.srNo, row.regNo, row.snE, row.snC, row.qty].join(' '));
const grid = [
  { id: 'a1', itemId: 11, invNo: '1', itemNo: '1', srNo: 1, regNo: 'R100', regDate: '2026-03-01', snE: '2', snC: '3', qty: '40', expQty: '100', uqc: 'KGS', impDesc: 'YARN', indImp: 'I', licNo: 'L77', licType: 'EPCG' },
  { id: 'a2', itemId: 11, invNo: '1', itemNo: '1', srNo: 2, regNo: 'R100', snE: '2', snC: '9', qty: '5', expQty: '100' },
  { id: 'b1', itemId: 12, invNo: '1', itemNo: '2', srNo: 1, regNo: '', snE: '', snC: '', qty: '', expQty: '50' },
  { id: 'c1', itemId: 13, invNo: '2', itemNo: '1', srNo: 1, regNo: 'R200', snE: '1', snC: '1', qty: '7', expQty: '10' },
];
const inserted = withInsertedLicenceRows(grid, 'a1', 3, idFor);
check('three rows under the picked one: the same licence, Sr No C 4, 5, 6; the item is numbered again; the mark moves to the last', [brief(inserted.rows), inserted.lastId], [[
  'a1 1 1 R100 2 3 40', 'N11-1 1 2 R100 2 4 ', 'N11-2 1 3 R100 2 5 ', 'N11-3 1 4 R100 2 6 ', 'a2 1 5 R100 2 9 5', 'b1 2 1    ', 'c1 1 1 R200 1 1 7',
], 'N11-3']);
check('a new row keeps the licence and asks for its own import item', (({ regDate, licNo, licType, impDesc, indImp, uqc, expQty }) => ({ regDate, licNo, licType, impDesc, indImp, uqc, expQty }))(inserted.rows[1]),
  { regDate: '2026-03-01', licNo: 'L77', licType: 'EPCG', impDesc: '', indImp: 'I', uqc: 'KGS', expQty: '100' });
check('the list given is left as it was', brief(grid).length + ' ' + grid[0].srNo + ' ' + grid[1].srNo, '4 1 2');
check('no row picked, a row that is gone, no count: nothing is done', [
  withInsertedLicenceRows(grid, null, 2, idFor), withInsertedLicenceRows(grid, 'zz', 2, idFor), withInsertedLicenceRows(grid, 'a1', 0, idFor), withInsertedLicenceRows(grid, 'a1', '', idFor),
], [null, null, null, null]);

const shirts = { id: 11, invSr: 1, itemSr: 1, qty: '100', unit: 'PCS', desc: 'SHIRTS' };
const shorts = { id: 12, invSr: '1', itemSr: '2', qty: '50', unit: 'PCS', desc: 'SHORTS' };
const toEmpty = withLicenceRowForItem(grid, 'a1', shirts, shorts, idFor);
check('copied to an item that has only its empty row: the copy takes that row, Exp Qty is the new item\'s and Qty follows the rate (40 per 100)', [
  brief(toEmpty.rows), toEmpty.rows[2].expQty, toEmpty.rows[2].expDesc, toEmpty.rows[2].itemId, toEmpty.id === toEmpty.rows[2].id,
], [['a1 1 1 R100 2 3 40', 'a2 1 2 R100 2 9 5', toEmpty.id + ' 2 1 R100 2 3 20', 'c1 1 1 R200 1 1 7'], '50', 'SHORTS', 12, true]);
const jackets = { id: 13, invSr: '2', itemSr: '1', qty: '10', unit: 'KGS', desc: 'JACKETS' };
const toFilled = withLicenceRowForItem(grid, 'a1', shirts, jackets, idFor);
check('copied to an item that has licence rows: it goes under them; another unit, so Qty is left to be typed', [
  brief(toFilled.rows).slice(-2), toFilled.rows.length,
], [['c1 1 1 R200 1 1 7', toFilled.id + ' 1 2 R100 2 3 '], 5]);
check('a row without a licence, or no row: said, nothing copied', [
  withLicenceRowForItem(grid, 'b1', shorts, jackets, idFor).problem, withLicenceRowForItem(grid, null, shirts, shorts, idFor).problem,
], ['The selected row has no licence yet: fill its Reg No first.', 'Please select a row.']);

console.log('Licence lines: ' + passed + ' checks pass');
