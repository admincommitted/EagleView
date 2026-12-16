// Rules of GSTR 2 that need no database: reading the GST portal's JSON, the GST break-up of a bill in the books,
// the pairing of the two sides and the Variance filters of the screen.
// Run: node tests/gstr2Rules.test.mjs
import assert from 'node:assert/strict';
import {
  NOT_JSON,
  billKey,
  bookDocumentOf,
  cleanGstr2Query,
  filterGstr2Rows,
  gstr2QueryProblem,
  gstr2SummaryOf,
  gstr2TotalsOf,
  isoDateOf,
  pairDocuments,
  portalFileOf,
} from '../src/modules/account/hub/gstr2/gstr2Rules.js';

let checks = 0;
const same = (actual, expected, message) => {
  checks += 1;
  assert.deepEqual(actual, expected, message);
};
const refused = (work, message) => {
  checks += 1;
  assert.throws(work, { message });
};

// ---- dates and invoice numbers
same(['24-11-2026', '4/1/2026', '2026-11-24T10:00:00', '24.11.2026', 'Nov 24', ''].map(isoDateOf), [
  '2026-11-24',
  '2026-01-04',
  '2026-11-24',
  '2026-11-24',
  '',
  '',
]);
same(['INV/001', 'inv-1', '0012', ' ab 7 ', '2026/0045', 'A/100', 'X0'].map(billKey), [
  'INV1',
  'INV1',
  '12',
  'AB7',
  '202645',
  'A100',
  'X0',
]);

// ---- the file: what is not JSON is refused in the words of the iCAFFE screen
refused(() => portalFileOf('GSTIN,Invoice'), NOT_JSON);
refused(() => portalFileOf('[1, 2]'), NOT_JSON);
refused(() => portalFileOf(''), NOT_JSON);
same(portalFileOf('{"gstin":"07aaacc1111c1z1","fp":"112026"}'), {
  gstin: '07AAACC1111C1Z1',
  period: '112026',
  documents: [],
});

// ---- GSTR-2B: sections under data.docdata, figures on the items, a credit note against the purchases
const gstr2b = {
  chksum: 'x',
  data: {
    gstin: '07AAACC1111C1Z1',
    rtnprd: '112026',
    docdata: {
      b2b: [
        {
          ctin: '27aaacx1234b1z9',
          trdnm: 'XYZ AIRLINES',
          inv: [
            {
              inum: 'XYZ-55',
              dt: '10-11-2026',
              val: 11800,
              itcavl: 'Y',
              items: [
                { num: 1, rt: 18, txval: 6000, igst: 1080, cgst: 0, sgst: 0, cess: 0 },
                { num: 2, rt: 18, txval: 4000, igst: 720, cgst: 0, sgst: 0, cess: 0 },
              ],
            },
            { inum: 'XYZ-56', dt: '12-11-2026', itcavl: 'N', items: [{ txval: 1000, cgst: 90, sgst: 90 }] },
          ],
        },
      ],
      cdnr: [
        {
          ctin: '27AAACX1234B1Z9',
          trdnm: 'XYZ AIRLINES',
          nt: [
            { ntnum: 'CN-7', typ: 'C', dt: '20-11-2026', val: 1180, items: [{ txval: 1000, igst: 180 }] },
            { ntnum: 'DN-2', typ: 'D', dt: '21-11-2026', val: 590, items: [{ txval: 500, igst: 90 }] },
          ],
        },
      ],
    },
  },
};
const fileB = portalFileOf(JSON.stringify(gstr2b));
same([fileB.gstin, fileB.period, fileB.documents.length], ['07AAACC1111C1Z1', '112026', 4]);
same(fileB.documents[0], {
  ctin: '27AAACX1234B1Z9',
  supplier: 'XYZ AIRLINES',
  kind: 'Invoice',
  docNo: 'XYZ-55',
  docDate: '2026-11-10',
  value: 11800,
  taxable: 10000,
  igst: 1800,
  cgst: 0,
  sgst: 0,
  cess: 0,
  itcAvailable: true,
});
same(
  fileB.documents
    .slice(1)
    .map((doc) => [doc.kind, doc.docNo, doc.value, doc.taxable, doc.igst, doc.cgst, doc.itcAvailable]),
  [
    ['Invoice', 'XYZ-56', 1180, 1000, 0, 90, false],
    ['Credit Note', 'CN-7', -1180, -1000, -180, 0, true],
    ['Debit Note', 'DN-2', 590, 500, 90, 0, true],
  ],
  'a value the file leaves out is the taxable amount with its tax; a credit note is negative, a debit note is not',
);

