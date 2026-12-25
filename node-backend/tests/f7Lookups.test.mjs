// The lists behind F7 on a box and what a picked line fills (frontend/src/utils/f7Lookups.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consigneeAddressFields,
  documentAddressFields,
  documentMatches,
  documentRows,
  drawbackAccountFields,
  drawbackAccountRows,
  isF7,
  partyAddressRows,
  partyOf,
  subAgentAddressText,
} from '../../frontend/src/utils/f7Lookups.js';
import { thirdPartyFromParty } from '../../frontend/src/utils/itemWindowRules.js';

const metso = {
  id: 11,
  name: 'METSO INDIA PVT LTD',
  taxId: 'AAACM1234F',
  countryCode: 'IN',
  branches: [
    {
      branchSrNo: 1,
      address1: 'PLOT 12',
      address2: 'MATSYA ZONE',
      city: 'ALWAR',
      state: 'RAJASTHAN',
      pinCode: '301019',
      gstin: '08AAACM1234F1Z5',
      isDefault: true,
    },
    {
      branchSrNo: 2,
      address1: 'B-44 SECTOR 63',
      address2: '',
      city: 'NOIDA',
      state: 'UTTAR PRADESH',
      pinCode: '201301',
      regNo: '09AAACM1234F1Z3',
      ctxType: 'GSN',
    },
    { branchSrNo: 3 },
  ],
  drawbackAccounts: [
    { accountNo: '50100123456789', adCode: '0510005', bankName: 'HDFC BANK', ifscCode: 'HDFC0000123' },
    { bankName: 'NO ACCOUNT' },
    null,
  ],
};
const schwab = {
  id: 21,
  name: 'Michael Schwab',
  street: 'BAHNHOFSTRASSE 1',
  city: 'ZURICH',
  stateProvince: 'ZH',
  zipPostcode: '8001',
  countryCode: 'CH',
};
const parties = [metso, schwab, null];

test('F7 is the help key', () => {
  assert.deepEqual([isF7({ key: 'F7' }), isF7({ key: 'F8' }), isF7(undefined)], [true, false, false]);
});

test('the party of a box is found by id, then IEC, then name', () => {
  assert.equal(partyOf(parties, { id: '21' }), schwab);
  assert.equal(partyOf(parties, { id: '', iec: 'aaacm1234f' }), metso);
  assert.equal(partyOf(parties, { name: ' michael schwab ' }), schwab);
  assert.equal(partyOf(parties, { id: 99, name: 'NOBODY' }), null);
  assert.equal(partyOf(parties, {}), null);
  assert.equal(partyOf(undefined, { id: 11 }), null);
});

test('the addresses of a party: one line for each branch, or its own address', () => {
  const rows = partyAddressRows(metso);
  assert.deepEqual(
    rows.map((row) => [row.branchSrNo, row.address1, row.city, row.pinCode, row.gstin, row.country]),
    [
      ['1', 'PLOT 12', 'ALWAR', '301019', '08AAACM1234F1Z5', 'IN'],
      ['2', 'B-44 SECTOR 63', 'NOIDA', '201301', '09AAACM1234F1Z3', 'IN'],
    ],
  ); // a branch with no address is not a line
  assert.deepEqual(
    partyAddressRows(schwab).map((row) => [row.address1, row.city, row.state, row.pinCode, row.country]),
    [['BAHNHOFSTRASSE 1', 'ZURICH', 'ZH', '8001', 'CH']],
  );
  assert.deepEqual(partyAddressRows(null), []);
});

test('Consignee Address 1: the address fills the four lines, and the country when the master has it', () => {
  const [address] = partyAddressRows(schwab);
  assert.deepEqual(consigneeAddressFields(address, 'SWITZERLAND'), {
    consigneeAddress1: 'BAHNHOFSTRASSE 1',
    consigneeAddress2: '',
    consigneeAddress3: 'ZURICH',
    consigneeAddress4: 'ZH',
    consigneeCity: 'ZURICH',
    consigneeCountry: 'SWITZERLAND',
    consigneeCountryCode: 'CH',
  });
  const noCountry = consigneeAddressFields({ ...address, country: '' }, '');
  assert.equal('consigneeCountry' in noCountry, false); // the country on the job is left as it is
});

test('SubAgent Address is the address on one line', () => {
  assert.equal(subAgentAddressText(partyAddressRows(metso)[1]), 'B-44 SECTOR 63, NOIDA, UTTAR PRADESH, 201301, IN');
});

test('Drawback A/C No: the accounts of the exporter, and the IFSC code with the one picked', () => {
  const rows = drawbackAccountRows(metso);
  assert.deepEqual(
    rows.map((row) => [row.accountNo, row.adCode, row.bankName, row.ifscCode]),
    [['50100123456789', '0510005', 'HDFC BANK', 'HDFC0000123']],
  );
  assert.deepEqual(drawbackAccountFields(rows[0]), { drawbackAcNo: '50100123456789', ifscCd: 'HDFC0000123' });
  assert.deepEqual(drawbackAccountRows(schwab), []);
});

test('a document party gets its address in capitals, cut to the size of the boxes', () => {
  assert.deepEqual(
    documentAddressFields('issuer', {
      address1: 'plot 12',
      address2: 'x'.repeat(80),
      city: 'Alwar',
      pinCode: '301019',
    }),
    {
      issuerAddress1: 'PLOT 12',
      issuerAddress2: 'X'.repeat(70),
      issuerCity: 'ALWAR',
      issuerPin: '301019',
    },
  );
});

test('F7 on IRN lists every document of the job once, found by IRN, DRN, reference or file name', () => {
  const rows = documentRows([
    { irn: '2026121500000011', docCode: '331000', fileName: 'INVOICE.pdf', issuerName: 'METSO' },
    { irn: '2026121500000011', docCode: '331000' }, // the same document on another item
    { irn: '2026121500000011', docCode: '271000' }, // one PDF, another document code
    { irn: '', docCode: '999' },
    null,
  ]);
  assert.deepEqual(
    rows.map((row) => [row.irn, row.docCode]),
    [
      ['2026121500000011', '331000'],
      ['2026121500000011', '271000'],
    ],
  );
  assert.deepEqual(
    [documentMatches(rows[0], 'invoice'), documentMatches(rows[0], '0011'), documentMatches(rows[1], 'invoice')],
    [true, true, false],
  );
  assert.deepEqual(documentRows(undefined), []);
});

test('Third Party: a branch picked with F7 gives its own number, address and GSTIN', () => {
  const byDefault = thirdPartyFromParty(metso);
  assert.deepEqual([byDefault.tpExpBranch, byDefault.tpExpCity], ['1', 'ALWAR']);
  const picked = thirdPartyFromParty(metso, metso.branches[1]);
  assert.deepEqual(
    [
      picked.tpExpIec,
      picked.tpExpBranch,
      picked.tpExpAddress1,
      picked.tpExpCity,
      picked.tpExpPin,
      picked.tpExpGstnType,
      picked.tpExpGstnId,
    ],
    ['AAACM1234F', '2', 'B-44 SECTOR 63', 'NOIDA', '201301', 'GSN', '09AAACM1234F1Z3'],
  );
});
