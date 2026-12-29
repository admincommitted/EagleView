// A mail with more papers than the AI reads in one go: how the files are split, how the invoices of the parts are
// listed, and how the reading is kept for the next jobs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  forgetReading,
  invoicesOfParts,
  isSharedPaper,
  keepReading,
  keptReadingOf,
  markInvoicePut,
  nextInvoiceToPut,
  noInvoiceNote,
  papersLine,
  partNote,
  readingParts,
} from '../../frontend/src/utils/shipmentReadParts.js';

test('fifteen invoices of one mail are read in two parts, in the order they came', () => {
  const names = [
    '2162',
    '0503',
    '0509',
    '0510',
    '0511',
    '2143',
    '2147',
    '2150',
    '2153',
    '2156',
    '2157',
    '2158',
    '2159',
    '2160',
    '2161',
  ].map((number) => `${number}.pdf`);
  const parts = readingParts(names);
  assert.deepEqual(parts, [
    [0, 1, 2, 3, 4, 5, 6, 7],
    [8, 9, 10, 11, 12, 13, 14],
  ]);
  // eight files or fewer are one reading, and no file is nothing to read
  assert.deepEqual(readingParts(['a.pdf', 'b.pdf']), [[0, 1]]);
  assert.deepEqual(readingParts([]), []);
});

test('the files of one invoice stay in one part: they share the number in their name', () => {
  const names = [
    'Export Invoice 0511.pdf',
    'Export Invoice 0512.pdf',
    'Export Invoice 0513.pdf',
    '0511.pdf',
    'Packing List 0511.xlsx',
    '0512.pdf',
    'Packing List 0512.xlsx',
    '0513.pdf',
    'Packing List 0513.xlsx',
  ];
  const parts = readingParts(names, 4);
  assert.deepEqual(parts, [
    [0, 3, 4],
    [1, 5, 6],
    [2, 7, 8],
  ]);
  // small groups fill a part together; names without a number stand alone
  assert.deepEqual(
    readingParts(['inv 100.pdf', 'pl 100.pdf', 'inv 200.pdf', 'pl 200.pdf', 'letter.pdf', 'scan.jpeg'], 4),
    [
      [0, 1, 2, 3],
      [4, 5],
    ],
  );
  // a short number ("page 2") joins nothing
  assert.deepEqual(readingParts(['a 2.pdf', 'b 2.pdf', 'c 2.pdf'], 2), [[0, 1], [2]]);
  // more files of one number than a reading takes are cut where it is full
  assert.deepEqual(readingParts(['x 777 a.pdf', 'x 777 b.pdf', 'x 777 c.pdf'], 2), [[0, 1], [2]]);
});

test('the AI is told that it reads a part, and nothing is said for a single reading', () => {
  assert.equal(partNote(1, 1), '');
  assert.match(
    partNote(2, 3),
    /^\[These files are part 2 of 3 of the papers of this mail\..*give only the invoices whose papers are among these files\.\]\n\n$/,
  );
});

test('every invoice of the parts is listed once, with what tells it apart', () => {
  const parts = [
    {
      data: {
        consignee: { name: 'TOP BUYER' },
        invoices: [
          {
            invoiceNo: 'ERX/26/DEC/0503',
            invoiceDate: '2026-12-26',
            currency: 'EUR',
            totalValue: 100,
            incoterm: 'EXW',
            items: [{}, {}],
            consignee: { name: 'NIKA OPTICS GMBH' },
          },
          // named only by the mail in this part: no items
          { invoiceNo: 'DLX/26/DEC/2153', items: [] },
          { invoiceNo: '', items: [{}] },
        ],
      },
    },
    { data: { invoices: [{ invoiceNo: 'dlx-26-dec-2153', currency: 'USD', totalValue: 55, items: [{}] }] } },
  ];
  const rows = invoicesOfParts(parts);
  assert.deepEqual(
    rows.map((row) => row.key),
    ['0:0', '0:2', '1:0'],
  );
  assert.deepEqual(rows[0], {
    key: '0:0',
    part: 0,
    index: 0,
    invoiceNo: 'ERX/26/DEC/0503',
    invoiceDate: '2026-12-26',
    currency: 'EUR',
    totalValue: 100,
    incoterm: 'EXW',
    itemCount: 2,
    consignee: 'NIKA OPTICS GMBH',
  });
  // an invoice with no consignee of its own shows the one of its part
  assert.equal(rows[1].consignee, 'TOP BUYER');
  assert.equal(rows[2].invoiceNo, 'dlx-26-dec-2153');
  assert.deepEqual(invoicesOfParts([]), []);
  assert.deepEqual(invoicesOfParts([{ data: {} }, null]), []);
});