// ---- GSTR-2A: no docdata, figures inside itm_det under their own names; an invoice without item rows
const gstr2a = {
  gstin: '07AAACC1111C1Z1',
  fp: '102026',
  b2b: [
    {
      ctin: '07AAACA1234B1Z5',
      inv: [
        {
          inum: 'A/9',
          idt: '05-10-2026',
          val: 2360,
          itms: [{ num: 1, itm_det: { rt: 18, txval: 2000, iamt: 0, camt: 180, samt: 180, csamt: 0 } }],
        },
        { inum: 'A/10', idt: '06-10-2026', val: 1180, txval: 1000, iamt: 180 },
      ],
    },
  ],
  cdn: [
    {
      ctin: '07AAACA1234B1Z5',
      nt: [{ nt_num: 'N1', ntty: 'C', nt_dt: '07-10-2026', val: 118, itms: [{ itm_det: { txval: 100, iamt: 18 } }] }],
    },
  ],
};
const fileA = portalFileOf('﻿' + JSON.stringify(gstr2a));
same(
  [
    fileA.period,
    ...fileA.documents.map((doc) => [
      doc.kind,
      doc.docNo,
      doc.docDate,
      doc.value,
      doc.taxable,
      doc.igst,
      doc.cgst,
      doc.sgst,
    ]),
  ],
  [
    '102026',
    ['Invoice', 'A/9', '2026-10-05', 2360, 2000, 0, 180, 180],
    ['Invoice', 'A/10', '2026-10-06', 1180, 1000, 180, 0, 0],
    ['Credit Note', 'N1', '2026-10-07', -118, -100, -18, 0, 0],
  ],
);
same(fileA.documents[0].supplier, '', 'GSTR-2A names no supplier');

