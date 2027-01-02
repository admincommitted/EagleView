// Two things ICEGATE rejected on the first Shipping Bill filed from EagleView (EXP/DEL/26/1014, 02-01-2027):
//   "Record missing for 380000/331000 For Supp documents for Inv serno 1"
//   "Tariff item is not eligible for RODTEP. RODTEPY/RODTEPN is not required in INFO TYPE For Inv./Item Ser No:1/1"
// The invoice document now goes on its invoice, and the "RoDTEP: no" row is left out for a tariff line that is not
// eligible. No database is read here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  claimNote,
  dayOf,
  dueInfoRows,
  indiaDay,
  isRodtepNoRow,
  keepRodtepFacts,
  leftOutNote,
  rodtepFacts,
  rodtepFactsOf,
  rodtepNotDue,
} from '../src/utils/customs/rodtepRows.js';
import {
  invoicesWithoutDocument,
  isInvoiceDocument,
  placeOfJobDocument,
} from '../src/utils/customs/sbDocumentChecks.js';
import { FIRST_LIST, lastDayOf, linesOfSaved } from '../src/modules/settings/validity-alerts/validityRules.js';
import { validateIcegateJson } from '../src/utils/customs/icegateValidate.js';

const info = (invoice, item, type, qualifier, code, measure = '', unit = '') => ({
  invoiceSerialNumber: invoice,
  itemSerialNumber: item,
  infoType: type,
  infoQualifier: qualifier,
  infoCode: code,
  infoMeasure: measure,
  infouqc: unit,
});
const ritcs = new Map([
  ['1/1', '33030090'],
  ['1/2', '30049099'],
]);
const rowsOfJob = () => [
  info(1, 1, 'ORC', 'STO', '09'),
  info(1, 1, 'CHR', 'SQC', '', '10', 'KGS'),
  info(1, 1, 'DTY', 'RDT', 'RODTEPN', '10', 'KGS'),
  info(1, 2, 'CHR', 'SQC', '', '2', 'KGS'),
  info(1, 2, 'DTY', 'RDT', 'RODTEPN', '2', 'KGS'),
];

test('the scheme is over from the day after its last day', () => {
  assert.equal(rodtepFacts({ day: '2026-12-31', validTill: '2026-12-31' }).ended, false);
  assert.equal(rodtepFacts({ day: '2027-01-01', validTill: '2026-12-31' }).ended, true);
  // a list that does not say, or a day that is not known: nothing is taken as ended
  assert.equal(rodtepFacts({ day: '2027-01-02', validTill: '' }).ended, false);
  assert.equal(rodtepFacts({ day: '', validTill: '2026-12-31' }).ended, false);
  assert.equal(rodtepFacts({ day: '2027-01-02', validTill: '31-12-2026' }).ended, false);
  assert.equal(rodtepFacts().ended, false);
});

test('after the last day no "RoDTEP: no" row is written, whatever the tariff line', () => {
  const facts = rodtepFacts({ day: '2027-01-02', validTill: '2026-12-31', listed: new Set(['33030090']) });
  assert.equal(rodtepNotDue(facts, '33030090'), 'ENDED');
  const left = dueInfoRows(rowsOfJob(), facts, ritcs);
  assert.deepEqual(
    left.map((row) => `${row.itemSerialNumber} ${row.infoQualifier}`),
    ['1 STO', '1 SQC', '2 SQC'],
  );
  assert.deepEqual(facts.leftOut, ['1/1', '1/2']);
  assert.match(leftOutNote(facts), /^RoDTEP ended on 31-12-2026 \(Settings > Validity Alerts\)/);
  assert.match(leftOutNote(facts), /Inv\/Item 1\/1, 1\/2/);
  assert.match(leftOutNote(facts), /put the new date in Settings > Validity Alerts/);
});

test('while the scheme runs, only a tariff line the RoDTEP master does not have loses its row', () => {
  const facts = rodtepFacts({ day: '2026-12-30', validTill: '2026-12-31', listed: new Set(['33030090']) });
  assert.equal(rodtepNotDue(facts, '33030090'), '');
  assert.equal(rodtepNotDue(facts, '3303 00 90'), '');
  assert.equal(rodtepNotDue(facts, '30049099'), 'NOT_LISTED');
  assert.equal(rodtepNotDue(facts, ''), ''); // an item without its RITC yet
  const left = dueInfoRows(rowsOfJob(), facts, ritcs);
  assert.equal(left.filter(isRodtepNoRow).length, 1);
  assert.equal(left.find(isRodtepNoRow).itemSerialNumber, 1);
  assert.deepEqual(facts.leftOut, ['1/2']);
  assert.match(leftOutNote(facts), /^The RoDTEP master does not have the RITC of Inv\/Item 1\/2/);
});

