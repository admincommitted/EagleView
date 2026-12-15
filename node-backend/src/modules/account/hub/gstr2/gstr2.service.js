import { sequelize } from '../../../../config/database.js';
import { VALID_VOUCHER, runSql, selectRows, selectRowsOrEmpty } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import {
  ensureGstr2PortalTable,
  ensurePurchaseInfoTable,
  ensureVoucherEntryTable,
} from '../shared/hubTables.service.js';
import { badRequest } from '../shared/hubHttp.js';
import { listOf } from '../ledgers/ledgerAccountRules.js';
import {
  NOT_JSON,
  bookDocumentOf,
  cleanGstr2Query,
  filterGstr2Rows,
  gstr2QueryProblem,
  gstr2SummaryOf,
  gstr2TotalsOf,
  pairDocuments,
  portalFileOf,
} from './gstr2Rules.js';

// GSTR 2, as on iCAFFE: the JSON of the GST portal (GSTR-2A or GSTR-2B) is uploaded and kept in AccGstr2Portal, then
// Search puts every document of it beside its purchase bill in the books. The books are only read here.

// the grid shows this many rows; the totals are of every row the search found
const ROW_LIMIT = 2000;
const ROWS_PER_INSERT = 100;
const PORTAL_COLUMNS = [
  'gstin',
  'retPeriod',
  'ctin',
  'supplier',
  'kind',
  'docNo',
  'docDate',
  'docValue',
  'taxable',
  'igst',
  'cgst',
  'sgst',
  'cess',
  'itcAvailable',
  'fileName',
  'uploadedBy',
  'createdAt',
  'updatedAt',
];
const ROW_PLACEHOLDERS = '(' + PORTAL_COLUMNS.map(() => '?').join(',') + ')';
const cut = (text, length) => String(text || '').slice(0, length);

/** The files uploaded so far: one line per GSTIN and return period, the latest first. */
export async function gstr2Uploads() {
  await ensureGstr2PortalTable();
  const files = await selectRows(
    `SELECT gstin, retPeriod, count(*) documents, max(fileName) fileName, max(uploadedBy) uploadedBy, max(createdAt) uploadedAt
       FROM AccGstr2Portal GROUP BY gstin, retPeriod ORDER BY max(createdAt) DESC, retPeriod DESC`,
  );
  return files.map(({ retPeriod, ...file }) => ({ ...file, period: retPeriod }));
}

/**
 * Upload: the documents of the file are kept. A file for a GSTIN and return period that was uploaded before takes
 * the place of the earlier one, so the same month can be uploaded again after the suppliers have filed more.
 */
export async function uploadGstr2(file, userName) {
  if (!file || !file.buffer || !/\.json$/i.test(String(file.originalname || ''))) throw badRequest(NOT_JSON);
  let parsed;
  try {
    parsed = portalFileOf(file.buffer.toString('utf8'));
  } catch (error) {
    throw badRequest(error.message);
  }
  if (!parsed.documents.length) {
    throw badRequest(
      'No invoice found in this file - upload the GSTR-2A or GSTR-2B JSON as it is downloaded from the GST portal',
    );
  }
  if (!parsed.period) {
    throw badRequest(
      'This file names no return period - upload the GSTR-2A or GSTR-2B JSON as it is downloaded from the GST portal',
    );
  }
  await ensureGstr2PortalTable();
  const stamp = nowIso();
  const rowOf = (doc) => [
    parsed.gstin,
    parsed.period,
    doc.ctin,
    cut(doc.supplier, 200),
    doc.kind,
    cut(doc.docNo, 50),
    doc.docDate,
    doc.value,
    doc.taxable,
    doc.igst,
    doc.cgst,
    doc.sgst,
    doc.cess,
    doc.itcAvailable ? 1 : 0,
    cut(file.originalname, 200),
    userName || null,
    stamp,
    stamp,
  ];
  const earlier = (
    await selectRows('SELECT count(*) documents FROM AccGstr2Portal WHERE gstin = ? AND retPeriod = ?', [
      parsed.gstin,
      parsed.period,
    ])
  )[0];
  await sequelize.transaction(async (transaction) => {
    await runSql(
      'DELETE FROM AccGstr2Portal WHERE gstin = ? AND retPeriod = ?',
      [parsed.gstin, parsed.period],
      transaction,
    );
    for (let start = 0; start < parsed.documents.length; start += ROWS_PER_INSERT) {
      const batch = parsed.documents.slice(start, start + ROWS_PER_INSERT);
      await runSql(
        `INSERT INTO AccGstr2Portal (${PORTAL_COLUMNS.join(', ')}) VALUES ${batch.map(() => ROW_PLACEHOLDERS).join(', ')}`,
        batch.flatMap(rowOf),
        transaction,
      );
    }
  });
  return {
    gstin: parsed.gstin,
    period: parsed.period,
    documents: parsed.documents.length,
    replaced: Number(earlier && earlier.documents) || 0,
  };
}