// ---- the books: a bill typed in a purchase screen gives the figures of its own lines
const vendor = { dc: 'Cr', amount: 11600, ledgerId: 104, name: 'XYZ AIRLINES', gstin: '27aaacx1234b1z9' };
const tds = { dc: 'Cr', amount: 200, ledgerId: 106, name: 'TDS PAYABLE', gstin: null };
const typedBill = {
  id: 501,
  date: '2026-11-11T00:00:00',
  voucherNumber: 'PI/1',
  refNo: 'XYZ-55',
  totalAmount: 11800,
  baseType: 'Purchase',
  kind: 'bill',
  billNo: 'XYZ-55',
  billDate: '2026-11-10',
  screen: 'trade',
  entries: {
    kind: 'bill',
    lines: [
      { payRec: 'Pay', amount: 10500, sgstAmount: 0, cgstAmount: 0, igstAmount: 1890 },
      { payRec: 'Rec', amount: 500, sgstAmount: 0, cgstAmount: 0, igstAmount: 90 },
    ],
  },
};
same(bookDocumentOf(typedBill, [{ dc: 'Dr', amount: 10000, ledgerId: 12, name: 'FREIGHT EXPENSE' }, tds, vendor]), {
  voucherId: 501,
  voucherNumber: 'PI/1',
  voucherDate: '2026-11-11',
  billNo: 'XYZ-55',
  billDate: '2026-11-10',
  partyName: 'XYZ AIRLINES',
  gstins: ['27AAACX1234B1Z9'],
  kind: 'Invoice',
  taxable: 10000,
  cgst: 0,
  sgst: 0,
  igst: 1800,
  total: 11800,
});
// under reverse charge the invoice value is the taxable amount
const rcmBill = {
  ...typedBill,
  screen: 'nontradercm',
  entries: { lines: [{ payRec: 'Pay', amount: 1000, sgstAmount: 90, cgstAmount: 90, igstAmount: 0 }] },
};
same(((doc) => [doc.taxable, doc.cgst, doc.sgst, doc.total])(bookDocumentOf(rcmBill, [vendor])), [1000, 90, 90, 1000]);
// an older voucher: what stands on its SGST / CGST / IGST accounts; the vendor is the largest credit when no ledger has a GSTIN
const oldBill = {
  id: 502,
  date: '2026-10-06',
  voucherNumber: 'PV/7',
  refNo: 'a-9',
  totalAmount: 2360,
  baseType: 'Purchase',
};
const oldLines = [
  { dc: 'Dr', amount: 2000, ledgerId: 12, name: 'OFFICE RENT' },
  { dc: 'Dr', amount: 180, ledgerId: 108, name: 'Input SGST 9%' },
  { dc: 'Dr', amount: 180, ledgerId: 109, name: 'INPUT CGST' },
  { dc: 'Cr', amount: 160, ledgerId: 106, name: 'TDS PAYABLE' },
  { dc: 'Cr', amount: 2200, ledgerId: 150, name: 'LANDLORD' },
];
same(bookDocumentOf(oldBill, oldLines), {
  voucherId: 502,
  voucherNumber: 'PV/7',
  voucherDate: '2026-10-06',
  billNo: 'a-9',
  billDate: '2026-10-06',
  partyName: 'LANDLORD',
  gstins: [],
  kind: 'Invoice',
  taxable: 2000,
  cgst: 180,
  sgst: 180,
  igst: 0,
  total: 2360,
});
same(
  bookDocumentOf(oldBill, oldLines, new Map([[150, ['07aaaca1234b1z5', 'bad', '07AAACA1234B1Z5']]])).gstins,
  ['07AAACA1234B1Z5'],
  'the GSTINs of the ledger addresses count, each once',
);
// the vendor's credit note counts against the purchases
const creditNote = {
  id: 503,
  date: '2026-11-22',
  voucherNumber: 'DN/3',
  refNo: 'CN-7',
  totalAmount: 1180,
  baseType: 'Debit Note',
  kind: 'cn',
  billNo: 'CN-7',
  billDate: '20-11-2026',
};
const creditLines = [
  { dc: 'Dr', amount: 1180, ledgerId: 104, name: 'XYZ AIRLINES', gstin: '27AAACX1234B1Z9' },
  { dc: 'Cr', amount: 1000, ledgerId: 12, name: 'FREIGHT EXPENSE' },
  { dc: 'Cr', amount: 180, ledgerId: 110, name: 'INPUT IGST' },
];
same(
  ((doc) => [doc.kind, doc.partyName, doc.billDate, doc.taxable, doc.igst, doc.total])(
    bookDocumentOf(creditNote, creditLines),
  ),
  ['Credit Note', 'XYZ AIRLINES', '2026-11-20', -1000, -180, -1180],
);

