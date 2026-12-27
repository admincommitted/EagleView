// A client often sends the invoices of many shipments in one mail (27-Dec-2026: fifteen in one). The AI reads at
// most eight files in one go, so the files are read in parts, one after the other, and every invoice read is listed
// once. The reading is then kept while the operator makes job after job from it: each invoice goes into its own job,
// and nothing is read (or paid for) twice. It is kept in this page's memory only - never on the disk, never on the
// server - and only for the user who read it.

export const FILES_OF_ONE_READING = 8;
export const MAX_FILES_OF_A_MAIL = 24;
const KEEP_MS = 4 * 60 * 60 * 1000;
const SHORTEST_NUMBER = 3;

const lettersOf = (value) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// what the files of one invoice usually share: the longest number in the name ("Export Invoice 0511.pdf", "0511.pdf",
// "Packing List 0511.xlsx" -> 0511); a name without such a number stands alone
const numberIn = (name) => {
  const numbers = String(name || '').replace(/\.[a-z0-9]+$/i, '').match(/\d+/g) || [];
  const longest = numbers.reduce((best, number) => (number.length > best.length ? number : best), '');
  return longest.length >= SHORTEST_NUMBER ? longest : '';
};

// a paper that speaks for every invoice of the mail: an SLI (Shipper's Letter of Instruction), a shipping
// instruction or an annexure whose name carries no invoice number
const SHARED_PAPER = /(^| )(sli|shippers? letter|shipping instructions?|instructions?|annexure)( |$)/i;
const MOST_SHARED_PAPERS = 3;
export const isSharedPaper = (name) => !numberIn(name) && SHARED_PAPER.test(String(name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z]+/gi, ' ').trim());

/**
 * The files (by name) in parts of at most `size`: lists of their positions, in the order they came. Files that share
 * the number in their name stay in one part, so an invoice is read together with its packing list and tax invoice.
 * When there is more than one part, a paper that speaks for every invoice (see isSharedPaper; three at most) is
 * read with each part, so every invoice gets what the SLI says.
 */
export function readingParts(names, size = FILES_OF_ONE_READING) {
  const all = names || [];
  const shared = all.length > size ? all.map((name, position) => (isSharedPaper(name) ? position : -1)).filter((position) => position >= 0).slice(0, MOST_SHARED_PAPERS) : [];
  const room = size - shared.length;
  if (shared.length && room >= 2) return readingParts(all.map((name, position) => (shared.includes(position) ? null : name)), room).map((part) => [...part, ...shared]);
  const groups = [];
  const groupOfNumber = new Map();
  all.forEach((name, position) => {
    // a place left empty belongs to a shared paper, which is added to every part by the call above
    if (name === null) return;
    const number = numberIn(name);
    const group = number ? groupOfNumber.get(number) : null;
    if (group) group.push(position);
    else {
      const started = [position];
      groups.push(started);
      if (number) groupOfNumber.set(number, started);
    }
  });
  const parts = [];
  for (const group of groups) {
    // more files with one number than a reading takes: they are cut where the reading is full
    for (let from = 0; from < group.length; from += size) {
      const piece = group.slice(from, from + size);
      const last = parts[parts.length - 1];
      if (last && last.length + piece.length <= size) last.push(...piece);
      else parts.push([...piece]);
    }
  }
  return parts;
}

/** What the AI is told in front of the mail text when the papers are read in parts; '' for a single reading. */
export const partNote = (part, parts) => (parts > 1
  ? `[These files are part ${part} of ${parts} of the papers of this mail. The mail may name invoices whose papers are in another part: give only the invoices whose papers are among these files.]\n\n`
  : '');

/**
 * Every invoice of the parts read, once: { key, part, index, invoiceNo, invoiceDate, currency, totalValue, incoterm,
 * itemCount, consignee }. `parts` are [{ data: the reading of that part }]. An invoice number that two parts give
 * (one from its papers, the other only from the words of the mail) is listed where it has the most items.
 */
export function invoicesOfParts(parts) {
  const rows = (parts || []).flatMap((part, partIndex) => ((part && part.data && part.data.invoices) || []).map((invoice, index) => ({
    key: `${partIndex}:${index}`,
    part: partIndex,
    index,
    invoiceNo: String(invoice.invoiceNo || '').trim(),
    invoiceDate: invoice.invoiceDate || '',
    currency: invoice.currency || '',
    totalValue: invoice.totalValue,
    incoterm: invoice.incoterm || '',
    itemCount: (invoice.items || []).length,
    consignee: String((invoice.consignee && invoice.consignee.name) || (part.data.consignee && part.data.consignee.name) || '').trim(),
  })));
  const best = new Map();
  for (const row of rows) {
    const number = lettersOf(row.invoiceNo);
    if (!number) continue;
    const known = best.get(number);
    if (!known || row.itemCount > known.itemCount) best.set(number, row);
  }
  return rows.filter((row) => !lettersOf(row.invoiceNo) || best.get(lettersOf(row.invoiceNo)) === row);
}

/** The first invoice of the list that has not been put in a job yet (the first of all when every one has). */
export const nextInvoiceToPut = (rows, put) => (rows || []).find((row) => !(put && put[row.key])) || (rows || [])[0] || null;

// ---- the reading kept for the next jobs

let kept = null;

/** Keeps the reading ({ parts, mailUsed, readInfo, put }) for this user until a new one is read. */
export function keepReading(owner, reading, now = Date.now()) {
  kept = { ...reading, owner: String(owner ?? ''), readAt: (reading && reading.readAt) || now };
  return kept;
}

/** The reading kept for this user; null when there is none, it is another user's, or it is older than four hours. */
export function keptReadingOf(owner, now = Date.now()) {
  if (!kept || kept.owner !== String(owner ?? '') || now - kept.readAt > KEEP_MS) return null;
  return kept;
}

/** Notes on the kept reading that this invoice (by its key) went into a job; gives the notes of all invoices. */
export function markInvoicePut(key, where, now = Date.now()) {
  if (!kept) return {};
  kept = { ...kept, put: { ...(kept.put || {}), [key]: { jobNo: String((where && where.jobNo) || ''), at: now } } };
  return kept.put;
}

export function forgetReading() {
  kept = null;
}
