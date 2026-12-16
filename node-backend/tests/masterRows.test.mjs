// Checks of the accounting masters (Accounts > Master) that need no database: every definition is well formed, and an
// entry is cleaned and refused the way the screens promise.  Run: node tests/masterRows.test.mjs
import assert from 'node:assert/strict';
import { MASTER_DEFINITIONS } from '../src/modules/account/hub/shared/masterDefinitions.service.js';
import { describeMaster } from '../src/modules/account/hub/masters/masters.service.js';
import { cleanMasterRow, columnValuesOf, rowsOf } from '../src/modules/account/hub/masters/masterRow.js';

let passed = 0;
const check = (name, run) => {
  run();
  passed += 1;
  console.log('ok  ' + name);
};
const refused = (kind, body, words) =>
  assert.throws(
    () => cleanMasterRow(MASTER_DEFINITIONS[kind], body),
    (error) => error.status === 400 && words.test(error.message),
    kind + ' should refuse: ' + words,
  );
const KNOWN_TYPES = [
  'text',
  'number',
  'bool',
  'date',
  'select',
  'ledger',
  'sac',
  'tdsnature',
  'costcentre',
  'suggest',
  'rows',
  'derived',
];

check('every definition is well formed', () => {
  for (const [kind, master] of Object.entries(MASTER_DEFINITIONS)) {
    const keys = master.fields.map(([key]) => key);
    assert.equal(new Set(keys).size, keys.length, kind + ': a field twice');
    for (const [key, label, type, , options = {}] of master.fields) {
      assert.ok(key && label, kind + ': a field without key or label');
      assert.ok(KNOWN_TYPES.includes(String(type).split(':')[0]), `${kind}.${key}: unknown type ${type}`);
      if (options.lockWhen) assert.ok(keys.includes(options.lockWhen[0]), `${kind}.${key}: lockWhen points nowhere`);
      if (options.of) assert.ok(keys.includes(options.of), `${kind}.${key}: of points nowhere`);
      if (String(type) === 'rows') assert.ok(options.cols.length, `${kind}.${key}: a grid without columns`);
    }
    const shownKeys = [...keys, 'enteredBy', 'modifiedBy', 'createdAt', 'updatedAt'];
    for (const key of master.grid || [])
      assert.ok(shownKeys.includes(key), `${kind}: grid column ${key} is not a field`);
    for (const search of master.search || [])
      for (const key of search.keys) assert.ok(keys.includes(key), `${kind}: search key ${key} is not a field`);
    if (master.unique)
      for (const key of master.unique[0]) assert.ok(keys.includes(key), `${kind}: unique key ${key} is not a field`);
    if (master.autoNumber) assert.ok(keys.includes(master.autoNumber), kind + ': autoNumber is not a field');
  }
});

check('the screen gets the boxes in order, without the kept columns', () => {
  const labels = (kind) => describeMaster(kind).fields.map((field) => field.label);
  assert.deepEqual(labels('sac'), ['SAC Code', 'Description', 'Rate', 'Effected From']);
  assert.deepEqual(labels('depreciation'), ['Asset Category', 'Asset Type', 'Useful Life', 'Rate SLM', 'Rate WDV']);
  assert.deepEqual(labels('chargerules'), [
    'Rule No',
    'Type',
    'Applicable On',
    'Currency',
    'Rate',
    'Minimum',
    'Maximum',
  ]);
  assert.deepEqual(labels('items'), [
    'Item Name',
    'Item Code',
    'Expense Account',
    'SGST',
    'CGST',
    'IGST',
    'Rate',
    'SAC',
    'SGST(output)',
    'CGST(output)',
    'IGST(output)',
  ]);
  assert.deepEqual(labels('tdsparty'), [
    'Party',
    'Name',
    'PAN No',
    'TDS Rate',
    'Surcharge',
    'Apply TDS',
    'TDS Section',
    'Lower rate certificates',
  ]);
  assert.deepEqual(labels('gstcharges'), [
    'Charge Type',
    'Charge Name',
    'AWB Charge Name',
    'IATA Charge',
    'Default Amount',
    'Rule No',
    'Income Head',
    'Expense Head',
    'SAC Code',
    'Description',
    'GST Rate %',
    'SGST In. Cr. Head',
    'CGST In. Cr. Head',
    'IGST In. Cr. Head',
    'SGST Account Head',
    'CGST Account Head',
    'IGST Account Head',
    'Print Charge Name',
    'Charge Sequence',
    'Disabled',
    'Default DueAgent CHG.',
    'Part Of Freight',
    'SAT',
    '%',
  ]);
  assert.deepEqual(describeMaster('sac').buttons, ['save', 'modify', 'clear']);
  assert.deepEqual(describeMaster('chargerules').fields[3].options.length, 20);
  assert.equal(describeMaster('tdsparty').fields[7].cols.length, 8);
  assert.deepEqual(describeMaster('chequebooks').buttons, ['save', 'modify', 'delete', 'clear']);
});