// ---- the pairing
const portal = (ctin, docNo, docDate, taxable, cgst, sgst, igst, extra) => ({
  ctin,
  supplier: 'SUP ' + docNo,
  kind: 'Invoice',
  docNo,
  docDate,
  taxable,
  cgst,
  sgst,
  igst,
  cess: 0,
  value: taxable + cgst + sgst + igst,
  itcAvailable: true,
  period: '112026',
  ...extra,
});
const book = (voucherId, gstins, billNo, billDate, taxable, cgst, sgst, igst, extra) => ({
  voucherId,
  voucherNumber: 'PI/' + voucherId,
  voucherDate: billDate,
  billNo,
  billDate,
  partyName: 'BOOK ' + billNo,
  gstins,
  kind: 'Invoice',
  taxable,
  cgst,
  sgst,
  igst,
  total: taxable + cgst + sgst + igst,
  ...extra,
});
const X = '27AAACX1234B1Z9';
const Y = '07AAACA1234B1Z5';
const rows = pairDocuments(
  [
    portal(X, 'XYZ-55', '2026-11-10', 10000, 0, 0, 1800),
    portal(X, 'XYZ/0057', '2026-11-12', 1000, 90, 90, 0),
    portal(Y, 'A/9', '2026-11-05', 2000, 180, 180, 0),
    portal(Y, 'TYPO-1', '2026-11-08', 500, 0, 0, 90),
    portal(Y, 'ONLY-PORTAL', '2026-11-09', 300, 27, 27, 0),
  ],
  [
    book(1, [X], 'xyz 55', '2026-11-10', 10000, 0, 0, 1800),
    book(2, [X], 'XYZ-57', '2026-11-13', 1000, 90.5, 90, 0),
    book(3, [], 'A-9', '2026-11-06', 2000, 180, 180, 0),
    book(4, [Y], 'TYPO-I', '2026-11-08', 500, 0, 0, 90),
    book(5, [Y], 'ONLY-BOOKS', '2026-11-20', 700, 63, 63, 0),
    book(6, [], 'A/9', '2026-11-07', 9000, 0, 0, 0),
  ],
);
same(
  rows.map((row) => [row.invoiceNo, row.status, row.voucherId, row.vTotal, row.remark]),
  [
    ['A/9', 'Matched', 3, 0, 'The ledger of this bill has no GSTIN'],
    ['A/9', 'Not in GSTR 2', 6, -9000, ''],
    ['TYPO-1', 'Matched', 4, 0, 'Invoice No differs - the books have TYPO-I'],
    ['ONLY-PORTAL', 'Not in Books', null, 354, ''],
    ['XYZ-55', 'Matched', 1, 0, ''],
    ['XYZ/0057', 'Variance', 2, -0.5, ''],
    ['ONLY-BOOKS', 'Not in GSTR 2', 5, -826, ''],
  ],
  'rows in the order of the invoice date; each bill pairs once',
);
const variance = rows.find((row) => row.invoiceNo === 'XYZ/0057');
same(
  [
    variance.gstin,
    variance.partyName,
    variance.invoiceDate,
    variance.voucherDate,
    variance.pCgst,
    variance.bCgst,
    variance.vCgstSgst,
    variance.vTaxable,
    variance.vIgst,
    variance.itcAvailable,
  ],
  [X, 'BOOK XYZ-57', '2026-11-12', '2026-11-13', 90, 90.5, -0.5, 0, 0, true],
);
same(
  ((row) => [row.gstin, row.partyName, row.pTotal, row.bTotal, row.voucherNumber, row.itcAvailable, row.period])(
    rows.find((row) => row.invoiceNo === 'ONLY-BOOKS'),
  ),
  [Y, 'BOOK ONLY-BOOKS', 0, 826, 'PI/5', null, ''],
);
same(rows.find((row) => row.invoiceNo === 'ONLY-PORTAL').partyName, 'SUP ONLY-PORTAL');

