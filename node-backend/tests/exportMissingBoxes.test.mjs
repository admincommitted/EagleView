// The number on the export job's tabs: which must-fill boxes are still empty (frontend/src/utils/exportMissingBoxes.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyItemBoxes, missingBoxes, missingTooltip } from '../../frontend/src/utils/exportMissingBoxes.js';

const FULL_HEADER = {
  customsPortCode: 'INDEL4',
  chaNo: 'R-25/2002',
  shipperName: 'VISION RX LAB',
  shipperGstin: '07AAACV1234A1Z5',
  shipperAddress1: 'PLOT 4',
  shipperPin: '110020',
  consigneeName: 'OPTICS LTD',
  consigneeAddress1: '1 HIGH STREET',
  loadingPortCode: 'INDEL4',
  destCountryCode: 'GB',
  destPortCode: 'GBLON',
  stateOriginCode: '07',
  discCountryCode: 'GB',
  discPortCode: 'GBLON',
  natureOfCargo: 'P',
};
const FULL_INVOICE = {
  no: '0511',
  date: '2026-12-20',
  value: '851.52',
  currency: 'EUR',
  exchRate: '96.85',
  pymtNature: 'DP',
};
const FULL_ITEM = {
  invSr: 1,
  itemSr: 1,
  scheme: '60 - EOU',
  ritc: '90015000',
  desc: 'LENSES',
  qty: '10',
  unit: 'PCS',
  per: '1',
  rate: '85.15',
  rateUnit: 'PCS',
  endUse: 'GNX200',
  igstPayStatus: 'Export Under Bond (LUT)',
  stateCode: '07',
  districtCode: '094',
};

test('a job with every must-fill box filled has nothing to show', () => {
  const missing = missingBoxes({ ...FULL_HEADER, invoices: [FULL_INVOICE] }, [FULL_ITEM]);
  assert.deepEqual(missing, { header: [], invoices: [], items: [] });
});

test('a blank job lists the SB Header boxes by name, and says that there is no invoice and no item yet', () => {
  const missing = missingBoxes({}, []);
  assert.equal(missing.header.length, 15);
  assert.ok(missing.header.includes('CHA No.'));
  assert.ok(missing.header.includes('Destination Port'));
  assert.deepEqual(missing.invoices, ['No invoice yet']);
  assert.deepEqual(missing.items, ['No item yet']);
});

test('a name-and-code pair is still to fill while its code is empty, whatever the name box says', () => {
  const nameOnly = missingBoxes({ ...FULL_HEADER, destPortCode: ' ', destPortName: 'LONDON' });
  assert.deepEqual(nameOnly.header, ['Destination Port']);
  const codeOnly = missingBoxes({ ...FULL_HEADER, destPortName: '' });
  assert.deepEqual(codeOnly.header, []);
});

test('an invoice without its Nature of Payment is named with its serial', () => {
  const missing = missingBoxes(
    { ...FULL_HEADER, invoices: [FULL_INVOICE, { ...FULL_INVOICE, pymtNature: '', exchRate: '' }] },
    [],
  );
  assert.deepEqual(missing.invoices, ['Invoice 2: Curr / Rate', 'Invoice 2: Pymt. Nature']);
});

test('an invoice read from a file is read by its file names too', () => {
  const fromFile = {
    invoiceNo: '77',
    invoiceDate: '2026-12-01',
    invoiceValue: '100',
    currency: 'USD',
    exchangeRate: '91.5',
    pymtNature: 'AP',
  };
  assert.deepEqual(missingBoxes({ invoices: [fromFile] }, []).invoices, []);
});

test('an item: a quantity or rate of 0 and an IGST Status left on "Select" are still to fill', () => {
  assert.deepEqual(emptyItemBoxes(FULL_ITEM), []);
  assert.deepEqual(emptyItemBoxes({ ...FULL_ITEM, qty: '0', rate: '', igstPayStatus: 'Select', districtCode: '' }), [
    'Qty',
    'Rate',
    'IGST Status',
    'District',
  ]);
});

test('an item against payment of IGST needs its IGST rate; under LUT it does not', () => {
  const paid = { ...FULL_ITEM, igstPayStatus: 'Export Against Payment (P)', igstRate: '0', igstAmt: '0' };
  assert.deepEqual(emptyItemBoxes(paid), ['IGST Rate %']);
  assert.deepEqual(emptyItemBoxes({ ...paid, igstRate: '5' }), []);
  // the amount typed by hand (IGST Based On: MANUAL) is enough
  assert.deepEqual(emptyItemBoxes({ ...paid, igstRate: '', igstAmt: '13288' }), []);
  assert.deepEqual(emptyItemBoxes({ ...paid, igstPayStatus: 'Export Under Bond (LUT)' }), []);
  assert.deepEqual(emptyItemBoxes({ ...paid, igstPayStatus: 'Not Applicable (NA)' }), []);
});

test('the items are read through the item form, so a list row that keeps other names is not called empty', () => {
  const row = { ...FULL_ITEM, unit: undefined, rate: undefined, uqc: 'PCS', price: '85.15', itemSr: 3 };
  const formOf = (item) => ({ ...item, unit: item.unit || item.uqc, rate: item.rate ?? item.price });
  assert.deepEqual(missingBoxes({}, [row], formOf).items, []);
  assert.deepEqual(missingBoxes({}, [{ ...row, endUse: '' }], formOf).items, ['Item 1/3: End Use']);
});

test('the tooltip names the first boxes and says how many more there are', () => {
  assert.equal(missingTooltip([]), '');
  assert.equal(missingTooltip(['CHA No.', 'Exporter']), 'Still to fill:\nCHA No.\nExporter');
  const many = Array.from({ length: 15 }, (_, index) => `Box ${index + 1}`);
  const lines = missingTooltip(many).split('\n');
  assert.equal(lines.length, 14);
  assert.equal(lines.at(-1), '+ 3 more');
});

test('the header boxes that are must-fill on some jobs only are counted on those jobs', () => {
  const job = { ...FULL_HEADER, invoices: [FULL_INVOICE] };
  // a job with drawback items needs the Drawback A/C No, as the SB Header marks it
  assert.deepEqual(missingBoxes(job, [FULL_ITEM], undefined, { hasDrawback: true }).header, ['Drawback A/C No']);
  assert.deepEqual(
    missingBoxes({ ...job, drawbackAcNo: '1234' }, [FULL_ITEM], undefined, { hasDrawback: true }).header,
    [],
  );
  assert.deepEqual(missingBoxes(job, [FULL_ITEM]).header, []);
  // an NFEI job needs its category
  assert.deepEqual(missingBoxes({ ...job, nfeiFlag: 'Yes' }, [FULL_ITEM]).header, ['NFEI Category']);
  assert.deepEqual(missingBoxes({ ...job, nfeiFlag: 'Yes', nfeiCategory: 'SAMPLES' }, [FULL_ITEM]).header, []);
  assert.deepEqual(missingBoxes({ ...job, nfeiFlag: 'No' }, [FULL_ITEM]).header, []);
});
