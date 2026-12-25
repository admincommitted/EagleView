// Invoice tab rules taken from iCAFFE's invoice form (frontend/src/utils/invoiceChargeRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isChargeUsed,
  paymentNatureProblem,
  withChargeCurrencies,
} from '../../frontend/src/utils/invoiceChargeRules.js';

test('a used charge with an empty currency box gets the invoice currency', () => {
  const form = {
    currency: 'usd',
    freightAmount: '120',
    freightCurr: '',
    commissionRate: '2.5',
    commissionCurr: '',
    discountAmount: '0',
    discountCurr: '',
  };
  const filled = withChargeCurrencies(form);
  assert.equal(filled.freightCurr, 'USD');
  assert.equal(filled.commissionCurr, 'USD');
  assert.equal(filled.discountCurr, ''); // not used: left empty
});

test('a currency the operator chose is left as it is', () => {
  const form = { currency: 'USD', freightAmount: '9000', freightCurr: 'INR' };
  assert.equal(withChargeCurrencies(form), form);
});

test('nothing is filled without an invoice currency or a used charge', () => {
  const noCurrency = { currency: '', freightAmount: '10' };
  assert.equal(withChargeCurrencies(noCurrency), noCurrency);
  const noCharge = { currency: 'USD' };
  assert.equal(withChargeCurrencies(noCharge), noCharge);
  assert.equal(isChargeUsed({ otherRate: '0', otherAmount: '0.00' }, 'other'), false);
  assert.equal(isChargeUsed({ otherAmount: '1,250.50' }, 'other'), true);
});

test('the nature of payment is chosen, not guessed', () => {
  assert.match(paymentNatureProblem(''), /mandatory/);
  assert.match(paymentNatureProblem(undefined), /mandatory/);
  assert.equal(paymentNatureProblem('AP'), '');
  assert.equal(paymentNatureProblem('da - Delivery against Acceptance'), '');
  assert.match(paymentNatureProblem('XX'), /must be DP, AP, LC, DA or NA/);
});