/** A file uploaded by mistake is taken out again: every document of that GSTIN and return period. */
export async function removeGstr2Upload(query) {
  const gstin = String((query && query.gstin) || '').trim();
  const period = String((query && query.period) || '').trim();
  if (!period) throw badRequest('Say which return period to remove');
  await ensureGstr2PortalTable();
  await runSql('DELETE FROM AccGstr2Portal WHERE gstin = ? AND retPeriod = ?', [gstin, period]);
}

// purchase bills, and the credit notes of vendors against them
const PURCHASE_VOUCHER = `${VALID_VOUCHER} AND (t.baseType = 'Purchase' OR (t.baseType = 'Debit Note' AND p.kind = 'cn'))`;

// every purchase bill of the books (of the branches in scope) as it is compared
async function purchaseDocuments() {
  const vouchers = await selectRows(
    `SELECT v.id, v.date, v.voucherNumber, v.refNo, v.totalAmount, t.baseType, p.kind, p.billNo, p.billDate, e.screen, e.entries
       FROM Vouchers v JOIN VoucherTypes t ON t.id = v.voucherTypeId
       LEFT JOIN AccPurchaseInfo p ON p.voucherId = v.id LEFT JOIN AccVoucherEntry e ON e.voucherId = v.id
      WHERE ${PURCHASE_VOUCHER} ORDER BY v.id`,
  );
  const lines = await selectRows(
    `SELECT d.voucherId, d.dc, d.amount, d.ledgerId, l.name, l.gstin
       FROM VoucherDetails d JOIN Vouchers v ON v.id = d.voucherId JOIN VoucherTypes t ON t.id = v.voucherTypeId
       LEFT JOIN AccPurchaseInfo p ON p.voucherId = v.id LEFT JOIN AccountLedgers l ON l.id = d.ledgerId
      WHERE ${PURCHASE_VOUCHER} ORDER BY d.voucherId, d.id`,
  );
  const linesOf = new Map();
  for (const line of lines) {
    if (!linesOf.has(line.voucherId)) linesOf.set(line.voucherId, []);
    linesOf.get(line.voucherId).push(line);
  }
  // a vendor with offices in several states has a GSTIN on each address
  const addressGstins = new Map();
  const addresses = await selectRowsOrEmpty(
    "SELECT ledgerId, gstin FROM AccLedgerAddresses WHERE coalesce(gstin, '') <> ''",
  );
  for (const address of addresses) {
    const ledgerId = Number(address.ledgerId);
    if (!addressGstins.has(ledgerId)) addressGstins.set(ledgerId, []);
    addressGstins.get(ledgerId).push(address.gstin);
  }
  return vouchers.map((voucher) =>
    bookDocumentOf(
      { ...voucher, entries: voucher.entries ? listOf(voucher.entries, null) : null },
      linesOf.get(voucher.id) || [],
      addressGstins,
    ),
  );
}

/**
 * Search: the documents of the uploaded files beside the purchase bills, filtered by the boxes of the screen.
 * Answers the rows (at most 2000), how many there are, their totals, the same summed by status, and the files
 * uploaded so far.
 */
export async function compareGstr2(rawQuery) {
  const query = cleanGstr2Query(rawQuery);
  const problem = gstr2QueryProblem(query);
  if (problem) throw badRequest(problem);
  await ensureGstr2PortalTable();
  await ensurePurchaseInfoTable();
  await ensureVoucherEntryTable();
  const kept = await selectRows(
    'SELECT retPeriod, ctin, supplier, kind, docNo, docDate, docValue, taxable, igst, cgst, sgst, cess, itcAvailable FROM AccGstr2Portal ORDER BY id',
  );
  const portal = kept.map(({ retPeriod, docValue, ...doc }) => ({ ...doc, period: retPeriod, value: docValue }));
  const rows = filterGstr2Rows(pairDocuments(portal, await purchaseDocuments()), query);
  return {
    rows: rows.slice(0, ROW_LIMIT),
    count: rows.length,
    totals: gstr2TotalsOf(rows),
    summary: gstr2SummaryOf(rows),
    uploads: await gstr2Uploads(),
  };
}
