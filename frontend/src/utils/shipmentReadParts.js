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

// the numbers of three digits or more in a file name, each once, in the order they stand
const numbersIn = (name) => [...new Set((String(name || '').replace(/\.[a-z0-9]+$/i, '').match(/\d+/g) || []).filter((number) => number.length >= SHORTEST_NUMBER))];

/**
 * What ties each file to the other files of its invoice: the number in its name that the fewest other files share
 * ("Export Invoice 0511.pdf", "0511.pdf", "Packing List 0511.xlsx" -> 0511). A number only this file has ties it to
 * nothing, and one that more files carry than a reading takes is no invoice number (a date, a booking number: on a
 * real mail every packing list carried "IBR5770628" next to its own "E237"). Gives '' for a file that stands alone.
 */
function tiesOfFiles(names, size) {
  const count = new Map();
  for (const name of names) for (const number of numbersIn(name)) count.set(number, (count.get(number) || 0) + 1);
  return names.map((name) => numbersIn(name)
    .filter((number) => count.get(number) >= 2 && count.get(number) <= size)
    .reduce((best, number) => (!best || count.get(number) < count.get(best) ? number : best), ''));
}

// a paper that speaks for every invoice of the mail: an SLI (Shipper's Letter of Instruction), a shipping
// instruction or an annexure whose name carries no invoice number
const SHARED_PAPER = /(^| )(sli|shippers? letter|shipping instructions?|instructions?|annexure)( |$)/i;
const MOST_SHARED_PAPERS = 3;
export const isSharedPaper = (name) => !numbersIn(name).length && SHARED_PAPER.test(String(name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z]+/gi, ' ').trim());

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
  const ties = tiesOfFiles(all, size);
  all.forEach((name, position) => {
    // a place left empty belongs to a shared paper, which is added to every part by the call above
    if (name === null) return;
    const number = ties[position];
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

/**
 * Which file is which paper, as one line: "EXP 22.pdf (commercial invoice, packing list), SLI.pdf (SLI)". A file
 * that holds several papers is named once. `papers` are [{ file, kind }], as the AI gives them.
 */
export function papersLine(papers) {
  const kindsOfFile = new Map();
  for (const paper of papers || []) {
    if (!paper || !paper.file) continue;
    const kinds = kindsOfFile.get(paper.file) || [];
    if (paper.kind && !kinds.includes(paper.kind)) kinds.push(paper.kind);
    kindsOfFile.set(paper.file, kinds);
  }
  return [...kindsOfFile].map(([file, kinds]) => `${file}${kinds.length ? ` (${kinds.join(', ')})` : ''}`).join(', ');
}

/**
 * The line for an invoice whose papers hold no invoice at all - only a courier's waybill, a packing list, a
 * declaration: its value and items cannot come from them (27-Dec-2026: a mail of fifteen UPS waybills gave fifteen
 * invoice numbers and nothing else). '' when an invoice is among the papers, or when the AI named no papers.
 */
export function noInvoiceNote(papers) {
  const named = (papers || []).filter((paper) => paper && paper.file);
  if (!named.length || named.some((paper) => /invoice/i.test(paper.kind || ''))) return '';
  return `None of the papers of this invoice is an invoice (${papersLine(named)}), so its value and items are not here. Read the client's mail that carries the invoice - together with these papers if they belong to it.`;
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
