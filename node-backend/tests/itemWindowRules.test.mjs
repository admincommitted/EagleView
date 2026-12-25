// Rules of the Items tab windows taken from iCAFFE's screen (frontend/src/utils/itemWindowRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areBeFiguresTyped,
  isReExportRowTouched,
  manufacturerFromParty,
  newReExportRow,
  RE_EXPORT_BE_FIGURES,
  thirdPartyFromParty,
  withClaimStatements,
  withReExportValue,
} from '../../frontend/src/utils/itemWindowRules.js';

const codes = (rows) => rows.map((row) => `${row.typeCode}/${row.statementCode}`).join(',');
const dec = (code) => ({ typeCode: 'DEC', statementCode: code, text: '', statementFor: 'I' });

// ---- SW Statement
test('RoDTEP Y: RD001 is in the list when the window opens, once', () => {
  assert.equal(codes(withClaimStatements([], { rodtep: 'Y', schemeCode: '19' })), 'DEC/RD001');
  assert.equal(codes(withClaimStatements([dec('RD001')], { rodtep: 'Y', schemeCode: '19' })), 'DEC/RD001');
  // an RS001 left from before goes, as iCAFFE takes it out
  assert.equal(
    codes(withClaimStatements([dec('RS001'), dec('DB001')], { rodtep: 'Y', schemeCode: '19' })),
    'DEC/DB001,DEC/RD001',
  );
});

test('a RoSCTL reward item gets RS001, and loses an RD001', () => {
  assert.equal(codes(withClaimStatements([], { rodtep: 'N', schemeCode: '60', reward: 'Y' })), 'DEC/RS001');
  assert.equal(codes(withClaimStatements([dec('RD001')], { rodtep: 'N', schemeCode: '64', reward: 'Y' })), 'DEC/RS001');
  // no reward claimed: nothing is added
  assert.equal(codes(withClaimStatements([], { rodtep: 'N', schemeCode: '60', reward: 'N' })), '');
});

test('no claim: RD001 goes; RS001 stays only under the schemes iCAFFE keeps it for', () => {
  assert.equal(
    codes(withClaimStatements([dec('RD001'), dec('DB002')], { rodtep: 'N', schemeCode: '00' })),
    'DEC/DB002',
  );
  assert.equal(codes(withClaimStatements([dec('RS001')], { rodtep: 'N', schemeCode: '00' })), '');
  assert.equal(codes(withClaimStatements([dec('RS001')], { rodtep: 'N', schemeCode: '99' })), 'DEC/RS001');
  // nothing is added under 03 or 99 by itself: the filed Shipping Bills carry no RS001 there
  assert.equal(codes(withClaimStatements([], { rodtep: 'N', schemeCode: '99' })), '');
});

test('the rows the operator typed are left as they are', () => {
  const typed = [
    { typeCode: 'REM', statementCode: '', text: 'SAMPLE', statementFor: 'I' },
    { typeCode: 'UTG', statementCode: 'X1', text: '' },
  ];
  assert.deepEqual(withClaimStatements(typed, { rodtep: 'N', schemeCode: '00' }), typed);
  assert.deepEqual(withClaimStatements(undefined, { rodtep: 'N' }), []);
});

// ---- Re-Export
test('a new Re-Export row starts as iCAFFE opens it', () => {
  assert.deepEqual(newReExportRow('nos'), {
    reExpField7: 'N',
    reExpField17: 'Y',
    reExpField18: 'N',
    reExpField19: 'N',
    reExpField20: 'N',
    reExpField21: 'N',
    reExpField22: 'N',
    reExpField11: 'NOS',
  });
  // an item with no unit yet gives no BE unit
  assert.equal('reExpField11' in newReExportRow(''), false);
});

test('a row counts as touched only beyond its starting values', () => {
  assert.equal(isReExportRowTouched(newReExportRow('NOS'), 'NOS'), false);
  assert.equal(isReExportRowTouched({ ...newReExportRow('NOS'), reExpField3: '1234567' }, 'NOS'), true);
  assert.equal(isReExportRowTouched({ ...newReExportRow('NOS'), reExpField17: 'N' }, 'NOS'), true);
});

test('duty payment date follows the BE date, BE qty follows the qty utilised', () => {
  let row = withReExportValue(newReExportRow('NOS'), 'reExpField4', '2026-09-15');
  assert.equal(row.reExpField14, '2026-09-15');
  row = withReExportValue(row, 'reExpField4', '2026-09-16');
  assert.equal(row.reExpField14, '2026-09-16'); // still following
  row = withReExportValue(row, 'reExpField14', '2026-09-20'); // typed on its own
  row = withReExportValue(row, 'reExpField4', '2026-09-17');
  assert.equal(row.reExpField14, '2026-09-20');

  row = withReExportValue(row, 'reExpField8', '10');
  assert.equal(row.reExpField10, '10');
  row = withReExportValue(row, 'reExpField8', '12');
  assert.equal(row.reExpField10, '12');
  // a BE qty found in the import job is not written over
  const found = withReExportValue({ reExpField10: '500' }, 'reExpField8', '10');
  assert.equal(found.reExpField10, '500');
  // any other box changes only itself
  assert.deepEqual(withReExportValue({ a: 1 }, 'reExpField2', 'INDEL4'), { a: 1, reExpField2: 'INDEL4' });
});