check('GST Charges: reimbursable carries no GST, Disabled switches the charge off, kept columns are left alone', () => {
  const row = cleanMasterRow(MASTER_DEFINITIONS.gstcharges, {
    chargeType: 'Reimbursable',
    chargeName: ' THC ',
    ledgerId: '12',
    gstRate: '18',
    sgstLedgerId: 4,
    igstInLedgerId: 9,
    disabled: 1,
  });
  assert.equal(row.chargeName, 'THC');
  assert.equal(row.gstRate, 0);
  assert.equal(row.sgstLedgerId, null);
  assert.equal(row.igstInLedgerId, null);
  assert.equal(row.isActive, 0);
  assert.equal(row.defaultAmount, 0);
  assert.ok(!('rcm' in row) && !('exempt' in row) && !('sacDescription' in row));
  const taxable = cleanMasterRow(MASTER_DEFINITIONS.gstcharges, {
    chargeType: 'Taxable',
    chargeName: 'AIR FREIGHT',
    ledgerId: 12,
    sgstLedgerId: 4,
    exempt: 1,
  });
  assert.equal(taxable.gstRate, 0);
  assert.equal(taxable.sgstLedgerId, 4);
  assert.equal(taxable.isActive, 1);
  assert.equal(taxable.exempt, 1);
  refused('gstcharges', { chargeName: 'X', ledgerId: 1 }, /Charge Type is required/);
  refused('gstcharges', { chargeType: 'Taxable', ledgerId: 1 }, /Charge Name is required/);
  refused('gstcharges', { chargeType: 'Taxable', chargeName: 'X' }, /Income Head is required/);
  refused(
    'gstcharges',
    { chargeType: 'Taxable', chargeName: 'X', ledgerId: 1, gstRate: -5 },
    /GST Rate % cannot be less than zero/,
  );
  refused('gstcharges', { chargeType: 'Other', chargeName: 'X', ledgerId: 1 }, /Charge Type is not one of the choices/);
  refused(
    'gstcharges',
    { chargeType: 'Taxable', chargeName: 'X'.repeat(101), ledgerId: 1 },
    /Charge Name can be at most 100 characters/,
  );
  refused(
    'gstcharges',
    { chargeType: 'Taxable', chargeName: 'X', ledgerId: 1, gstRate: 1000 },
    /GST Rate % can have at most 3 digits/,
  );
});

