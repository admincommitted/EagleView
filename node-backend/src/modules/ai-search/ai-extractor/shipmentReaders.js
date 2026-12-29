// Who reads the papers of an export shipment (AI Read Documents): Gemini, Claude, or both. With both, the two answers
// are compared and every value they disagree on is handed to the screen, so the operator knows where to look.
// This file holds the parts with no network and no database in them.

import { fileHeading } from './shipmentDocuments.js';

export const READERS = ['gemini', 'claude', 'both'];
export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-6';
export const CLAUDE_MAX_TOKENS = 16000; // a mail with seven invoices is a long answer

const PICTURE_TYPE = /^image\/(jpeg|png|webp|gif)$/;

export const DEFAULT_READER = 'claude';

/** Claude unless the setting names another reader; without a Claude key the plan below still reads with Gemini. */
export const readerOf = (value) =>
  READERS.includes(String(value || '').toLowerCase()) ? String(value).toLowerCase() : DEFAULT_READER;

/**
 * Which readers to run: the one asked for, and Gemini in place of Claude when there is no Claude key (`note` says
 * so). With 'both' and no Claude key only Gemini runs.
 */
export function readerPlan(reader, hasClaudeKey) {
  const wanted = readerOf(reader);
  if (wanted === 'gemini') return { run: ['gemini'], note: '' };
  if (!hasClaudeKey) return { run: ['gemini'], note: 'No Claude API key in Settings - read with Gemini.' };
  return { run: wanted === 'both' ? ['gemini', 'claude'] : ['claude'], note: '' };
}

/**
 * The papers as the content of one Claude message: every PDF / picture under a line with its file name (so the
 * answer can say which file is which paper), then the text, then the instructions.
 */
export function claudeContent(files, text, prompt) {
  const blocks = (files || []).flatMap((file, index) => {
    const data = file.buffer.toString('base64');
    return [
      { type: 'text', text: fileHeading(file, index) },
      PICTURE_TYPE.test(file.mimetype || '')
        ? { type: 'image', source: { type: 'base64', media_type: file.mimetype, data } }
        : { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } },
    ];
  });
  if (text) blocks.push({ type: 'text', text });
  blocks.push({ type: 'text', text: prompt });
  return blocks;
}

// what may follow the quote that closes a JSON string: the end of a key, of an object, of a list, or a comma
// before the next key, string, object or list
const CLOSES_STRING = /^\s*(:|\}|\]|$|,\s*(?:"|\{|\[|\}|\]|-?\d|true\b|false\b|null\b))/;

/**
 * A JSON text in which a string holds a bare double quote - the inch mark of 1/2" HOSE, a "quoted" word - with
 * those quotes escaped, so it can be parsed. A quote inside a string closes it only when what follows is what JSON
 * allows after a string; any other quote there is part of the text. Line breaks inside a string are escaped too.
 */
export function withInnerQuotesEscaped(text) {
  let out = '';
  let inString = false;
  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (!inString) {
      if (char === '"') inString = true;
      out += char;
    } else if (char === '\\') {
      out += char + (text[at + 1] ?? '');
      at += 1;
    } else if (char === '"') {
      if (CLOSES_STRING.test(text.slice(at + 1, at + 40))) {
        inString = false;
        out += char;
      } else {
        out += '\\"';
      }
    } else if (char === '\n') {
      out += '\\n';
    } else if (char === '\r') {
      out += '\\r';
    } else {
      out += char;
    }
  }
  return out;
}

/**
 * The JSON inside Claude's answer: its text blocks joined, a markdown fence or words around the object dropped.
 * An answer that does not parse because of a bare quote inside a description is mended and read; one that was cut
 * off because it grew past the answer limit says so, instead of a parse error nobody can act on.
 */