// ---- the search boxes
same(
  cleanGstr2Query({
    dateKind: 'x',
    from: '01/11/2026',
    to: '2026-11-30',
    invoiceNo: ' xyz ',
    gstNo: ' 27aa ',
    variance: 'IGST',
    varianceAmt: 'nope',
  }),
  {
    dateKind: 'Voucher Date',
    from: '2026-11-01',
    to: '2026-11-30',
    invoiceNo: 'xyz',
    gstNo: '27AA',
    variance: 'IGST',
    varianceAmt: 'All',
  },
);
same(cleanGstr2Query(undefined).variance, 'All');
same(gstr2QueryProblem(cleanGstr2Query({ from: '2026-12-01', to: '2026-11-30' })), 'From date cannot be after To date');
same(gstr2QueryProblem(cleanGstr2Query({ from: '2026-11-01' })), null);
const found = (query) => filterGstr2Rows(rows, cleanGstr2Query(query)).map((row) => row.invoiceNo);
same(found({}).length, 7);
same(found({ variance: 'None' }), ['A/9', 'TYPO-1', 'XYZ-55']);
same(found({ variance: 'Total' }), ['A/9', 'ONLY-PORTAL', 'XYZ/0057', 'ONLY-BOOKS']);
same(
  found({ variance: 'Total', varianceAmt: 'Only In Rupees' }),
  ['A/9', 'ONLY-PORTAL', 'ONLY-BOOKS'],
  'a difference of paise is no variance in rupees',
);
same(found({ variance: 'CGST & SGST', varianceAmt: 'In Paisas Also' }), ['ONLY-PORTAL', 'XYZ/0057', 'ONLY-BOOKS']);
same(found({ variance: 'IGST' }), []);
same(found({ variance: 'Taxable Amount' }), ['A/9', 'ONLY-PORTAL', 'ONLY-BOOKS']);
same(found({ varianceAmt: 'In Paisas Also' }), ['A/9', 'ONLY-PORTAL', 'XYZ/0057', 'ONLY-BOOKS']);
same(found({ varianceAmt: 'Only In Rupees' }), ['A/9', 'ONLY-PORTAL', 'ONLY-BOOKS']);
same(found({ variance: 'None', varianceAmt: 'Only In Rupees' }), ['A/9', 'TYPO-1', 'XYZ-55', 'XYZ/0057']);
same(found({ invoiceNo: 'xyz57' }), ['XYZ/0057'], 'an invoice no is found however it is punctuated');
same(found({ invoiceNo: 'typo' }), ['TYPO-1']);
same(found({ gstNo: '27aaacx' }), ['XYZ-55', 'XYZ/0057']);
// Voucher Date: a row not in the books goes by its invoice date
same(found({ from: '2026-11-09', to: '2026-11-13' }), ['ONLY-PORTAL', 'XYZ-55', 'XYZ/0057']);
same(found({ dateKind: 'Invoice Date', from: '2026-11-09', to: '2026-11-12' }), ['ONLY-PORTAL', 'XYZ-55', 'XYZ/0057']);
same(found({ from: '2026-11-13' }), ['XYZ/0057', 'ONLY-BOOKS']);
same(found({ dateKind: 'Invoice Date', from: '2026-11-13' }), ['ONLY-BOOKS']);

// ---- the totals under the grid
same(gstr2TotalsOf(rows), {
  pTaxable: 13800,
  pCgst: 297,
  pSgst: 297,
  pIgst: 1890,
  pTotal: 16284,
  bTaxable: 23200,
  bCgst: 333.5,
  bSgst: 333,
  bIgst: 1890,
  bTotal: 25756.5,
  vTaxable: -9400,
  vCgstSgst: -72.5,
  vIgst: 0,
  vTotal: -9472.5,
  matched: 3,
  variance: 1,
  notInBooks: 1,
  notInGstr2: 2,
});
same(gstr2TotalsOf([]).pTotal, 0);
same(
  gstr2SummaryOf(rows).map((line) => [line.status, line.count, line.pTotal, line.bTotal, line.vTotal]),
  [
    ['Matched', 3, 14750, 14750, 0],
    ['Variance', 1, 1180, 1180.5, -0.5],
    ['Not in Books', 1, 354, 0, 354],
    ['Not in GSTR 2', 2, 0, 9826, -9826],
  ],
);
same(
  Object.keys(gstr2SummaryOf([])[0]).includes('matched'),
  false,
  'a summary line carries sums, not the counts of the other statuses',
);

console.log('GSTR 2 rules: ' + checks + ' checks pass');
