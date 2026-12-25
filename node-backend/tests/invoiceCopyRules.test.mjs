// Invoice tab: Copy Invoice From Other Job and Read Excel (frontend/src/utils/invoiceCopyRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  copiedInvoices,
  copyProblem,
  copyRowsOf,
  INVOICE_SHEET_COLUMNS,
  INVOICE_SHEET_SAMPLE,
  invoiceSheetRows,
} from '../../frontend/src/utils/invoiceCopyRules.js';

const job = {
  invoices: [
    {
      id: 71,
      exportJobId: 9,
      invoiceNo: 'OLD-1',
      invoiceDate: '2026-11-01',
      invoiceValue: '1000',
      currency: 'usd',
      buyerName: 'ACME',
      items: [
        {
          id: 501,
          exportInvoiceId: 71,
          itemSr: 1,
          desc: 'SHIRTS',
          qty: '10',
          eSanchitList: [{ irn: 'X' }],
          suppDocs: 'Y',
          swInfos: [{ a: 1 }],
        },
        { id: 502, exportInvoiceId: 71, itemSr: 2, desc: 'TROUSERS', qty: '5', eSanchitList: [] },
      ],
    },
    { id: 72, exportJobId: 9, no: 'OLD-2', date: '2026-11-02', value: '250', currency: 'EUR', items: [] },
  ],
  licenseItems: [
    { id: 9001, exportJobId: 9, itemId: 501, invNo: '1', itemNo: '1', regNo: 'REG1' },
    { id: 9002, exportJobId: 9, invNo: '1', itemNo: '2', regNo: 'REG2' },
    { id: 9003, exportJobId: 9, invNo: '2', itemNo: '1', regNo: 'OTHER' },
  ],
};

// ---- Copy Invoice From Other Job
test('the invoices of the other job, with the boxes to give each copy', () => {
  assert.deepEqual(copyRowsOf(job), [
    {
      key: 0,
      serial: 1,
      oldNo: 'OLD-1',
      oldDate: '2026-11-01',
      no: '',
      date: '',
      value: '1000',
      currency: 'USD',
      buyer: 'ACME',
      itemCount: 2,
    },
    {
      key: 1,
      serial: 2,
      oldNo: 'OLD-2',
      oldDate: '2026-11-02',
      no: '',
      date: '',
      value: '250',
      currency: 'EUR',
      buyer: '',
      itemCount: 0,
    },
  ]);
  assert.deepEqual(copyRowsOf(null), []);
});

test('what has to be right before the ticked invoices are copied', () => {
  const rows = copyRowsOf(job);
  assert.equal(copyProblem(rows, [], []), 'Please select at least one invoice');
  assert.match(copyProblem(rows, [0], []), /fill Invoice No, Invoice Date and Invoice Value/);
  const filled = [
    { ...rows[0], no: 'new-1', date: '2026-12-20' },
    { ...rows[1], no: 'NEW-1', date: '2026-12-20' },
  ];
  assert.equal(copyProblem(filled, [0], []), '');
  assert.equal(copyProblem(filled, [0], [{ invoiceNo: 'NEW-1' }]), 'Invoice No NEW-1 is already in this job');
  assert.equal(copyProblem(filled, [0, 1], []), 'Invoice No NEW-1 is already in this job'); // the same number on two copies
  assert.equal(copyProblem([{ ...filled[0], value: '0' }], [0], []), 'Invalid Invoice Value for Inv Sr No 1');
  assert.match(copyProblem([{ ...filled[0], no: 'X'.repeat(18) }], [0], []), /longer than 17 characters/);
  // a row that is not ticked is not looked at
  assert.equal(copyProblem([filled[0], rows[1]], [0], []), '');
});

const picked = () => [{ ...copyRowsOf(job)[0], no: 'new-9', date: '2026-12-20', value: '1200' }];
const ids = () => {
  let next = 100;
  return () => next++;
};

test('an invoice copied alone: new number, date and value, no ids of the other job, no items', () => {
  const copy = copiedInvoices({
    job,
    rows: picked(),
    pickedKeys: [0],
    firstSerial: 3,
    firstInvoiceId: 8,
    newItemId: ids(),
  });
  assert.equal(copy.invoices.length, 1);
  const [invoice] = copy.invoices;
  assert.equal(invoice.id, 8);
  assert.equal(invoice.no, 'NEW-9');
  assert.equal(invoice.invoiceNo, 'NEW-9');
  assert.equal(invoice.invoiceDate, '2026-12-20');
  assert.equal(invoice.invoiceValue, '1200');
  assert.equal(invoice.currency, 'usd'); // the rest of the invoice is as it was
  assert.equal('exportJobId' in invoice, false);
  assert.equal('items' in invoice, false);
  assert.deepEqual(copy.items, []);
  assert.deepEqual(copy.licenceRows, []);
});

