// "Inv. Val" of the checklist: what the buyer pays, as iCAFFE and Logi-Sys print it (frontend utils/exportFob.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { invoiceFobInr, invoicePayableFc } from '../../frontend/src/utils/exportFob.js';

const invoice = (more) => ({ currency: 'EUR', exchRate: '96.85', contractType: 'FOB', value: '974.52', ...more });

test('packing is added, discount and other deductions are taken off; commission changes nothing', () => {
  // iCAFFE job 33300: goods 974.52, service charge 82, less 205 -> Inv. Val 851.52
  assert.equal(invoicePayableFc(invoice({ packingAmount: '82', otherAmount: '205' })), 851.52);
  // Logi-Sys, 27-Dec-2026: 1028.20 + 82 - 205 - 10 = 895.20, and a commission of 5 leaves it there
  const usd = {
    currency: 'USD',
    exchRate: '91.5',
    contractType: 'FOB',
    value: '1028.20',
    packingAmount: '82',
    otherAmount: '205',
    discountAmount: '10',
  };
  assert.equal(invoicePayableFc(usd), 895.2);
  assert.equal(invoicePayableFc({ ...usd, commissionAmount: '5' }), 895.2);
});

test('on FOB terms it is the FOB in the invoice currency; freight and insurance of a CIF invoice stay inside it', () => {
  const fob = invoice({ packingAmount: '82', otherAmount: '205' });
  assert.equal(Math.round((invoiceFobInr(fob) / 96.85) * 100) / 100, invoicePayableFc(fob));
  assert.equal(
    invoicePayableFc(
      invoice({ contractType: 'CIF', freightAmount: '100', insuranceAmount: '10', discountAmount: '20' }),
    ),
    954.52,
  );
});

test('no charges: the value as typed; a charge in rupees is brought to the invoice currency', () => {
  assert.equal(invoicePayableFc(invoice({})), 974.52);
  assert.equal(invoicePayableFc(invoice({ packingAmount: '968.50', packingCurr: 'INR' })), 984.52);
});

test('no value, or a charge in a currency without a rate here: null, and the caller shows the box as typed', () => {
  assert.equal(invoicePayableFc(invoice({ value: '' })), null);
  assert.equal(invoicePayableFc(invoice({ otherAmount: '50', otherCurr: 'USD' })), null);
  assert.equal(
    invoicePayableFc(invoice({ otherAmount: '50', otherCurr: 'USD' }), [{ currencyCode: 'USD', exportRate: 84.75 }]),
    930.77,
  );
});
