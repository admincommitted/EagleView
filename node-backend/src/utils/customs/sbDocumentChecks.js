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
