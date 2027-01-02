// e-Sanchit documents of an Export job that cannot go into the Shipping Bill yet: a PDF is attached (or only signed)
// but the document has no IRN, because it is not uploaded on e-Sanchit. The file is built without such a document,
// so the check says so by name - otherwise a Shipping Bill could be filed with a paper missing and nobody told.

const listOf = (value) => {
  if (typeof value !== 'string') return Array.isArray(value) ? value : [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};
const text = (value) => String(value ?? '').trim();
// a row read from a Shipping Bill file carries its own ICEGATE values and is sent as it was read
const hasNoIrn = (doc) => doc && typeof doc === 'object' && !doc._icegate && !text(doc.irn);
/**
 * Does the document go into the Shipping Bill? Only with an IRN: a DRN alone (a PDF signed or waiting for upload) is
 * not a document ICEGATE can find. A row read from a Shipping Bill file goes back as it was read.
 */
export const goesInTheFile = (doc) => Boolean(doc && typeof doc === 'object' && (doc._icegate || text(doc.irn)));
const nameOf = (doc) =>
  [text(doc.docCode), text(doc.fileName) || text(doc.refNo) || text(doc.drn)].filter(Boolean).join(' ') || 'document';

// The invoice itself. ICEGATE looks for it on every invoice of a Shipping Bill and rejects the file without it:
// "Record missing for 380000/331000 For Supp documents for Inv serno 1" (EXP/DEL/26/1014, 02-01-2027 - its invoice
// was attached for the whole SB).
export const INVOICE_DOCUMENTS = new Map([
  ['380000', 'Commercial invoice'],
  ['331000', 'Commercial invoice with packing list'],
]);
export const isInvoiceDocument = (code) => INVOICE_DOCUMENTS.has(text(code).toUpperCase());

/**
 * Where a document of the whole SB goes in the file: { docFor, invoiceSr }. The invoice document of a job with ONE
 * invoice belongs to that invoice, whatever the window says; everything else stays with the whole SB. With several
 * invoices nobody can tell which invoice a document is of - the checks then ask for it invoice by invoice.
 */
export function placeOfJobDocument(doc, invoiceCount) {
  return isInvoiceDocument(doc && doc.docCode) && Number(invoiceCount) === 1
    ? { docFor: 'Invoice', invoiceSr: 1 }
    : { docFor: 'SB', invoiceSr: 0 };
}

/**
 * The invoices that have no invoice document among the rows of the file's supportingDocs: one line each, [] when
 * every invoice has one (or the Shipping Bill has no document at all - that has its own warning).
 */
export function invoicesWithoutDocument(invoiceSerials, docs) {
  const rows = Array.isArray(docs) ? docs : [];
  if (!rows.length) return [];
  const invoiceRows = rows.filter((row) => row && isInvoiceDocument(row.documentTypeCode));
  const forWholeSb = invoiceRows.find((row) => !Number(row.invoiceSerialNumber));
  const names = [...INVOICE_DOCUMENTS].map(([code, name]) => `${code} ${name}`).join(' or ');
  return (invoiceSerials || [])
    .filter((serial) => !invoiceRows.some((row) => Number(row.invoiceSerialNumber) === Number(serial)))
    .map(
      (serial) =>
        `Invoice ${serial}: no invoice document on this invoice - ICEGATE rejects the Shipping Bill without it` +
        ' ("Record missing for 380000/331000 For Supp documents"). Attach ' +
        names +
        ' with Document for = Invoice (Items > Supp Docs of an item of this invoice)' +
        (forWholeSb
          ? ` - ${text(forWholeSb.documentTypeCode)} is attached for the whole SB now: change its Document for to Invoice`
          : ''),
    );
}

/**
 * One line per document without an IRN, with its place: ["Invoice 1 item 2: 380000 invoice.pdf has no IRN ..."].
 * job: the Export job (eSanchitList = documents of the whole SB); items: its items (eSanchitList, as a list or as
 * the JSON text the database keeps).
 */
export function documentsWithoutIrn(job, items) {
  const lines = [];
  const say = (place, doc) =>
    lines.push(
      `${place}: ${nameOf(doc)} has no IRN - it is NOT in the Shipping Bill. Upload it on e-Sanchit and enter the 16-digit IRN, or remove the document`,
    );
  (items || []).forEach((item, index) => {
    const own = listOf(item && item.eSanchitList);
    const docs = own.length ? own : listOf(item && item.additionalData && item.additionalData.eSanchitList);
    const place = `Invoice ${Number(item && item.invSr) || 1} item ${Number(item && item.itemSr) || index + 1}`;
    docs.filter(hasNoIrn).forEach((doc) => say(place, doc));
  });
  listOf(job && job.eSanchitList)
    .filter(hasNoIrn)
    .forEach((doc) => say('Whole SB', doc));
  return lines;
}