export function claudeAnswerJson(answer) {
  const text = ((answer && answer.content) || [])
    .filter((block) => block && block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();
  const from = text.indexOf('{');
  const to = text.lastIndexOf('}');
  if (from < 0 || to <= from) throw new Error('Claude did not answer with JSON');
  const json = text.slice(from, to + 1);
  try {
    return JSON.parse(json);
  } catch (error) {
    if (answer.stop_reason === 'max_tokens') {
      throw new Error('the answer was cut off because it is too long - read fewer files at a time');
    }
    try {
      return JSON.parse(withInnerQuotesEscaped(json));
    } catch {
      throw error;
    }
  }
}

const lettersOf = (value) =>
  String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
const numberOf = (value) => {
  const number = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(number) ? number : null;
};
const isEmpty = (value) => value === undefined || value === null || value === '' || value === 0 || value === false;

// two values read alike: both empty, the same figure to the paisa, or the same letters and digits
function sameValue(first, second, numeric) {
  if (isEmpty(first) && isEmpty(second)) return true;
  if (numeric) {
    const a = numberOf(first);
    const b = numberOf(second);
    return a !== null && b !== null && Math.abs(a - b) < 0.011;
  }
  return lettersOf(first) === lettersOf(second);
}

const HEADER_FIELDS = [
  ['exporter.iec', 'IEC'],
  ['exporter.gstin', 'GSTIN'],
  ['exporter.branchCode', 'Branch code'],
  ['exporter.adCode', 'AD code'],
  ['consignee.name', 'Consignee'],
  ['destinationCountry', 'Country of destination'],
  ['portOfDischarge', 'Port of discharge'],
  ['packages', 'Packages', true],
  ['grossWeightKg', 'Gross weight', true],
  ['netWeightKg', 'Net weight', true],
  ['commissionPercent', 'Commission %', true],
  ['igstStatus', 'IGST status'],
  ['endUse', 'End use'],
  ['marks', 'Marks & Numbers'],
];
const INVOICE_FIELDS = [
  ['invoiceNo', 'number'],
  ['invoiceDate', 'date'],
  ['currency', 'currency'],
  ['incoterm', 'terms'],
  ['totalValue', 'total value', true],
  ['freight', 'freight', true],
  ['insurance', 'insurance', true],
  ['paymentDays', 'payment days', true],
];
const ITEM_FIELDS = [
  ['ritc', 'RITC'],
  ['qty', 'quantity', true],
  ['unitPrice', 'rate', true],
  ['amount', 'amount', true],
];

const valueAt = (object, path) => path.split('.').reduce((value, key) => (value == null ? value : value[key]), object);
const shown = (value) => (isEmpty(value) ? '(nothing)' : String(value));

/**
 * Where two readings of the same papers disagree: [{ field, first, second }], `first` being the reading the screen
 * uses. Only the values that decide the Shipping Bill are compared; descriptions are not (two readers word them
 * differently without either being wrong).
 */
export function shipmentDifferences(first, second) {
  const differences = [];
  const add = (field, a, b, numeric) => {
    if (!sameValue(a, b, numeric)) differences.push({ field, first: shown(a), second: shown(b) });
  };
  for (const [path, label, numeric] of HEADER_FIELDS) add(label, valueAt(first, path), valueAt(second, path), numeric);
  const firstInvoices = (first && first.invoices) || [];
  const secondInvoices = (second && second.invoices) || [];
  if (firstInvoices.length !== secondInvoices.length)
    add('Number of invoices', firstInvoices.length, secondInvoices.length, true);
  firstInvoices.forEach((invoice, index) => {
    const other = secondInvoices[index];
    if (!other) return;
    const name = `Invoice ${index + 1}`;
    for (const [key, label, numeric] of INVOICE_FIELDS) add(`${name} ${label}`, invoice[key], other[key], numeric);
    const items = invoice.items || [];
    const otherItems = other.items || [];
    if (items.length !== otherItems.length) add(`${name} number of items`, items.length, otherItems.length, true);
    items.forEach((item, itemIndex) => {
      const otherItem = otherItems[itemIndex];
      if (!otherItem) return;
      for (const [key, label, numeric] of ITEM_FIELDS)
        add(`${name} item ${itemIndex + 1} ${label}`, item[key], otherItem[key], numeric);
    });
  });
  return differences;
}

/**
 * The tokens of the questions asked of Claude in one reading, added up: { input, output }. Tokens read from or
 * written to Claude's cache are input all the same; a question with no count adds nothing.
 */
export function tokensUsed(usages) {
  const count = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  return (usages || []).reduce(
    (sum, usage) => ({
      input:
        sum.input +
        count(usage && usage.input_tokens) +
        count(usage && usage.cache_read_input_tokens) +
        count(usage && usage.cache_creation_input_tokens),
      output: sum.output + count(usage && usage.output_tokens),
    }),
    { input: 0, output: 0 },
  );
}
