// GSTR 2: the invoices the suppliers filed (the GSTR-2A / GSTR-2B JSON of the GST portal) against the purchase bills
// in the books. Nothing here touches the database: reading the portal's file, the GST break-up of a bill, the pairing
// of the two sides and the Variance filters of the screen.
import { PURCHASE_SCREENS } from '../purchase-entry/purchaseInvoiceRules.js';

export const NOT_JSON = 'Please upload a valid JSON file';
export const DATE_KINDS = ['Voucher Date', 'Invoice Date'];
export const VARIANCES = ['All', 'None', 'Total', 'Taxable Amount', 'CGST & SGST', 'IGST'];
export const VARIANCE_AMOUNTS = ['All', 'In Paisas Also', 'Only In Rupees'];
export const MATCHED = 'Matched';
export const VARIANCE = 'Variance';
export const NOT_IN_BOOKS = 'Not in Books';
export const NOT_IN_GSTR2 = 'Not in GSTR 2';

const MAX_WRAPPERS = 5;
const PAISA = 0.01;
const RUPEE = 1;
// two amounts this close are the same amount (sums of decimals do not come out exact)
const SAME = 0.005;
const CREDIT_NOTE = 'cn';
const GSTIN_LENGTH = 15;

const asObject = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const asList = (value) => (Array.isArray(value) ? value : []);
const num = (value) => {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const round2 = (value) => Math.round(value * 100) / 100 || 0;
const upper = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase();
const dayOf = (value) => String(value ?? '').slice(0, 10);

/** 24-11-2026, 24/11/2026 and 2026-11-24 all come as a date; the answer is 2026-11-24, or '' when it is no date. */
export function isoDateOf(text) {
  const value = String(text ?? '').trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (match) return match[1] + '-' + match[2] + '-' + match[3];
  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(value);
  return match ? match[3] + '-' + match[2].padStart(2, '0') + '-' + match[1].padStart(2, '0') : '';
}

/**
 * An invoice no as it is compared: without the punctuation and without the zeros a number is padded with, which differ
 * between two typings (INV/0057, inv-57 and INV 57 are one invoice).
 */
export const billKey = (text) =>
  upper(text)
    .replace(/\d+/g, (digits) => digits.replace(/^0+(?=\d)/, ''))
    .replace(/[^A-Z0-9]/g, '');

// ---------------------------------------------------------------------------------------------------- the file

// GSTR-2B names the figures igst / cgst / sgst / cess, GSTR-2A iamt / camt / samt / csamt
const figuresOf = (source) => ({
  taxable: num(source.txval),
  igst: num(source.igst ?? source.iamt),
  cgst: num(source.cgst ?? source.camt),
  sgst: num(source.sgst ?? source.samt),
  cess: num(source.cess ?? source.csamt),
});
const FIGURE_KEYS = ['taxable', 'igst', 'cgst', 'sgst', 'cess'];

// the figures of a document: the sum of its item rows (GSTR-2A keeps them inside itm_det), else what it carries itself
function documentFigures(doc) {
  const items = asList(doc.items).length ? asList(doc.items) : asList(doc.itms);
  if (!items.length) return figuresOf(doc);
  const sums = Object.fromEntries(FIGURE_KEYS.map((key) => [key, 0]));
  for (const item of items) {
    const detail = asObject(asObject(item).itm_det);
    const figures = figuresOf(Object.keys(detail).length ? detail : asObject(item));
    for (const key of FIGURE_KEYS) sums[key] += figures[key];
  }
  return sums;
}

// the sections that hold what suppliers filed against us; a credit note counts against the purchases
const SECTIONS = [
  { names: ['b2b'], list: 'inv', kind: 'Invoice' },
  { names: ['b2ba'], list: 'inv', kind: 'Invoice (amended)' },
  { names: ['cdnr', 'cdn'], list: 'nt', isNote: true, amended: '' },
  { names: ['cdnra', 'cdna'], list: 'nt', isNote: true, amended: ' (amended)' },
];

function portalDocument(doc, supplier, section) {
  const figures = documentFigures(doc);
  const isDebitNote = section.isNote && upper(doc.typ || doc.ntty) === 'D';
  const sign = section.isNote && !isDebitNote ? -1 : 1;
  const tax = figures.igst + figures.cgst + figures.sgst + figures.cess;
  const value = num(doc.val) || figures.taxable + tax;
  const signed = (amount) => round2(amount * sign);
  return {
    ctin: supplier.ctin,
    supplier: supplier.name,
    kind: section.isNote ? (isDebitNote ? 'Debit Note' : 'Credit Note') + section.amended : section.kind,
    docNo: String(doc.inum || doc.ntnum || doc.nt_num || doc.num || '').trim(),
    docDate: isoDateOf(doc.dt || doc.idt || doc.nt_dt || doc.ntdt || doc.date),
    value: signed(value),
    taxable: signed(figures.taxable),
    igst: signed(figures.igst),
    cgst: signed(figures.cgst),
    sgst: signed(figures.sgst),
    cess: signed(figures.cess),
    itcAvailable: upper(doc.itcavl || doc.itc_avl) !== 'N',
  };
}

/**
 * The documents of a GSTR-2A or GSTR-2B JSON file as the GST portal gives it. The portal's own download is
 * { gstin, rtnprd | fp, ... }; the GSTR-2B one keeps its sections under docdata, and an API answer wraps the whole in
 * one or two `data`. Answers { gstin, period, documents }; a text that is not JSON throws "Please upload a valid
 * JSON file".
 */
export function portalFileOf(text) {
  let root;
  try {
    root = JSON.parse(String(text ?? '').replace(/^﻿/, ''));
  } catch {
    throw new Error(NOT_JSON);
  }
  if (!root || typeof root !== 'object' || Array.isArray(root)) throw new Error(NOT_JSON);
  const isBody = (body) => body.docdata || body.doc_data || body.rtnprd || body.fp || body.b2b || body.cdnr || body.cdn;
  let body = root;
  for (let depth = 0; depth < MAX_WRAPPERS && !isBody(body) && Object.keys(asObject(body.data)).length; depth += 1) {
    body = asObject(body.data);
  }
  const sections = asObject(body.docdata || body.doc_data || body);
  const documents = [];
  for (const section of SECTIONS) {
    for (const name of section.names) {
      for (const supplierRow of asList(sections[name])) {
        const row = asObject(supplierRow);
        const supplier = { ctin: upper(row.ctin || row.gstin), name: String(row.trdnm || row.tradeName || '').trim() };
        for (const doc of asList(row[section.list])) documents.push(portalDocument(asObject(doc), supplier, section));
      }
    }
  }
  return {
    gstin: upper(body.gstin || root.gstin),
    period: String(body.rtnprd || body.fp || body.retperiod || body.ret_period || root.rtnprd || root.fp || '').trim(),
    documents,
  };
}

// ---------------------------------------------------------------------------------------------------- the books

const IGST_ACCOUNT = /\bigst\b|integrated tax/i;
const CGST_ACCOUNT = /\bcgst\b|central tax/i;
const SGST_ACCOUNT = /\bsgst\b|\butgst\b|state tax/i;

/**
 * A purchase bill of the books as it is compared: its vendor with every GSTIN the ledger has, the bill no and date,
 * and the Taxable Amount, CGST, SGST, IGST and Total. A bill typed in one of the purchase screens gives the figures
 * of its own lines (`voucher.entries`); an older voucher gives what stands on its SGST / CGST / IGST accounts. A
 * vendor's credit note counts against the purchases (negative).
 * `lines` are the voucher's lines ({ dc, amount, ledgerId, name, gstin }); `addressGstins` maps a ledger to the GSTINs
 * of its addresses.
 */
export function bookDocumentOf(voucher, lines, addressGstins = new Map()) {
  const isCredit = voucher.kind === CREDIT_NOTE || voucher.baseType === 'Debit Note';
  const sign = isCredit ? -1 : 1;
  const gstinsOf = (line) => [
    ...new Set(
      [line.gstin, ...(addressGstins.get(Number(line.ledgerId)) || [])]
        .map(upper)
        .filter((gstin) => gstin.length === GSTIN_LENGTH),
    ),
  ];
  // the vendor stands on the credit side of a bill: the line whose ledger has a GSTIN, else the largest one
  const partyLines = lines.filter((line) => line.dc === (isCredit ? 'Dr' : 'Cr'));
  const party =
    partyLines.find((line) => gstinsOf(line).length) ||
    [...partyLines].sort((one, other) => num(other.amount) - num(one.amount))[0] ||
    null;

  const screen = PURCHASE_SCREENS[voucher.screen];
  const typed = screen && voucher.entries && Array.isArray(voucher.entries.lines) ? voucher.entries.lines : null;
  let figures;
  if (typed) {
    const sumOf = (key) => typed.reduce((total, line) => total + (line.payRec === 'Rec' ? -1 : 1) * num(line[key]), 0);
    const [taxable, sgst, cgst, igst] = ['amount', 'sgstAmount', 'cgstAmount', 'igstAmount'].map(sumOf);
    // under reverse charge the vendor's invoice carries no GST: its value is the taxable amount
    figures = { taxable, sgst, cgst, igst, total: screen.isRcm ? taxable : taxable + sgst + cgst + igst };
  } else {
    const expenseLines = lines.filter((line) => line.dc === (isCredit ? 'Cr' : 'Dr'));
    const onAccount = (pattern) =>
      expenseLines
        .filter((line) => pattern.test(String(line.name || '')))
        .reduce((total, line) => total + num(line.amount), 0);
    const [sgst, cgst, igst] = [SGST_ACCOUNT, CGST_ACCOUNT, IGST_ACCOUNT].map(onAccount);
    const total = num(voucher.totalAmount);
    figures = { taxable: total - sgst - cgst - igst, sgst, cgst, igst, total };
  }
  return {
    voucherId: voucher.id,
    voucherNumber: voucher.voucherNumber || '',
    voucherDate: dayOf(voucher.date),
    billNo: String(voucher.billNo || voucher.refNo || '').trim(),
    billDate: isoDateOf(voucher.billDate) || dayOf(voucher.date),
    partyName: party ? party.name || '' : '',
    gstins: party ? gstinsOf(party) : [],
    kind: isCredit ? 'Credit Note' : 'Invoice',
    taxable: round2(figures.taxable * sign),
    cgst: round2(figures.cgst * sign),
    sgst: round2(figures.sgst * sign),
    igst: round2(figures.igst * sign),
    total: round2(figures.total * sign),
  };
}

// ---------------------------------------------------------------------------------------------------- the pairing

const near = (one, other) => Math.abs(one - other) <= RUPEE;
const VARIANCE_KEYS = ['vTaxable', 'vCgstSgst', 'vIgst', 'vTotal'];

function rowOf(portal, book, remark) {
  const p = portal || { taxable: 0, cgst: 0, sgst: 0, igst: 0, value: 0 };
  const b = book || { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
  const row = {
    gstin: portal ? portal.ctin : book.gstins[0] || '',
    partyName: (book && book.partyName) || (portal && portal.supplier) || '',
    invoiceNo: portal ? portal.docNo : book.billNo,
    invoiceDate: portal ? portal.docDate : book.billDate,
    kind: portal ? portal.kind : book.kind,
    period: portal ? portal.period || '' : '',
    itcAvailable: portal ? Boolean(portal.itcAvailable) : null,
    voucherId: book ? book.voucherId : null,
    voucherNumber: book ? book.voucherNumber : '',
    voucherDate: book ? book.voucherDate : '',
    pTaxable: p.taxable,
    pCgst: p.cgst,
    pSgst: p.sgst,
    pIgst: p.igst,
    pTotal: p.value,
    bTaxable: b.taxable,
    bCgst: b.cgst,
    bSgst: b.sgst,
    bIgst: b.igst,
    bTotal: b.total,
    vTaxable: round2(p.taxable - b.taxable),
    vCgstSgst: round2(p.cgst + p.sgst - b.cgst - b.sgst),
    vIgst: round2(p.igst - b.igst),
    vTotal: round2(p.value - b.total),
    remark: remark || '',
  };
  const differs = VARIANCE_KEYS.some((key) => Math.abs(row[key]) >= SAME);
  row.status = !book ? NOT_IN_BOOKS : !portal ? NOT_IN_GSTR2 : differs ? VARIANCE : MATCHED;
  return row;
}

/**
 * Every document of the portal beside its bill in the books. A pair is the same GSTIN and the same invoice no; a bill
 * whose ledger has no GSTIN pairs on the invoice no when the invoice value agrees too; and what is left pairs on the
 * same GSTIN, invoice date and value (the invoice no was typed differently - the row says so). What finds no partner
 * stays on its own: "Not in Books" or "Not in GSTR 2". Rows come in the order of the invoice date.
 */
export function pairDocuments(portalDocs, bookDocs) {
  const free = new Set(bookDocs);
  const byBillNo = new Map();
  const byGstin = new Map();
  const collect = (index, key, book) => {
    if (!key) return;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(book);
  };
  for (const book of bookDocs) {
    collect(byBillNo, billKey(book.billNo), book);
    for (const gstin of book.gstins) collect(byGstin, gstin, book);
  }
  const rows = [];
  const pair = (portal, book, remark) => {
    free.delete(book);
    rows.push(rowOf(portal, book, remark));
  };
  const unpaired = [];
  for (const portal of portalDocs) {
    const sameNo = (byBillNo.get(billKey(portal.docNo)) || []).filter((book) => free.has(book));
    const sameGstin = sameNo.find((book) => book.gstins.includes(portal.ctin));
    const withoutGstin = sameGstin
      ? null
      : sameNo.find((book) => !book.gstins.length && near(book.total, portal.value));
    if (sameGstin) pair(portal, sameGstin, '');
    else if (withoutGstin) pair(portal, withoutGstin, 'The ledger of this bill has no GSTIN');
    else unpaired.push(portal);
  }
  for (const portal of unpaired) {
    const book = (byGstin.get(portal.ctin) || []).find(
      (entry) => free.has(entry) && entry.billDate === portal.docDate && near(entry.total, portal.value),
    );
    if (book) pair(portal, book, 'Invoice No differs - the books have ' + (book.billNo || 'none'));
    else rows.push(rowOf(portal, null, ''));
  }
  for (const book of free) rows.push(rowOf(null, book, ''));
  const orderOf = (row) => [row.invoiceDate, row.gstin, row.invoiceNo].join('|');
  return rows.sort((one, other) => orderOf(one).localeCompare(orderOf(other)));
}

// ---------------------------------------------------------------------------------------------------- the search

const VARIANCE_FIGURE = { Total: 'vTotal', 'Taxable Amount': 'vTaxable', 'CGST & SGST': 'vCgstSgst', IGST: 'vIgst' };
const oneOf = (list, value) => (list.includes(value) ? value : list[0]);

/** The boxes of the search as they are used; a list box with something else in it counts as its first choice. */
export const cleanGstr2Query = (query) => ({
  dateKind: oneOf(DATE_KINDS, query && query.dateKind),
  from: isoDateOf(query && query.from),
  to: isoDateOf(query && query.to),
  invoiceNo: String((query && query.invoiceNo) || '').trim(),
  gstNo: upper(query && query.gstNo),
  variance: oneOf(VARIANCES, query && query.variance),
  varianceAmt: oneOf(VARIANCE_AMOUNTS, query && query.varianceAmt),
});

export const gstr2QueryProblem = (query) =>
  query.from && query.to && query.from > query.to ? 'From date cannot be after To date' : null;

/**
 * The rows the search asks for. Variance picks the figure that must differ (None = rows where nothing differs, All =
 * no such condition); Variance Amt says what counts as differing: "Only In Rupees" a rupee or more, otherwise a paisa
 * - and with "In Paisas Also" or "Only In Rupees" under Variance "All", only rows where some figure differs.
 * A row not in the books has no voucher date: its invoice date is used.
 */
export function filterGstr2Rows(rows, query) {
  const least = (query.varianceAmt === 'Only In Rupees' ? RUPEE : PAISA) - SAME;
  const differs = (row, key) => Math.abs(row[key]) >= least;
  const differsAnywhere = (row) => VARIANCE_KEYS.some((key) => differs(row, key));
  const invoiceNo = query.invoiceNo.toUpperCase();
  const invoiceKey = billKey(query.invoiceNo);
  return rows.filter((row) => {
    const date = query.dateKind === 'Invoice Date' ? row.invoiceDate : row.voucherDate || row.invoiceDate;
    if (query.from && !(date >= query.from)) return false;
    if (query.to && !(date && date <= query.to)) return false;
    const number = String(row.invoiceNo || '').toUpperCase();
    if (invoiceNo && !number.includes(invoiceNo) && !(invoiceKey && billKey(number).includes(invoiceKey))) return false;
    if (query.gstNo && !String(row.gstin || '').includes(query.gstNo)) return false;
    if (query.variance === 'None') return !differsAnywhere(row);
    if (query.variance === 'All') return query.varianceAmt === 'All' || differsAnywhere(row);
    return differs(row, VARIANCE_FIGURE[query.variance]);
  });
}

const SUMMED_KEYS = [
  'pTaxable',
  'pCgst',
  'pSgst',
  'pIgst',
  'pTotal',
  'bTaxable',
  'bCgst',
  'bSgst',
  'bIgst',
  'bTotal',
  ...VARIANCE_KEYS,
];

/** The totals under the grid, and how many rows there are of each status. */
export function gstr2TotalsOf(rows) {
  const totals = Object.fromEntries(
    SUMMED_KEYS.map((key) => [key, round2(rows.reduce((sum, row) => sum + row[key], 0))]),
  );
  const countOf = (status) => rows.filter((row) => row.status === status).length;
  return {
    ...totals,
    matched: countOf(MATCHED),
    variance: countOf(VARIANCE),
    notInBooks: countOf(NOT_IN_BOOKS),
    notInGstr2: countOf(NOT_IN_GSTR2),
  };
}

/** One line per status with its rows counted and summed - what Print sets out. */
export const gstr2SummaryOf = (rows) =>
  [MATCHED, VARIANCE, NOT_IN_BOOKS, NOT_IN_GSTR2].map((status) => {
    const ofStatus = rows.filter((row) => row.status === status);
    const totals = gstr2TotalsOf(ofStatus);
    return { status, count: ofStatus.length, ...Object.fromEntries(SUMMED_KEYS.map((key) => [key, totals[key]])) };
  });