test('the figures of the BE are typed only for a manual BE or on an Ex-Bond job', () => {
  assert.equal(areBeFiguresTyped({ reExpField7: 'N' }, false), false);
  assert.equal(areBeFiguresTyped({ reExpField7: 'Y' }, false), true);
  assert.equal(areBeFiguresTyped({ reExpField7: 'N' }, true), true);
  assert.equal(RE_EXPORT_BE_FIGURES.length, 6);
});

// ---- Manf. Details
test('a party of the Party Master fills the manufacturer address', () => {
  const party = {
    name: 'ACME TOOLS PVT LTD',
    street: 'OLD STREET',
    city: 'DELHI',
    stateProvince: 'DELHI',
    zipPostcode: '110001',
    countryCode: 'in',
    branches: [
      { address1: 'PLOT 1', city: 'NOIDA' },
      {
        isDefault: true,
        address1: 'PLOT 22, SECTOR 5',
        address2: 'PHASE II',
        city: 'GURUGRAM',
        state: 'HARYANA',
        pinCode: '122001',
      },
    ],
  };
  assert.deepEqual(manufacturerFromParty(party), {
    manfProdName: 'ACME TOOLS PVT LTD',
    manfProdAddress1: 'PLOT 22, SECTOR 5',
    manfProdAddress2: 'PHASE II',
    manfProdCity: 'GURUGRAM',
    manfProdSubDiv: 'HARYANA',
    manfProdPin: '122001',
    manfProdCountry: 'IN',
  });
  // no branch: the party's own address; a country that is not a two-letter code is left for the operator
  assert.deepEqual(
    manufacturerFromParty({
      name: 'X',
      street: 'S',
      city: 'C',
      stateProvince: 'P',
      zipPostcode: '1',
      countryCode: 'INDIA',
    }),
    {
      manfProdName: 'X',
      manfProdAddress1: 'S',
      manfProdAddress2: '',
      manfProdCity: 'C',
      manfProdSubDiv: 'P',
      manfProdPin: '1',
      manfProdCountry: '',
    },
  );
  // the boxes take no more than the Shipping Bill does
  assert.equal(manufacturerFromParty({ name: 'N'.repeat(90) }).manfProdName.length, 70);
});

test('a party of the Party Master fills the third party exporter', () => {
  const party = {
    name: 'Acme Tools Pvt Ltd',
    taxId: '0512345678',
    street: 'OLD STREET',
    city: 'DELHI',
    zipPostcode: '110001',
    branches: [
      {
        branchSrNo: '2',
        address1: 'Plot 22, Sector 5',
        address2: 'Phase II',
        city: 'Gurugram',
        pinCode: '122 001',
        gstin: '06aabca1234b1z5',
      },
    ],
  };
  assert.deepEqual(thirdPartyFromParty(party), {
    tpExpIec: '0512345678',
    tpExpBranch: '2',
    tpExpName: 'ACME TOOLS PVT LTD',
    tpExpAddress1: 'PLOT 22, SECTOR 5',
    tpExpAddress2: 'PHASE II',
    tpExpCity: 'GURUGRAM',
    tpExpPin: '122001',
    tpExpGstnType: 'GSN',
    tpExpGstnId: '06AABCA1234B1Z5',
  });
  // the Party Master's own names of the registration and its kind
  const fromMaster = thirdPartyFromParty({
    name: 'Y',
    branches: [{ isDefault: true, branchSrNo: 1, regNo: 'AABCA1234B', ctxType: 'PAN' }],
  });
  assert.equal(fromMaster.tpExpGstnId, 'AABCA1234B');
  assert.equal(fromMaster.tpExpGstnType, 'PAN');
  // a party with no IEC, branch or GSTIN: those boxes are left for the operator
  assert.deepEqual(thirdPartyFromParty({ name: 'X', street: 'S', city: 'C', zipPostcode: 'AB' }), {
    tpExpIec: '',
    tpExpBranch: '',
    tpExpName: 'X',
    tpExpAddress1: 'S',
    tpExpAddress2: '',
    tpExpCity: 'C',
    tpExpPin: '',
    tpExpGstnType: '',
    tpExpGstnId: '',
  });
});