test('what is not known changes nothing: the rows are written as before', () => {
  // the master could not be read and the list has no date
  const unknown = rodtepFacts({ day: '2027-01-02', validTill: '', listed: null });
  assert.equal(dueInfoRows(rowsOfJob(), unknown, ritcs).length, 5);
  assert.deepEqual(unknown.leftOut, []);
  assert.equal(leftOutNote(unknown), '');
  // a file built without the facts at all
  const rows = rowsOfJob();
  assert.equal(dueInfoRows(rows, null, ritcs), rows);
  assert.equal(rodtepNotDue(null, '33030090'), '');
});

test('a claim is never dropped - the checks speak of it', () => {
  const ended = rodtepFacts({ day: '2027-01-02', validTill: '2026-12-31', listed: new Set() });
  const rows = [info(1, 1, 'DTY', 'RDT', 'RODTEPY', '10', 'KGS'), info(1, 1, 'dty', 'rdt', 'rodtepn', '10', 'KGS')];
  assert.deepEqual(
    dueInfoRows(rows, ended, ritcs).map((row) => row.infoCode),
    ['RODTEPY'],
  );
  // an ended scheme is told by the Validity Alerts warning; a tariff line the master does not have gets its own
  assert.equal(claimNote(ended, '33030090'), '');
  const running = rodtepFacts({ day: '2026-12-01', validTill: '2026-12-31', listed: new Set(['33030090']) });
  assert.equal(claimNote(running, '33030090'), '');
  assert.match(claimNote(running, '30049099'), /^RODTEPY: RITC 30049099 is not in the RoDTEP master/);
});

test('the day a Shipping Bill counts for', () => {
  assert.equal(dayOf('2027-01-02'), '2027-01-02');
  assert.equal(dayOf('2027-01-02T10:00:00.000Z'), '2027-01-02');
  assert.equal(dayOf('02-01-2027'), '2027-01-02');
  assert.equal(dayOf('02/01/2027'), '2027-01-02');
  assert.equal(dayOf('20270102'), '2027-01-02');
  assert.equal(dayOf(''), '');
  assert.equal(dayOf('soon'), '');
  // 19:30 UTC of 31 December is already 1 January in India
  assert.equal(indiaDay(Date.UTC(2026, 11, 31, 19, 30)), '2027-01-01');
  assert.equal(indiaDay(Date.UTC(2026, 11, 31, 18, 0)), '2026-12-31');
});

test('the last day of RoDTEP comes from Settings > Validity Alerts', () => {
  assert.equal(lastDayOf(FIRST_LIST, 'RODTEP'), '2026-12-31');
  assert.equal(lastDayOf(linesOfSaved(''), 'RODTEP'), '2026-12-31'); // nothing saved yet: the first list
  assert.equal(lastDayOf(linesOfSaved('not json'), 'RODTEP'), '2026-12-31');
  const extended = FIRST_LIST.map((line) => (line.id === 'rodtep' ? { ...line, validTill: '2027-03-31' } : line));
  assert.equal(lastDayOf(linesOfSaved(JSON.stringify(extended)), 'RODTEP'), '2027-03-31');
  assert.equal(lastDayOf(extended, 'ROSCTL'), '2026-12-31');
  // a line that is switched off, or a list without the scheme, says nothing
  const off = FIRST_LIST.map((line) => ({ ...line, isActive: false }));
  assert.equal(lastDayOf(off, 'RODTEP'), '');
  assert.equal(lastDayOf([], 'RODTEP'), '');
  assert.equal(lastDayOf(null, 'RODTEP'), '');
});

test('the invoice of a job with one invoice goes on that invoice, not on the whole SB', () => {
  assert.equal(isInvoiceDocument('380000'), true);
  assert.equal(isInvoiceDocument(331000), true);
  assert.equal(isInvoiceDocument('271000'), false);
  assert.equal(isInvoiceDocument(''), false);
  assert.deepEqual(placeOfJobDocument({ docCode: '380000' }, 1), { docFor: 'Invoice', invoiceSr: 1 });
  assert.deepEqual(placeOfJobDocument({ docCode: '331000' }, 1), { docFor: 'Invoice', invoiceSr: 1 });
  // the packing list, a certificate, the LUT stay with the whole SB
  assert.deepEqual(placeOfJobDocument({ docCode: '271000' }, 1), { docFor: 'SB', invoiceSr: 0 });
  assert.deepEqual(placeOfJobDocument({ docCode: '165000' }, 1), { docFor: 'SB', invoiceSr: 0 });
  // several invoices: nobody can tell which invoice the document is of
  assert.deepEqual(placeOfJobDocument({ docCode: '380000' }, 3), { docFor: 'SB', invoiceSr: 0 });
  assert.deepEqual(placeOfJobDocument({ docCode: '380000' }, 0), { docFor: 'SB', invoiceSr: 0 });
  assert.deepEqual(placeOfJobDocument(null, 1), { docFor: 'SB', invoiceSr: 0 });
});

