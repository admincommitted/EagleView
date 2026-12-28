// The e-Sanchit window asks before it closes with documents that were not kept
// (frontend/src/utils/esanchitChanges.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { documentListKey, unkeptDocumentsMessage } from '../../frontend/src/utils/esanchitChanges.js';

const invoice = { id: 'd1', irn: '2026122600000001', docCode: '380000', docFor: 'Invoice' };
const packingList = { id: 'd2', irn: '2026122600000001', docCode: '271000', docFor: 'Invoice' };
const emptyForm = { irn: '', docCode: '', issuerName: 'DEMO EXPORTS', placeOfIssue: 'NEW DELHI' };

test('nothing is asked when the window is closed as it opened', () => {
  const opened = documentListKey([invoice]);
  assert.equal(unkeptDocumentsMessage(opened, [invoice], emptyForm), '');
  assert.equal(unkeptDocumentsMessage(documentListKey([]), [], emptyForm), '');
  // the issuing party and the place are filled by the window itself: they are not something the operator typed
  assert.equal(unkeptDocumentsMessage(documentListKey(undefined), [], { ...emptyForm, beneficiaryName: 'X' }), '');
});

test('a document added, changed or taken out is asked about', () => {
  const opened = documentListKey([invoice]);
  assert.match(unkeptDocumentsMessage(opened, [invoice, packingList], emptyForm), /list of documents was changed/);
  assert.match(unkeptDocumentsMessage(opened, [], emptyForm), /list of documents was changed/);
  assert.match(
    unkeptDocumentsMessage(opened, [{ ...invoice, refNo: 'INV-1' }], emptyForm),
    /list of documents was changed/,
  );
});

test('a document typed in the form but not added is asked about', () => {
  const opened = documentListKey([invoice]);
  assert.match(
    unkeptDocumentsMessage(opened, [invoice], { ...emptyForm, irn: '2026122600000009' }),
    /not added to the list/,
  );
  assert.match(unkeptDocumentsMessage(opened, [invoice], { ...emptyForm, docCode: '380000' }), /not added to the list/);
  assert.match(
    unkeptDocumentsMessage(opened, [invoice], { ...emptyForm, file: { name: 'invoice.pdf' } }),
    /not added to the list/,
  );
  assert.match(
    unkeptDocumentsMessage(opened, [invoice, packingList], { ...emptyForm, irn: '2026122600000009' }),
    /changed, and the document typed in the form/,
  );
});

test('a picked PDF counts by its name', () => {
  const withPdf = (name) => [{ id: 'd3', docCode: '999000', file: { name } }];
  assert.equal(documentListKey(withPdf('a.pdf')), documentListKey(withPdf('a.pdf')));
  assert.notEqual(documentListKey(withPdf('a.pdf')), documentListKey(withPdf('b.pdf')));
});
