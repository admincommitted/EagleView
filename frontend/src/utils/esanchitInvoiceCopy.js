// "Copy to all invoices" of the e-Sanchit window.
//
// ICEGATE looks for the invoice document (380000 / 331000) on every invoice of a Shipping Bill and rejects the file
// when one invoice has none ("Record missing for 380000/331000 For Supp documents for Inv serno 2"). Often one PDF -
// one IRN - holds the papers of every invoice of the shipment. iCAFFE's e-Sanchit window has a Copy button for that
// ("IRN copied to all invoices"); this is the same step here: the documents kept for the invoice of the open item go
// on the other invoices of the job as well.

const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const serialOf = (value) => parseInt(value, 10) || 1;
const listOf = (value) => {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

// a row read from a Shipping Bill file says for what it is by its serials; a row of the window by its own box
const isForInvoice = (doc) => {
  if (!doc) return false;
  if (doc.docFor) return upper(doc.docFor) === 'INVOICE';
  const read = doc._icegate;
  return Boolean(read && +read.invoiceSerialNumber && !+read.itemSerialNumber);
};
const irnOf = (doc) => text(doc.irn || (doc._icegate && doc._icegate.imageReferenceNumber));
const codeOf = (doc) => upper(doc.docCode || (doc._icegate && doc._icegate.documentTypeCode));
const isSameDocument = (one, other) => irnOf(one) === irnOf(other) && codeOf(one) === codeOf(other);

/** The serials of the invoices the items of the job belong to, lowest first. */
export function invoiceSerialsOf(items) {
  return [...new Set((Array.isArray(items) ? items : []).map((item) => serialOf(item && item.invSr)))].sort(
    (one, other) => one - other,
  );
}

/** The rows of the window that can go on another invoice: kept for the invoice, and uploaded (they have an IRN). */
export const invoiceDocumentsOf = (rows) =>
  (Array.isArray(rows) ? rows : []).filter((row) => isForInvoice(row) && irnOf(row));

/**
 * The items of the job with `documents` put on every invoice but `fromInvoice`.
 *
 * A document for the invoice is written once per invoice in the Shipping Bill, whichever item carries it, so each
 * copy goes on the first item of its invoice - and only where that invoice does not have the document already.
 * newId: gives the id of a copied row. Returns { items, copied: [{ invoice, count }] }; items that got nothing are
 * handed back as they were.
 */
export function copyToOtherInvoices({ items, fromInvoice, documents, newId }) {
  const all = Array.isArray(items) ? items : [];
  const toCopy = invoiceDocumentsOf(documents);
  const own = serialOf(fromInvoice);
  const copied = [];
  let next = all;
  invoiceSerialsOf(all)
    .filter((serial) => serial !== own)
    .forEach((serial) => {
      const ofInvoice = next.filter((item) => serialOf(item.invSr) === serial);
      const had = ofInvoice.flatMap((item) => listOf(item.eSanchitList)).filter(isForInvoice);
      const missing = toCopy.filter((doc) => !had.some((other) => isSameDocument(other, doc)));
      if (!missing.length) return;
      const first = [...ofInvoice].sort((one, other) => serialOf(one.itemSr) - serialOf(other.itemSr))[0];
      const added = missing.map((doc) => ({ ...doc, id: newId(), docFor: 'Invoice', file: undefined }));
      next = next.map((item) =>
        item === first ? { ...item, eSanchitList: [...listOf(item.eSanchitList), ...added], suppDocs: 'Y' } : item,
      );
      copied.push({ invoice: serial, count: added.length });
    });
  return { items: next, copied };
}
