// Rules of the Ledger Account screen (Accounts > Master > Ledger Account) that need no database: what Save asks for,
// the opening balance entries, and the Party Address and Beneficiary Bank Account windows.
// Run: node tests/ledgerAccountRules.test.mjs
import assert from 'node:assert/strict';
import {
  creditLimitOf,
  ledgerAccountProblem,
  openingEntryOf,
  netOpeningOf,
  addressProblem,
  bankProblem,
  creditDaysOfAgreement,
  listOf,
  PARTY_TYPES,
  BUSINESS_TYPES,
  GSTIN_TYPES,
} from '../src/modules/account/hub/ledgers/ledgerAccountRules.js';

// ---- rules of the main part
const good = { name: 'ABC LOGISTICS', groupId: 4 };
assert.equal(ledgerAccountProblem(good, true), null);
assert.equal(ledgerAccountProblem({ groupId: 4 }, true), 'Enter Account Name');
assert.equal(
  ledgerAccountProblem({ name: 'X'.repeat(101), groupId: 4 }, true),
  'Account Name can be at most 100 characters',
);
assert.equal(ledgerAccountProblem({ name: 'A' }, true), 'Select Under Group from the list');
assert.equal(
  ledgerAccountProblem({ creditLimit: 5000 }, false),
  null,
  'a change of one field is checked on that field',
);
assert.equal(
  ledgerAccountProblem({ ...good, accountCode: 'AB-1' }, true),
  'A/C Code can have up to 20 letters and digits only',
);
assert.equal(
  ledgerAccountProblem({ ...good, accountCode: 'A'.repeat(21) }, true),
  'A/C Code can have up to 20 letters and digits only',
);
assert.equal(ledgerAccountProblem({ ...good, isBlacklisted: 1 }, true), 'Enter Reason for Blacklisting');
assert.equal(ledgerAccountProblem({ ...good, pan: 'AAACC1234' }, true), 'PAN Number should be like AAAAA9999A');
assert.equal(ledgerAccountProblem({ ...good, pan: 'aaacc1234d', tan: 'DELA12345B' }, true), null);
assert.equal(ledgerAccountProblem({ ...good, tan: 'DEL12345B' }, true), 'TAN should be like AAAA99999A');
assert.equal(ledgerAccountProblem({ ...good, isMsme: 1 }, true), 'Enter MSME No');
assert.equal(
  ledgerAccountProblem({ ...good, isMsme: 1, msmeNo: 'UDYAM-DL-7-12' }, true),
  'MSME No should be like UDYAM-XX-00-0000000',
);
assert.equal(ledgerAccountProblem({ ...good, isMsme: 1, msmeNo: 'udyam-dl-07-0012345' }, true), null);
assert.equal(ledgerAccountProblem({ ...good, isTdsApplicable: 1 }, true), 'Apply TDS: select TDS Section');
assert.equal(
  ledgerAccountProblem({ ...good, isTdsExempt: 1, tdsExemptions: [] }, true),
  'Exempt TDS: enter at least one row',
);
const exempt = {
  tdsNatureId: 1,
  upperLimit: 100000,
  invoiceLimit: 30000,
  rate: 1,
  certNo: 'C1',
  effectFrom: '2026-04-01',
  effectTo: '2027-03-31',
};
assert.equal(ledgerAccountProblem({ ...good, isTdsExempt: 1, tdsExemptions: [exempt] }, true), null);
assert.equal(
  ledgerAccountProblem(
    { ...good, isTdsExempt: 1, tdsExemptions: JSON.stringify([{ ...exempt, invoiceLimit: 200000 }]) },
    true,
  ),
  'Exempt TDS row 1: Invoice Limit cannot be more than Upper Limit',
);
assert.equal(
  ledgerAccountProblem({ ...good, isTdsExempt: 1, tdsExemptions: [{ ...exempt, effectTo: '' }] }, true),
  'Exempt TDS row 1: enter Effect From and Effect To',
);
assert.equal(
  ledgerAccountProblem({ ...good, isTdsExempt: 1, tdsExemptions: [{ ...exempt, effectTo: '2026-01-01' }] }, true),
  'Exempt TDS row 1: Effect From cannot be after Effect To',
);
assert.equal(
  ledgerAccountProblem({ ...good, isTdsExempt: 1, tdsExemptions: [exempt, exempt] }, true),
  'Exempt TDS row 2: this TDS Section is already in the list',
);
assert.equal(
  ledgerAccountProblem(
    {
      ...good,
      creditLimits: [
        { companyWide: 1, limit: 5 },
        { branchCode: 'DEL', limit: 5 },
      ],
    },
    true,
  ),
  'Credit Limit: a Company Wide limit cannot stand with branch limits',
);
assert.equal(
  ledgerAccountProblem(
    {
      ...good,
      creditLimits: [
        { branchCode: 'DEL', limit: 5 },
        { branchCode: 'DEL', limit: 9 },
      ],
    },
    true,
  ),
  'Credit Limit: this branch is already in the list',
);
assert.equal(
  ledgerAccountProblem(
    {
      ...good,
      creditLimits: [
        { branchCode: 'DEL', limit: 5, block: 1 },
        { branchCode: 'BOM', limit: 0 },
      ],
    },
    true,
  ),
  null,
);
assert.equal(creditLimitOf([{ companyWide: 1, limit: '500000' }]), 500000);
assert.equal(
  creditLimitOf([
    { branchCode: 'DEL', limit: 100000.5 },
    { branchCode: 'BOM', limit: '250000' },
  ]),
  350000.5,
);
assert.equal(creditLimitOf([]), 0);
assert.equal(creditDaysOfAgreement('Yes'), 45);
assert.equal(creditDaysOfAgreement('No'), 15);
assert.equal(creditDaysOfAgreement(''), null);
assert.deepEqual([PARTY_TYPES.length, BUSINESS_TYPES.length, GSTIN_TYPES.length], [10, 8, 8]);
// ---- opening entries
assert.deepEqual(
  openingEntryOf({ docNo: 'OB/1', docDate: '2026-04-01', amount: '1500.5', dc: 'Cr' }, '2026-12-13').entry,
  {
    docNo: 'OB/1',
    docDate: '2026-04-01',
    dc: 'Cr',
    amount: 1500.5,
    isForeign: 0,
    currency: 'INR',
    exRate: 1,
    fcAmount: null,
  },
);
assert.deepEqual(
  openingEntryOf(
    {
      docNo: 'OB/2',
      docDate: '2026-04-01',
      isForeign: 1,
      currency: 'usd',
      exRate: '83.456789',
      fcAmount: '100',
      amount: 5,
    },
    '2026-12-13',
  ).entry,
  {
    docNo: 'OB/2',
    docDate: '2026-04-01',
    dc: 'Dr',
    amount: 8345.68,
    isForeign: 1,
    currency: 'USD',
    exRate: 83.456789,
    fcAmount: 100,
  },
);
assert.equal(
  openingEntryOf(
    { docNo: 'OB/3', docDate: '2026-04-01', isForeign: 1, currency: 'USD', exRate: 0, fcAmount: 100 },
    '2026-12-13',
  ).entry.amount,
  100,
  'a rate of zero counts as one',
);
assert.equal(
  openingEntryOf({ docNo: 'OB 1', docDate: '2026-04-01', amount: 5 }, '2026-12-13').problem,
  'Document No can be at most 25 characters, without spaces',
);
assert.equal(
  openingEntryOf({ docNo: 'X'.repeat(26), docDate: '2026-04-01', amount: 5 }, '2026-12-13').problem,
  'Document No can be at most 25 characters, without spaces',
);
assert.equal(
  openingEntryOf({ docNo: 'A', docDate: '2026-12-14', amount: 5 }, '2026-12-13').problem,
  'Date cannot be after today',
);
assert.equal(
  openingEntryOf({ docNo: 'A', docDate: '2026-12-13', amount: 0 }, '2026-12-13').problem,
  'Amount must be more than zero',
);
assert.equal(
  openingEntryOf({ docNo: 'A', docDate: '2026-12-13', isForeign: 1, exRate: 80, fcAmount: 10 }, '2026-12-13').problem,
  'Enter Currency',
);
assert.deepEqual(
  netOpeningOf([
    { dc: 'Dr', amount: 100 },
    { dc: 'Cr', amount: 250.5 },
  ]),
  { openingBalance: 150.5, balanceType: 'Cr' },
);
assert.deepEqual(netOpeningOf([]), { openingBalance: 0, balanceType: 'Dr' });
// ---- the two windows
const address = {
  srNo: 1,
  address: '12 MG Road',
  city: 'New Delhi',
  country: 'India',
  gstinType: 'GSTIN',
  gstStateCode: '07',
  gstin: '07AAACC1234D1Z5',
};
assert.equal(addressProblem(address), null);
assert.equal(addressProblem({ ...address, srNo: '' }), 'Enter Sr No');
assert.equal(addressProblem({ ...address, address: '' }), 'Enter Address 1');
assert.equal(addressProblem({ ...address, city: '' }), 'Enter City');
assert.equal(addressProblem({ ...address, city: 'X'.repeat(36) }), 'City can be at most 35 characters');
assert.equal(addressProblem({ ...address, pinCode: '11A001' }), 'Pin can have up to 10 digits');
assert.equal(addressProblem({ ...address, country: '' }), 'Enter Country');
assert.equal(addressProblem({ ...address, email2: 'x@' }), 'EMail is not valid');
assert.equal(addressProblem({ ...address, gstStateCode: '' }), 'Select GST State');
assert.equal(
  addressProblem({ ...address, gstStateCode: '27' }),
  'GSTIN No must be 15 characters and start with the state code',
);
assert.equal(
  addressProblem({ ...address, gstin: '07AAACC1234D1Z' }),
  'GSTIN No must be 15 characters and start with the state code',
);
assert.equal(addressProblem({ ...address, gstinType: 'Passport', gstin: 'Z1234567', gstStateCode: '' }), null);
const bank = {
  srNo: 1,
  ifsc: 'HDFC0001234',
  accountType: 'Current',
  accountNo: '501000',
  accountName: 'ABC LOGISTICS',
};
assert.equal(bankProblem(bank), null);
assert.equal(bankProblem({ ...bank, ifsc: '' }), 'Enter IFSC');
assert.equal(bankProblem({ ...bank, ifsc: 'HDFC1001234' }), 'IFSC should be 11 characters, like HDFC0001234');
assert.equal(bankProblem({ ...bank, accountType: 'Loan' }), 'Select A/C Type');
assert.equal(bankProblem({ ...bank, accountNo: '' }), 'Enter A/C No');
assert.equal(bankProblem({ ...bank, accountName: '' }), 'Enter Bene Name');
assert.deepEqual(listOf('[1,2]'), [1, 2]);
assert.deepEqual(listOf('oops', {}), {});
assert.deepEqual(listOf(null), []);
console.log('Ledger Account rules: 62 checks pass');
