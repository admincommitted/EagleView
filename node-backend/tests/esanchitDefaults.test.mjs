// How the e-Sanchit window starts a new document. Run: node --test tests/esanchitDefaults.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consigneeParty,
  exporterParty,
  invoiceOfItem,
  newDocumentDefaults,
  partyAs,
} from '../../frontend/src/utils/esanchitDefaults.js';

const job = {
  shipperIec: 'AAACD1234A',
  shipperName: 'DEMO EXPORTS PRIVATE LIMITED',
  shipperAddress1: 'PLOT NO. 154 M, SECTOR-7,',
  shipperAddress2: 'PHASE-2, IMT MANESAR',
  shipperCity: 'GURGAON',
  shipperPin: '122050',
  consigneeName: 'DEMO BUYER INC',
  consigneeAddress1: '100 SAMPLE STREET',
  consigneeAddress2: 'SUITE 4',
  consigneeAddress3: 'CHICAGO',
  invoices: [
    { no: 'INV-1', date: '2026-12-20' },
    { no: 'INV-2', date: '2026-12-22' },
  ],
};

test('a new document is issued by the exporter, in the name of the consignee, for the invoice', () => {
  const form = newDocumentDefaults(job, '2026-12-20');
  assert.equal(form.issuerName, 'DEMO EXPORTS PRIVATE LIMITED');
  assert.equal(form.issuerCode, 'AAACD1234A');
  assert.equal(form.issuerAddress1, 'PLOT NO. 154 M, SECTOR-7,');
  assert.equal(form.issuerAddress2, 'PHASE-2, IMT MANESAR');
  assert.equal(form.issuerCity, 'GURGAON');
  assert.equal(form.issuerPin, '122050');
  assert.equal(form.beneficiaryName, 'DEMO BUYER INC');
  assert.equal(form.beneficiaryAddress1, '100 SAMPLE STREET');
  assert.equal(form.beneficiaryAddress2, 'SUITE 4');
  // the consignee has no code, city or PIN box of its own on the job: those stay for the operator
  assert.equal(form.beneficiaryCode, '');
  assert.equal(form.beneficiaryCity, '');
  assert.equal(form.beneficiaryPin, '');
  assert.equal(form.docFor, 'Invoice');
  assert.equal(form.issueDate, '2026-12-20');
  assert.equal(form.placeOfIssue, 'GURGAON');
});

test('a job with no exporter or consignee yet gives empty boxes, never "undefined"', () => {
  const form = newDocumentDefaults({}, '');
  assert.ok(Object.values(form).every((value) => typeof value === 'string'));
  assert.equal(form.issuerName, '');
  assert.equal(form.beneficiaryName, '');
  assert.equal(form.issueDate, '');
  assert.equal(form.docFor, 'Invoice');
  assert.deepEqual(newDocumentDefaults(undefined).issuerName, '');
});

test('the issue date is the date of the invoice the item belongs to', () => {
  assert.equal(invoiceOfItem(job, 2).date, '2026-12-22');
  assert.equal(invoiceOfItem(job, '1').no, 'INV-1');
  assert.equal(invoiceOfItem(job, '').no, 'INV-1');
  assert.equal(invoiceOfItem(job, 5), null);
  assert.equal(invoiceOfItem({}, 1), null);
});

test('the "Same as ..." buttons fill one party box and leave the other alone', () => {
  assert.deepEqual(Object.keys(partyAs('beneficiary', exporterParty(job))), [
    'beneficiaryCode',
    'beneficiaryName',
    'beneficiaryAddress1',
    'beneficiaryAddress2',
    'beneficiaryCity',
    'beneficiaryPin',
  ]);
  assert.equal(partyAs('issuer', consigneeParty(job)).issuerName, 'DEMO BUYER INC');
});
