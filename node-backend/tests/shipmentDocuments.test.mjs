import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clientRulesPrompt,
  SHIPMENT_PROMPT,
  withPaymentSource,
  invoiceWithoutTax,
  shipmentTextPart,
  tidyShipment,
  fileHeading,
} from '../src/modules/ai-search/ai-extractor/shipmentDocuments.js';

test('the mail text and the Excel sheets become one block, the mail first', () => {
  const text = shipmentTextPart({
    mailText: 'Kindly use AD code 6680002',
    sheets: JSON.stringify([{ name: 'INV.xlsx', text: 'Invoice No | 25' }]),
  });
  assert.match(text, /^TEXT OF THE CLIENT'S MAIL:\nKindly use AD code 6680002/);
  assert.match(text, /EXCEL FILE "INV.xlsx"[^\n]*\nInvoice No \| 25$/);
});

test('nothing to read gives an empty text, and sheets that are not a list are left out', () => {
  assert.equal(shipmentTextPart({}), '');
  assert.equal(shipmentTextPart({ mailText: '  ', sheets: 'not json' }), '');
  assert.equal(shipmentTextPart({ sheets: [{ name: 'A', text: '' }] }), '');
});

test('a very long mail is cut and says so', () => {
  const text = shipmentTextPart({ mailText: 'x'.repeat(30000) });
  assert.ok(text.length < 21000);
  assert.match(text, /\[cut here - the text is longer\]$/);
});

test('an answer always comes back with invoices, items and notes as lists', () => {
  const tidy = tidyShipment({ exporter: null, invoices: [{ invoiceNo: 'A1' }, null], notes: [' check AD code ', ''] });
  assert.deepEqual(tidy.exporter, {});
  assert.equal(tidy.invoices.length, 2);
  assert.deepEqual(tidy.invoices[0].items, []);
  assert.deepEqual(tidy.notes, ['check AD code']);
  assert.deepEqual(tidyShipment('nonsense').invoices, []);
});

test('the nature of payment is one of AP / LC / DA / DP or nothing, and says where it came from', () => {
  const read = tidyShipment({
    invoices: [
      { invoiceNo: 'A1', paymentNature: ' d/p ', paymentTerms: ' D/P at sight ' },
      { invoiceNo: 'A2', paymentNature: 'open account', paymentTerms: '180 days' },
      { invoiceNo: 'A3' },
    ],
  });
  assert.deepEqual(
    read.invoices.map((invoice) => [invoice.paymentNature, invoice.paymentTerms]),
    [
      ['DP', 'D/P at sight'],
      ['', '180 days'],
      ['', ''],
    ],
  );
  // the exporter's rules gave the second invoice its nature and left the first as the papers had it
  const afterRules = {
    ...read,
    invoices: read.invoices.map((invoice, index) => (index === 1 ? { ...invoice, paymentNature: 'DP' } : invoice)),
  };
  assert.deepEqual(
    withPaymentSource(read, afterRules).invoices.map((invoice) => invoice.paymentNatureFrom),
    ['papers', 'rules', ''],
  );
  assert.match(SHIPMENT_PROMPT, /"paymentNature"/);
});

test('an answer in the one-invoice shape is taken as one invoice', () => {
  const tidy = tidyShipment({ invoiceNo: 'ERX/1', currency: 'EUR', items: [{ desc: 'LENS', qty: 2 }] });
  assert.equal(tidy.invoices.length, 1);
  assert.equal(tidy.invoices[0].invoiceNo, 'ERX/1');
  assert.equal(tidy.invoices[0].items[0].desc, 'LENS');
});

const item = (amount) => ({ desc: 'LENS', qty: 1, unitPrice: amount, amount });

test('a total read with 5% IGST in it becomes the goods value, with the tax kept apart (seen on 26-Dec-2026)', () => {
  const read = { invoiceNo: 'ERX/26/DEC/0510', currency: 'INR', totalValue: 967370, items: [item(921305)] };
  const { invoice, correction } = invoiceWithoutTax(read);
  assert.equal(invoice.totalValue, 921305);
  assert.equal(invoice.igstAmountInr, 46065);
  assert.equal(invoice.taxableValueInr, 921305);
  assert.match(correction, /967370\.00, has 5% tax of 46065\.00/);
  const tidy = tidyShipment({ invoices: [read], otherInstructions: [' use UPS account ', null] });
  assert.equal(tidy.invoices[0].totalValue, 921305);
  assert.equal(tidy.corrections.length, 1);
  assert.deepEqual(tidy.otherInstructions, ['use UPS account']);
});

test('the tax printed on the invoice settles it even when it is not a round rate', () => {
  const { invoice, correction } = invoiceWithoutTax({
    currency: 'EUR',
    totalValue: 1073.4,
    gstAmount: 73.4,
    items: [item(1000)],
  });
  assert.equal(invoice.totalValue, 1000);
  assert.equal(invoice.igstAmountInr, undefined); // not a rupee invoice: the rupee boxes are left alone
  assert.match(correction, /the tax printed of 73\.40/);
});

test('a total that is right, or differs for another reason, is left exactly as read', () => {
  const right = { currency: 'USD', totalValue: 500, items: [item(200), item(300)] };
  assert.deepEqual(invoiceWithoutTax(right), { invoice: right, correction: '' });
  // freight of exactly 5% is freight, not tax
  const cif = { currency: 'USD', totalValue: 1050, freight: 50, items: [item(1000)] };
  assert.equal(invoiceWithoutTax(cif).invoice.totalValue, 1050);
  // an odd gap is not explained by any rate: the operator gets the usual warning instead
  const odd = { currency: 'USD', totalValue: 1077, items: [item(1000)] };
  assert.equal(invoiceWithoutTax(odd).invoice.totalValue, 1077);
  // items that add up to MORE than the total are never touched
  const less = { currency: 'INR', totalValue: 900, items: [item(1000)] };
  assert.equal(invoiceWithoutTax(less).invoice.totalValue, 900);
});

test('a rupee invoice read the right way still gets its IGST box from the tax printed', () => {
  const { invoice, correction } = invoiceWithoutTax({
    currency: 'INR',
    totalValue: 1000,
    gstAmount: 50,
    items: [item(1000)],
  });
  assert.equal(invoice.igstAmountInr, 50);
  assert.equal(correction, '');
});

test('the notes of an invoice come back as a clean list', () => {
  const tidy = tidyShipment({
    invoices: [{ invoiceNo: 'A1', notes: [' A1: check the port ', '', null] }, { invoiceNo: 'B2' }],
  });
  assert.deepEqual(tidy.invoices[0].notes, ['A1: check the port']);
  assert.deepEqual(tidy.invoices[1].notes, []);
});

test('charges added and amounts taken off are not mistaken for tax, and tax on top of them is still found', () => {
  const read = {
    invoiceNo: 'ERX/26/DEC/0511',
    currency: 'EUR',
    totalValue: 851.52,
    addedCharges: [
      { label: 'Service Charge', amount: '82.00' },
      { label: '', amount: 0 },
    ],
    deductions: [{ label: 'Less Imported Frames', amount: -205 }],
    items: [{ qty: 41, unitPrice: 23.76878, amount: 974.52 }],
  };
  const tidy = tidyShipment({ invoices: [read] });
  assert.equal(tidy.invoices[0].totalValue, 851.52);
  assert.deepEqual(tidy.corrections, []);
  assert.deepEqual(tidy.invoices[0].addedCharges, [{ label: 'Service Charge', amount: 82 }]);
  assert.deepEqual(tidy.invoices[0].deductions, [{ label: 'Less Imported Frames', amount: 205 }]);
  // the same invoice read with 5% tax on top
  const taxed = invoiceWithoutTax({ ...tidy.invoices[0], totalValue: 894.1 });
  assert.equal(taxed.invoice.totalValue, 851.52);
  assert.match(taxed.correction, /has 5% tax of 42\.58/);
});

test('the question about the client rules carries the reading and the rules, and the answer keeps what was applied', () => {
  const prompt = clientRulesPrompt(
    { exporter: { iec: '0288049306' }, endUse: 'GNX200' },
    '  End use is always GNX100.  ',
  );
  assert.match(prompt, /"iec":"0288049306"/);
  assert.match(prompt, /THE STANDING INSTRUCTIONS OF THIS EXPORTER:\nEnd use is always GNX100\.$/);
  const tidy = tidyShipment({
    endUse: 'GNX100',
    rulesApplied: [' End use GNX100 (rule: always GNX100) ', ''],
    invoices: [],
  });
  assert.deepEqual(tidy.rulesApplied, ['End use GNX100 (rule: always GNX100)']);
  assert.deepEqual(tidyShipment({}).rulesApplied, []);
});

// The rules the reading got after 15 jobs were set against their iCAFFE checklists (27-Dec-2026).
test("the reading is told the office's way for the end use, the marks, the consignee and the HS code", () => {
  // GNX200 only when the papers say what the goods are for: being a manufacturer or an EOU is no reason
  assert.match(SHIPMENT_PROMPT, /for manufacture, for actual use/);
  assert.match(
    SHIPMENT_PROMPT,
    /That the exporter is a manufacturer, an EOU or made the goods\s+itself says nothing about their use/,
  );
  assert.doesNotMatch(SHIPMENT_PROMPT, /exporter's own manufacture \(manufacturer exporter/);
  // the marks hold the declaration alone; words for the consignee's name have a box of their own
  assert.match(
    SHIPMENT_PROMPT,
    /An instruction about the commission, the AD code or the bank, and words\s+meant to follow the consignee's name, are not marks/,
  );
  assert.match(SHIPMENT_PROMPT, /"afterName"/);
  // an HS code that differs between the two invoices: the GST tax invoice's is taken, and a note says so
  assert.match(SHIPMENT_PROMPT, /take the code of the GST tax invoice/);
});

test('the answer says which file is which paper: of an invoice, or of no invoice at all', () => {
  const tidy = tidyShipment({
    invoices: [
      {
        invoiceNo: 'EXP/22',
        papers: [
          { file: ' EXP 22.pdf ', kind: 'commercial invoice' },
          { file: 'SLI.pdf', kind: 'SLI' },
          { kind: 'no file named' },
          null,
        ],
      },
      { invoiceNo: 'EXP/23' },
    ],
    otherPapers: [{ file: 'Purchase bills.pdf', kind: 'purchase bill' }, 'nonsense'],
  });
  assert.deepEqual(tidy.invoices[0].papers, [
    { file: 'EXP 22.pdf', kind: 'commercial invoice' },
    { file: 'SLI.pdf', kind: 'SLI' },
  ]);
  assert.deepEqual(tidy.invoices[1].papers, []);
  assert.deepEqual(tidy.otherPapers, [{ file: 'Purchase bills.pdf', kind: 'purchase bill' }]);
  assert.deepEqual(tidyShipment({}).otherPapers, []);
  // the line that names a file to the model
  assert.equal(fileHeading({ originalname: 'Packing List 0511.pdf' }, 1), 'FILE 2: "Packing List 0511.pdf"');
  assert.equal(fileHeading({}, 0), 'FILE 1: "file 1"');
  // and the instructions ask for it, and speak of the SLI
  assert.match(SHIPMENT_PROMPT, /"papers": \[\{ "file"/);
  assert.match(SHIPMENT_PROMPT, /An SLI \(Shipper's Letter of Instruction\)/);
});