check('sizes, digits and dates', () => {
  refused('sac', { code: '123456789', description: 'x' }, /SAC Code can be at most 8 characters/);
  refused('sac', { code: '9965', description: 'x', effectedFrom: '13/12/2026' }, /Effected From must be a date/);
  assert.equal(
    cleanMasterRow(MASTER_DEFINITIONS.sac, {
      code: '996511',
      description: 'Freight',
      gstRate: '18.005',
      effectedFrom: '2026-04-01T00:00:00',
    }).effectedFrom,
    '2026-04-01',
  );
  refused('items', { itemName: 'Pen', ledgerId: 3, sacCode: '99A' }, /SAC can have digits only/);
  refused('items', { itemName: 'Pen', ledgerId: 3, sacCode: '9965111' }, /SAC can be at most 6 characters/);
  refused('items', { itemName: 'Pen' }, /Expense Account is required/);
  refused(
    'depreciation',
    { assetCategory: 'Vehicles', assetType: 'Car', usefulLife: 12345, slmRate: 1, wdvRate: 1 },
    /Useful Life can have at most 4 digits/,
  );
  assert.equal(
    cleanMasterRow(MASTER_DEFINITIONS.depreciation, {
      assetCategory: 'Vehicles',
      assetType: 'Car',
      usefulLife: '8',
      slmRate: '11.876',
      wdvRate: 25,
    }).slmRate,
    11.88,
  );
});

check('Charge Rules: rate above zero, defaults', () => {
  refused('chargerules', { applicableOn: 'PER KG', rate: 0 }, /Rate must be more than zero/);
  refused(
    'chargerules',
    { applicableOn: 'PER KG', rate: 2, minAmount: 50, maxAmount: 10 },
    /Minimum cannot be more than Maximum/,
  );
  refused('chargerules', { rate: 2 }, /Applicable On is required/);
  const rule = cleanMasterRow(MASTER_DEFINITIONS.chargerules, { applicableOn: 'PER KG', rate: 2.5 });
  assert.equal(rule.ruleType, 'Percentage');
  assert.equal(rule.currency, 'Indian National Rupee');
  assert.ok(!('chargeName' in rule));
});

check('TDS Party: rate, certificates', () => {
  const party = { partyType: 'Vendor', name: 'ABC', pan: 'aaacc1234d', rate: 2 };
  assert.equal(cleanMasterRow(MASTER_DEFINITIONS.tdsparty, party).pan, 'AAACC1234D');
  refused('tdsparty', { ...party, rate: 0 }, /TDS Rate cannot be zero/);
  refused('tdsparty', { ...party, rate: '' }, /TDS Rate is required/);
  const certificate = {
    tdsNatureId: 3,
    upperLimit: 100000,
    invoiceLimit: 30000,
    rate: 1,
    certNo: 'C1',
    effectFrom: '2026-04-01',
    effectTo: '2027-03-31',
  };
  const saved = cleanMasterRow(MASTER_DEFINITIONS.tdsparty, { ...party, certificates: [certificate, {}] });
  assert.equal(saved.certificates.length, 1);
  assert.equal(typeof columnValuesOf(saved).certificates, 'string');
  assert.deepEqual(rowsOf(columnValuesOf(saved).certificates), saved.certificates);
  refused(
    'tdsparty',
    { ...party, certificates: [{ ...certificate, invoiceLimit: 200000 }] },
    /Invoice Limit cannot be more than Upper Limit/,
  );
  refused(
    'tdsparty',
    { ...party, certificates: [{ ...certificate, effectTo: '2026-01-01' }] },
    /Effect From cannot be after Effect To/,
  );
  refused('tdsparty', { ...party, certificates: [{ ...certificate, effectTo: '' }] }, /Effect To is required/);
  refused('tdsparty', { ...party, certificates: [certificate, certificate] }, /already in the list/);
  refused(
    'tdsparty',
    { ...party, certificates: [{ ...certificate, certNo: 'X'.repeat(26) }] },
    /Cert No can be at most 25 characters/,
  );
});

check('the older masters still clean as before', () => {
  const book = cleanMasterRow(MASTER_DEFINITIONS.chequebooks, {
    bankLedgerId: '5',
    fromNo: '000101',
    toNo: '000150',
    status: 'IN USE',
  });
  assert.equal(book.bankLedgerId, 5);
  assert.equal(book.fromNo, '000101');
  assert.equal(book.bookNo, null);
  refused('chequebooks', { fromNo: '1', toNo: '2' }, /Bank is required/);
});

console.log(passed + ' checks passed');
process.exit(0);