test('with All Items the goods come along, the e-Sanchit documents and licences only when asked', () => {
  const plain = copiedInvoices({
    job,
    rows: picked(),
    pickedKeys: [0],
    firstSerial: 3,
    firstInvoiceId: 8,
    newItemId: ids(),
    withItems: true,
  });
  assert.deepEqual(
    plain.items.map((item) => [item.id, item.invSr, item.itemSr, item.desc, item.suppDocs, item.eSanchitList.length]),
    [
      [100, 3, 1, 'SHIRTS', 'N', 0],
      [101, 3, 2, 'TROUSERS', 'N', 0],
    ],
  );
  assert.deepEqual(plain.items[0].swInfos, [{ a: 1 }]); // what is about the goods stays
  assert.equal('exportInvoiceId' in plain.items[0], false);
  assert.deepEqual(plain.licenceRows, []);

  const full = copiedInvoices({
    job,
    rows: picked(),
    pickedKeys: [0],
    firstSerial: 3,
    firstInvoiceId: 8,
    newItemId: ids(),
    withItems: true,
    withDocs: true,
    withLicences: true,
  });
  assert.equal(full.items[0].suppDocs, 'Y');
  assert.equal(full.items[0].eSanchitList.length, 1);
  // the licence rows of the copied items, under the new invoice serial and the new item ids; not the other invoice's
  assert.deepEqual(full.licenceRows, [
    { itemId: 100, invNo: '3', itemNo: '1', regNo: 'REG1' },
    { itemId: 101, invNo: '3', itemNo: '2', regNo: 'REG2' },
  ]);
  // the job read from the server is left as it was
  assert.equal(job.invoices[0].items[0].id, 501);
});

// ---- Read Excel
test('the sample sheet has a cell for every column', () => {
  assert.equal(INVOICE_SHEET_SAMPLE.length, INVOICE_SHEET_COLUMNS.length);
  assert.equal(new Set(INVOICE_SHEET_COLUMNS.map(([heading]) => heading)).size, INVOICE_SHEET_COLUMNS.length);
});

test('a sheet row becomes an invoice of the form', () => {
  const sample = Object.fromEntries(
    INVOICE_SHEET_COLUMNS.map(([heading], index) => [heading, INVOICE_SHEET_SAMPLE[index]]),
  );
  const [row] = invoiceSheetRows([sample], (cell) => (cell === '20-12-2026' ? '2026-12-20' : String(cell)));
  assert.equal(row.rowNo, 2);
  assert.equal(row.natureOfContract, 'CIF');
  assert.equal(row.igstBasedOn, 'CIF');
  assert.equal(row.consigneeSame, 'Y');
  assert.equal(row.problem, '');
  assert.deepEqual(row.formData, {
    commType: 'FOB',
    no: 'EXP/26-27/001',
    date: '2026-12-20',
    value: '12500',
    currency: 'USD',
    pymtNature: 'AP',
    pymtPeriod: '0',
    contractNo: 'PO-4521',
    freightCurr: 'USD',
    freightAmount: '350',
    insuranceRate: '0.1',
    termPlace: 'MADRID',
  });
});

test('headings are found whatever their spacing or case; empty lines are passed over', () => {
  const rows = invoiceSheetRows([
    {
      ' invoice  no ': 'a-1',
      Invoice_Value: '1,250.50',
      'Nature Of Contract': 'cf',
      'Buyer Name': 'Other Buyer',
      'buyer address1': 'street 1',
    },
    { 'INVOICE NO': '   ', 'INVOICE VALUE': '' },
    { 'INVOICE NO': 'A-2' },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].formData.no, 'A-1');
  assert.equal(rows[0].formData.value, '1250.50');
  assert.equal(rows[0].natureOfContract, 'CF');
  assert.equal(rows[0].consigneeSame, 'N');
  assert.equal(rows[0].formData.buyer, 'OTHER BUYER');
  assert.deepEqual(rows[0].buyerDetails, {
    name: 'OTHER BUYER',
    address1: 'STREET 1',
    address2: '',
    address3: '',
    address4: '',
    city: '',
  });
  // a row that names no contract is FOB, as a new invoice of the form
  assert.equal(rows[1].rowNo, 4);
  assert.equal(rows[1].natureOfContract, 'FOB');
});

test('a row says what it gets wrong itself', () => {
  assert.match(
    invoiceSheetRows([{ 'INVOICE NO': 'A', 'NATURE OF CONTRACT': 'DAP' }])[0].problem,
    /must be FOB, CI, CIF or CF/,
  );
  assert.match(
    invoiceSheetRows([{ 'INVOICE NO': 'A', 'IGST BASED ON': 'XYZ' }])[0].problem,
    /must be CIF, FOB or MANUAL/,
  );
  assert.equal(invoiceSheetRows([{ 'INVOICE NO': 'A', 'IGST BASED ON': 'man' }])[0].igstBasedOn, 'MANUAL');
  assert.match(invoiceSheetRows([{ 'INVOICE NO': 'A', 'COMMISSION ON': 'CFR' }])[0].problem, /must be FOB or CIF/);
});