const doc = (code, invoice, item = 0) => ({
  documentTypeCode: code,
  invoiceSerialNumber: invoice,
  itemSerialNumber: item,
});

test('every invoice is asked for its invoice document', () => {
  // as EXP/DEL/26/1014 went out: all four documents for the whole SB
  const asFiled = [doc('001000', 0), doc('380000', 0), doc('271000', 0), doc('165000', 0)];
  const lines = invoicesWithoutDocument([1], asFiled);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Invoice 1: no invoice document on this invoice - ICEGATE rejects the Shipping Bill/);
  assert.match(lines[0], /380000 Commercial invoice or 331000 Commercial invoice with packing list/);
  assert.match(lines[0], /380000 is attached for the whole SB now: change its Document for to Invoice$/);
  // on the invoice: fine, at invoice level or on one of its items
  assert.deepEqual(invoicesWithoutDocument([1], [doc('271000', 0), doc('380000', 1)]), []);
  assert.deepEqual(invoicesWithoutDocument([1], [doc('331000', 1, 2)]), []);
  // three invoices, the document on two of them
  const some = invoicesWithoutDocument([1, 2, 3], [doc('380000', 1), doc('380000', 3), doc('271000', 0)]);
  assert.equal(some.length, 1);
  assert.match(some[0], /^Invoice 2: /);
  assert.equal(/whole SB now/.test(some[0]), false);
  // no document at all has its own warning
  assert.deepEqual(invoicesWithoutDocument([1], []), []);
  assert.deepEqual(invoicesWithoutDocument([1], undefined), []);
});

// ---- the same through the checks of the file ----
const sbFile = (master) => ({ headerField: {}, master: { sbModel: [{}], ...master } });
const item = {
  invoiceSerialNumber: 1,
  itemSerialNumberInvoice: 1,
  schemeCode: '19',
  ritcCode: '33030090',
  rewardItem: 'N',
};
const lacksRow = (result) => result.warnings.some((line) => /SW Info DTY \/ RDT \(RODTEPY or RODTEPN/.test(line));

test('the checks ask for the invoice document and stop the file without it', () => {
  const invoiceModel = [{ invoiceSerialNumber: 1 }];
  const wrong = validateIcegateJson(
    'SB',
    sbFile({ invoiceModel, supportingDocs: [doc('380000', 0), doc('271000', 0)] }),
  );
  assert.equal(wrong.errors.filter((line) => /no invoice document on this invoice/.test(line)).length, 1);
  const right = validateIcegateJson(
    'SB',
    sbFile({ invoiceModel, supportingDocs: [doc('380000', 1), doc('271000', 0)] }),
  );
  assert.equal(
    right.errors.some((line) => /no invoice document on this invoice/.test(line)),
    false,
  );
  const none = validateIcegateJson('SB', sbFile({ invoiceModel, supportingDocs: [] }));
  assert.equal(
    none.errors.some((line) => /no invoice document on this invoice/.test(line)),
    false,
  );
  assert.equal(
    none.warnings.some((line) => /No supporting document/.test(line)),
    true,
  );
});

test('the checks do not ask for a RoDTEP row customs does not want, and say what was left out', () => {
  // as before: an item without the row is told
  assert.equal(lacksRow(validateIcegateJson('SB', sbFile({ itemModel: [item], infoType: [] }))), true);

  const ended = rodtepFacts({ day: '2027-01-02', validTill: '2026-12-31', listed: new Set(['33030090']) });
  ended.leftOut.push('1/1');
  const file = keepRodtepFacts(sbFile({ itemModel: [item], infoType: [] }), ended);
  assert.equal(rodtepFactsOf(file), ended);
  const result = validateIcegateJson('SB', file);
  assert.equal(lacksRow(result), false);
  assert.equal(result.warnings.filter((line) => /RoDTEP ended on 31-12-2026/.test(line)).length, 1);

  // the scheme runs and the master has the line: the row is asked for again
  const running = rodtepFacts({ day: '2026-12-30', validTill: '2026-12-31', listed: new Set(['33030090']) });
  assert.equal(
    lacksRow(validateIcegateJson('SB', keepRodtepFacts(sbFile({ itemModel: [item], infoType: [] }), running))),
    true,
  );

  // a claim on a tariff line the master does not have
  const claimed = keepRodtepFacts(
    sbFile({
      itemModel: [{ ...item, ritcCode: '30049099', rewardItem: 'Y' }],
      infoType: [info(1, 1, 'DTY', 'RDT', 'RODTEPY', '10', 'KGS')],
    }),
    running,
  );
  assert.equal(
    validateIcegateJson('SB', claimed).warnings.some((line) =>
      /RODTEPY: RITC 30049099 is not in the RoDTEP master/.test(line),
    ),
    true,
  );
});
