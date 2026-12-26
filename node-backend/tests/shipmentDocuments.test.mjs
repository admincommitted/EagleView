import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shipmentTextPart, tidyShipment } from '../src/modules/ai-search/ai-extractor/shipmentDocuments.js';

test('the mail text and the Excel sheets become one block, the mail first', () => {
  const text = shipmentTextPart({
    mailText: 'Kindly use AD code 6680002',
    sheets: JSON.stringify([{ name: 'INV.xlsx', text: 'Invoice No | 25' }]),
  });
  assert.match(text, /^TEXT OF THE CLIENT'S MAIL:\nKindly use AD code 6680002/);
  assert.match(text, /EXCEL FILE "INV.xlsx"[^\n]*\nInvoice No \| 25$/);
});

test('nothing to read gives an empty text, and sheets that are not a list are left out', () => {
  assert.equal(shipmentTextPart({}), '');
  assert.equal(shipmentTextPart({ mailText: '  ', sheets: 'not json' }), '');
  assert.equal(shipmentTextPart({ sheets: [{ name: 'A', text: '' }] }), '');
});

test('a very long mail is cut and says so', () => {
  const text = shipmentTextPart({ mailText: 'x'.repeat(30000) });
  assert.ok(text.length < 21000);
  assert.match(text, /\[cut here - the text is longer\]$/);
});

test('an answer always comes back with invoices, items and notes as lists', () => {
  const tidy = tidyShipment({ exporter: null, invoices: [{ invoiceNo: 'A1' }, null], notes: [' check AD code ', ''] });
  assert.deepEqual(tidy.exporter, {});
  assert.equal(tidy.invoices.length, 2);
  assert.deepEqual(tidy.invoices[0].items, []);
  assert.deepEqual(tidy.notes, ['check AD code']);
  assert.deepEqual(tidyShipment('nonsense').invoices, []);
});

test('an answer in the one-invoice shape is taken as one invoice', () => {
  const tidy = tidyShipment({ invoiceNo: 'ERX/1', currency: 'EUR', items: [{ desc: 'LENS', qty: 2 }] });
  assert.equal(tidy.invoices.length, 1);
  assert.equal(tidy.invoices[0].invoiceNo, 'ERX/1');
  assert.equal(tidy.invoices[0].items[0].desc, 'LENS');
});
