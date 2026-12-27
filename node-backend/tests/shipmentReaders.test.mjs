import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  claudeAnswerJson,
  claudeContent,
  readerOf,
  readerPlan,
  shipmentDifferences,
  tokensUsed,
} from '../src/modules/ai-search/ai-extractor/shipmentReaders.js';

test('the reader is claude unless the setting names gemini or both', () => {
  assert.equal(readerOf('Claude'), 'claude');
  assert.equal(readerOf('both'), 'both');
  assert.equal(readerOf('gpt'), 'claude');
  assert.equal(readerOf(undefined), 'claude');
  assert.equal(readerOf('GEMINI'), 'gemini');
  // no setting and no Claude key: the papers are still read, by Gemini
  assert.deepEqual(readerPlan(undefined, false).run, ['gemini']);
});

test('without a Claude key Gemini reads, and the screen is told why', () => {
  assert.deepEqual(readerPlan('gemini', true), { run: ['gemini'], note: '' });
  assert.deepEqual(readerPlan('claude', true), { run: ['claude'], note: '' });
  assert.deepEqual(readerPlan('both', true), { run: ['gemini', 'claude'], note: '' });
  assert.deepEqual(readerPlan('claude', false), {
    run: ['gemini'],
    note: 'No Claude API key in Settings - read with Gemini.',
  });
  assert.deepEqual(readerPlan('both', false).run, ['gemini']);
});

test('a PDF goes to Claude as a document, a scan as an image, each under its file name, then the text and the instructions', () => {
  const content = claudeContent(
    [
      { buffer: Buffer.from('%PDF'), mimetype: 'application/pdf', originalname: 'Export Invoice 0511.pdf' },
      { buffer: Buffer.from('jpg'), mimetype: 'image/jpeg', originalname: 'SLI.jpeg' },
      { buffer: Buffer.from('x'), mimetype: '' },
    ],
    'TEXT OF THE MAIL',
    'Return JSON',
  );
  assert.deepEqual(
    content.map((block) => block.type),
    ['text', 'document', 'text', 'image', 'text', 'document', 'text', 'text'],
  );
  // the name line lets the answer say which file is which paper; a file without a name is called by its place
  assert.deepEqual(
    [content[0].text, content[2].text, content[4].text],
    ['FILE 1: "Export Invoice 0511.pdf"', 'FILE 2: "SLI.jpeg"', 'FILE 3: "file 3"'],
  );
  assert.deepEqual(content[1].source, {
    type: 'base64',
    media_type: 'application/pdf',
    data: Buffer.from('%PDF').toString('base64'),
  });
  assert.equal(content[3].source.media_type, 'image/jpeg');
  assert.equal(content[7].text, 'Return JSON');
  assert.deepEqual(
    claudeContent([], '', 'P').map((block) => block.text),
    ['P'],
  );
});

test("the JSON is taken out of Claude's answer, with or without a fence or words around it", () => {
  assert.deepEqual(claudeAnswerJson({ content: [{ type: 'text', text: '{"invoices":[]}' }] }), { invoices: [] });
  assert.deepEqual(claudeAnswerJson({ content: [{ type: 'text', text: 'Here it is:\n```json\n{"a":1}\n```' }] }), {
    a: 1,
  });
  assert.deepEqual(
    claudeAnswerJson({
      content: [
        { type: 'text', text: '{"a":' },
        { type: 'text', text: '2}' },
      ],
    }),
    { a: 2 },
  );
  assert.throws(
    () => claudeAnswerJson({ content: [{ type: 'text', text: 'I cannot read this.' }] }),
    /did not answer with JSON/,
  );
  assert.throws(() => claudeAnswerJson(undefined), /did not answer with JSON/);
});

const READING = {
  exporter: { iec: '0288049306', gstin: '06AABCG0673M2ZI', adCode: '6680002' },
  consignee: { name: 'Buyer Trading Ltd' },
  destinationCountry: 'Ireland',
  packages: 4,
  grossWeightKg: 50,
  netWeightKg: 46,
  commissionPercent: 12.5,
  igstStatus: 'P',
  invoices: [
    {
      invoiceNo: 'ERX/26/SYS/2160',
      invoiceDate: '2026-12-26',
      currency: 'EUR',
      incoterm: 'Ex- Works',
      totalValue: 3268.56,
      items: [{ desc: 'Ophthalmic Lenses', ritc: '90015000', qty: 2280, unitPrice: 1.43358, amount: 3268.56 }],
    },
  ],
};

test('two readings that say the same in other words have no difference', () => {
  const other = structuredClone(READING);
  other.exporter.iec = ' 0288049306 ';
  other.consignee.name = 'BUYER TRADING LTD.';
  other.grossWeightKg = '50.00';
  other.invoices[0].incoterm = 'EX-WORKS';
  other.invoices[0].items[0].desc = 'OPHTHALMIC LENSES (HS 90015000)';
  other.invoices[0].freight = 0;
  assert.deepEqual(shipmentDifferences(READING, other), []);
});

test('a figure, a code or a count read differently is named with both readings', () => {
  const other = structuredClone(READING);
  other.invoices[0].totalValue = 3286.56;
  other.invoices[0].items[0].ritc = '90014090';
  other.exporter.adCode = '';
  other.netWeightKg = 64;
  assert.deepEqual(shipmentDifferences(READING, other), [
    { field: 'AD code', first: '6680002', second: '(nothing)' },
    { field: 'Net weight', first: '46', second: '64' },
    { field: 'Invoice 1 total value', first: '3268.56', second: '3286.56' },
    { field: 'Invoice 1 item 1 RITC', first: '90015000', second: '90014090' },
  ]);
  const fewer = { ...READING, invoices: [] };
  assert.deepEqual(shipmentDifferences(READING, fewer), [
    { field: 'Number of invoices', first: '1', second: '(nothing)' },
  ]);
  const moreItems = structuredClone(READING);
  moreItems.invoices[0].items.push({ ritc: '90015000', qty: 1 });
  assert.deepEqual(shipmentDifferences(READING, moreItems), [
    { field: 'Invoice 1 number of items', first: '1', second: '2' },
  ]);
});

test('the tokens of the questions of one reading are added up', () => {
  assert.deepEqual(
    tokensUsed([
      { input_tokens: 18400, output_tokens: 2300 },
      { input_tokens: 2100, output_tokens: 1900, cache_read_input_tokens: 500 },
    ]),
    { input: 21000, output: 4200 },
  );
  assert.deepEqual(tokensUsed([{}, null, { input_tokens: 'x' }]), { input: 0, output: 0 });
  assert.deepEqual(tokensUsed(undefined), { input: 0, output: 0 });
});
