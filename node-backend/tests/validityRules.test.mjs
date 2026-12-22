// The rules of the Validity Alerts list: reminder days, wrong input, and the warnings of a Shipping Bill.
//   node tests/validityRules.test.mjs
import assert from 'node:assert/strict';
import { FIRST_LIST, readLine, reminderDue, reminderKey, shippingBillWarnings } from '../src/modules/settings/validity-alerts/validityRules.js';

let passed = 0;
const check = (name, actual, expected) => {
  assert.deepEqual(actual, expected, name);
  passed += 1;
};

const [rodtep, rosctl] = FIRST_LIST;
const dueOn = (day, changes = {}) => reminderDue({ ...rodtep, ...changes }, day);

check('told 15, 7, 3 and 1 days before, on the last day and after it', ['2026-12-15', '2026-12-16', '2026-12-24', '2026-12-28', '2026-12-30', '2026-12-31', '2027-01-01'].map((day) => dueOn(day)), [null, '15', '7', '3', '1', '0', 'over']);
check('a day on which the server was off is made up for', dueOn('2026-12-22'), '15');
check('a switched-off line is not told', dueOn('2026-12-31', { isActive: false }), null);
check('a new date starts the reminders again', reminderKey({ ...rodtep, validTill: '2027-03-31' }, '15', 'bell') === reminderKey(rodtep, '15', 'bell'), false);

const good = { name: 'LUT', validTill: '2027-03-31', leads: [7, 15, 7], groups: ['ACCOUNTS', 'NOBODY'], mailTo: 'a@x.com; a@x.com' };
const { line } = readLine(good, 'lut');
check('a line is tidied before it is saved', [line.id, line.leads, line.groups, line.mailTo, line.isActive], ['lut', [15, 7], ['ACCOUNTS'], 'a@x.com', true]);
[
  { name: ' ' }, { validTill: '2027-02-30' }, { leads: [] }, { leads: [0] }, { leads: [1.5] }, { groups: [], mailTo: '' }, { mailTo: 'abc' },
  { sbCheck: 'CODES' }, { sbCheck: 'CODES', schemeCodes: ['3'] }, { link: 'javascript:alert(1)' },
].forEach((wrong) => check(`refused: ${JSON.stringify(wrong)}`, typeof readLine({ ...good, ...wrong }).problem, 'string'));

const item = (invoice, number, schemeCode, rewardItem) => ({ invoiceSerialNumber: invoice, itemSerialNumberInvoice: number, schemeCode, rewardItem });
const claim = (invoice, number, infoCode) => ({ invoiceSerialNumber: invoice, itemSerialNumber: number, infoType: 'DTY', infoQualifier: 'RDT', infoCode });
const file = { master: { itemModel: [item('1', '1', '19', 'Y'), item('1', '2', '60', 'Y'), item('1', '3', '60', 'N'), item('2', '1', '03', 'N')], infoType: [claim('1', '1', 'RODTEPY'), claim('2', '1', 'RODTEPN')] } };
const endsWith = (warnings) => warnings.map((warning) => warning.split('Inv/Item ')[1]);

check('only the items that claim the scheme are named', endsWith(shippingBillWarnings([rodtep, rosctl], file, '2026-12-22')), ['1/1', '1/2']);
check('no warning while the date is far', shippingBillWarnings([rodtep, rosctl], file, '2026-12-01'), []);
check('after the last day the warning says so', /validity ended on 31-12-2026/.test(shippingBillWarnings([rodtep], file, '2027-01-01')[0]), true);
check('any other scheme by its code', endsWith(shippingBillWarnings([{ ...rodtep, sbCheck: 'CODES', schemeCodes: ['03'] }], file, '2026-12-31')), ['2/1']);
check('a Shipping Bill without the scheme has no warning', shippingBillWarnings([rodtep, rosctl], { master: { itemModel: [item('1', '1', '00', 'N')] } }, '2026-12-31'), []);

console.log(`Validity rules: ${passed} checks pass`);
