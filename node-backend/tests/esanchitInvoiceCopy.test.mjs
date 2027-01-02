// "Copy to all invoices" of the e-Sanchit window: the documents kept for one invoice go on the other invoices of the
// job, once per invoice, and the checks then find the invoice document on every invoice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  copyToOtherInvoices,
  invoiceDocumentsOf,
  invoiceSerialsOf,
} from '../../frontend/src/utils/esanchitInvoiceCopy.js';
import { invoicesWithoutDocument } from '../src/utils/customs/sbDocumentChecks.js';

const doc = (irn, docCode, docFor = 'Invoice') => ({
  id: `d-${irn}-${docCode}`,
  irn,
  docCode,
  docFor,
  issuerName: 'EXPORTER',
  file: { name: 'a.pdf' },
});
const item = (invSr, itemSr, eSanchitList = []) => ({
  id: `i-${invSr}-${itemSr}`,
  invSr,
  itemSr,
  eSanchitList,
  suppDocs: eSanchitList.length ? 'Y' : 'N',
});
let counter = 0;
const newId = () => `new-${++counter}`;
const INVOICE = doc('2027010200101871', '380000');
const PACKING = doc('2027010200101872', '271000');

test('the invoices of the job, and which rows of the window can be copied', () => {
  assert.deepEqual(invoiceSerialsOf([item(3, 1), item(1, 2), item(1, 1), item('2', 1), { itemSr: 1 }]), [1, 2, 3]);
  assert.deepEqual(invoiceSerialsOf(undefined), []);
  const rows = [
    INVOICE,
    doc('', '380000'),
    doc('2027010200101873', '001000', 'SB'),
    doc('2027010200101874', '165000', 'Item'),
    PACKING,
  ];
  assert.deepEqual(invoiceDocumentsOf(rows), [INVOICE, PACKING]);
});

test('every other invoice gets the documents once, on its first item', () => {
  const items = [item(1, 1, [INVOICE, PACKING]), item(1, 2), item(2, 2), item(2, 1), item(3, 1)];
  const { items: next, copied } = copyToOtherInvoices({ items, fromInvoice: 1, documents: [INVOICE, PACKING], newId });
  assert.deepEqual(copied, [
    { invoice: 2, count: 2 },
    { invoice: 3, count: 2 },
  ]);
  const listOf = (invSr, itemSr) => next.find((one) => one.invSr === invSr && one.itemSr === itemSr).eSanchitList;
  assert.deepEqual(
    listOf(2, 1).map((one) => [one.irn, one.docCode, one.docFor]),
    [
      [INVOICE.irn, '380000', 'Invoice'],
      [PACKING.irn, '271000', 'Invoice'],
    ],
  );
  assert.deepEqual(listOf(2, 2), []);
  assert.equal(listOf(3, 1).length, 2);
  assert.equal(next.find((one) => one.invSr === 2 && one.itemSr === 1).suppDocs, 'Y');
  // the rows are copies with ids of their own and without the PDF of the window; the first invoice is not touched
  assert.equal(
    listOf(2, 1).every((one) => /^new-/.test(one.id) && one.file === undefined),
    true,
  );
  assert.equal(next[0], items[0]);
  assert.equal(next[1], items[1]);
  assert.equal(next[2], items[2]);
  assert.equal(items[3].eSanchitList.length, 0); // the list handed in is not changed

  // pressed a second time nothing is added
  const again = copyToOtherInvoices({ items: next, fromInvoice: 1, documents: [INVOICE, PACKING], newId });
  assert.deepEqual(again.copied, []);
  assert.equal(again.items, next);
});

test('an invoice that has a document already keeps it; only what is missing is added', () => {
  const ownInvoice = doc('2027010200109999', '380000');
  const items = [
    item(1, 1, [INVOICE]),
    item(2, 1, [ownInvoice, { ...PACKING, id: 'kept' }]),
    item(3, 1, JSON.stringify([{ ...INVOICE, docFor: 'Item' }])),
  ];
  const { items: next, copied } = copyToOtherInvoices({ items, fromInvoice: 1, documents: [INVOICE, PACKING], newId });
  // invoice 2 lacks this IRN of the invoice; invoice 3 has it for an item only, which is another row of the file
  assert.deepEqual(copied, [
    { invoice: 2, count: 1 },
    { invoice: 3, count: 2 },
  ]);
  assert.deepEqual(
    next[1].eSanchitList.map((one) => one.irn),
    [ownInvoice.irn, PACKING.irn, INVOICE.irn],
  );
  assert.deepEqual(
    next[2].eSanchitList.map((one) => one.docFor),
    ['Item', 'Invoice', 'Invoice'],
  );
});

test('rows that are not for the invoice, or have no IRN, are never copied; one invoice has nowhere to copy to', () => {
  const items = [item(1, 1), item(2, 1)];
  const none = copyToOtherInvoices({
    items,
    fromInvoice: 1,
    documents: [doc('', '380000'), doc('2027010200101873', '001000', 'SB')],
    newId,
  });
  assert.deepEqual(none.copied, []);
  assert.equal(none.items, items);
  assert.deepEqual(
    copyToOtherInvoices({ items: [item(1, 1), item(1, 2)], fromInvoice: 1, documents: [INVOICE], newId }).copied,
    [],
  );
  // opened from an item of invoice 2: invoice 1 gets it
  assert.deepEqual(copyToOtherInvoices({ items, fromInvoice: '2', documents: [INVOICE], newId }).copied, [
    { invoice: 1, count: 1 },
  ]);
});

test('after the copy the Shipping Bill has the invoice document on every invoice', () => {
  const items = [item(1, 1, [INVOICE]), item(2, 1), item(3, 1)];
  // the rows of the file, as the builder writes a document for the invoice: its invoice, item 0
  const fileRows = (list) =>
    list.flatMap((one) =>
      one.eSanchitList.map((row) => ({
        invoiceSerialNumber: one.invSr,
        itemSerialNumber: 0,
        documentTypeCode: row.docCode,
      })),
    );
  assert.equal(invoicesWithoutDocument([1, 2, 3], fileRows(items)).length, 2);
  const { items: next } = copyToOtherInvoices({ items, fromInvoice: 1, documents: [INVOICE], newId });
  assert.deepEqual(invoicesWithoutDocument([1, 2, 3], fileRows(next)), []);
});