test('the reading is kept for the user who read it, with the invoices that went into a job', () => {
  forgetReading();
  assert.equal(keptReadingOf(7), null);
  keepReading(7, { parts: [{ data: { invoices: [{ invoiceNo: 'A' }, { invoiceNo: 'B' }] } }], put: {} }, 1000);
  assert.equal(keptReadingOf(7, 2000).parts.length, 1);
  // another user of the same browser does not get it, and after four hours nobody does
  assert.equal(keptReadingOf(8, 2000), null);
  assert.equal(keptReadingOf(7, 1000 + 4 * 60 * 60 * 1000 + 1), null);
  // an invoice put in a job is noted, and the next one to put is the first without a note
  const rows = invoicesOfParts(keptReadingOf(7, 2000).parts);
  assert.equal(nextInvoiceToPut(rows, keptReadingOf(7, 2000).put).key, '0:0');
  const put = markInvoicePut('0:0', { jobNo: 'EXP/DEL/26/1006' }, 3000);
  assert.deepEqual(put, { '0:0': { jobNo: 'EXP/DEL/26/1006', at: 3000 } });
  assert.equal(nextInvoiceToPut(rows, keptReadingOf(7, 4000).put).key, '0:1');
  markInvoicePut('0:1', {}, 5000);
  assert.equal(nextInvoiceToPut(rows, keptReadingOf(7, 6000).put).key, '0:0');
  assert.equal(nextInvoiceToPut([], {}), null);
  forgetReading();
  assert.equal(keptReadingOf(7, 6000), null);
  assert.deepEqual(markInvoicePut('0:0', {}), {});
});

test('an SLI without an invoice number is read with every part, so each invoice gets what it says', () => {
  assert.equal(isSharedPaper('SLI.pdf'), true);
  assert.equal(isSharedPaper("Shipper's Letter of Instruction.pdf"), true);
  assert.equal(isSharedPaper('Shipping_Instructions-Dec.PDF'), true);
  assert.equal(isSharedPaper('Annexure A.pdf'), true);
  // an SLI of one invoice goes with that invoice by its number, and other names are not shared
  assert.equal(isSharedPaper('SLI 0511.pdf'), false);
  assert.equal(isSharedPaper('Slice chart.pdf'), false);
  assert.equal(isSharedPaper('Packing List.pdf'), false);
  const names = ['inv 101.pdf', 'inv 102.pdf', 'SLI.pdf', 'inv 103.pdf', 'inv 104.pdf', 'inv 105.pdf'];
  // three files a reading: the SLI takes one place in each part
  assert.deepEqual(readingParts(names, 3), [
    [0, 1, 2],
    [3, 4, 2],
    [5, 2],
  ]);
  // everything fits in one reading: the SLI is simply one of the files
  assert.deepEqual(readingParts(names, 8), [[0, 1, 2, 3, 4, 5]]);
  // an SLI with the invoice number stays with its invoice
  assert.deepEqual(readingParts(['inv 101.pdf', 'inv 102.pdf', 'SLI 102.pdf', 'inv 103.pdf'], 2), [[0], [1, 2], [3]]);
});

test('an invoice and its packing list stay together when the packing lists also carry one booking number', () => {
  // the real mail of 26-Dec-2026: "E237 ... Invoice 21 Boxes" and "E237 ... Packing List IBR5770628", fifteen pairs
  const names = [237, 238, 239, 240, 241, 242, 243, 244, 245, 246].flatMap((number) => [
    `E${number} US TikTok Invoice 21 Boxes.pdf`,
    `E${number} US TikTok Packing List IBR5770628.pdf`,
  ]);
  const parts = readingParts(names);
  assert.deepEqual(parts, [
    [0, 1, 2, 3, 4, 5, 6, 7],
    [8, 9, 10, 11, 12, 13, 14, 15],
    [16, 17, 18, 19],
  ]);
  // a pair is never cut: every part holds the invoice and the packing list of the same number
  for (const part of parts) assert.equal(part.length % 2, 0);
  // the number two files share wins over one that only stands in a single name
  assert.deepEqual(
    readingParts(['INV 500 ref 99123.pdf', 'PL 500.pdf', 'INV 501 ref 99124.pdf', 'PL 501.pdf', 'x.pdf'], 2),
    [[0, 1], [2, 3], [4]],
  );
});

test('the papers of an invoice are one line, a file named once; and an invoice with no invoice among them is said', () => {
  const papers = [
    { file: 'EXP 22.pdf', kind: 'commercial invoice' },
    { file: 'EXP 22.pdf', kind: 'packing list' },
    { file: 'EXP 22.pdf', kind: 'packing list' },
    { file: 'SLI.pdf', kind: 'SLI' },
    { file: 'scan.jpeg', kind: '' },
    { kind: 'no file' },
  ];
  assert.equal(papersLine(papers), 'EXP 22.pdf (commercial invoice, packing list), SLI.pdf (SLI), scan.jpeg');
  assert.equal(papersLine([]), '');
  assert.equal(papersLine(undefined), '');
  assert.equal(noInvoiceNote(papers), '');
  assert.equal(noInvoiceNote([{ file: '2161SYS.pdf', kind: 'GST tax invoice (e-invoice)' }]), '');
  assert.equal(
    noInvoiceNote([{ file: '0503.pdf', kind: 'UPS waybill' }]),
    "None of the papers of this invoice is an invoice (0503.pdf (UPS waybill)), so its value and items are not here. Read the client's mail that carries the invoice - together with these papers if they belong to it.",
  );
  // no papers named by the AI: nothing is claimed
  assert.equal(noInvoiceNote([]), '');
  assert.equal(noInvoiceNote(undefined), '');
});
