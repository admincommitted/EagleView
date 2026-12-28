// What the Tariff master fills into an import item: IGST serial, health cess, SWS exemption.
// Run: node tests/tariffRates.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  healthCessFromTariff,
  igstFromTariff,
  specificBcdFromTariff,
  swsExemptionFromTariff,
} from '../../frontend/src/components/JobEntry/Tabs/tariffRates.js';

const plastics = {
  igstRate: 18,
  igstNotnNo: '009/2025',
  igstSrNo: 'II127',
  igstRateVaries: true,
  igstOptions: [
    { notnNo: '009/2025', srNo: 'I265', rate: 5 },
    { notnNo: '009/2025', srNo: 'II127', rate: 18 },
  ],
};
const dental = { healthCess: { rate: 5 }, swsExemption: { notnNo: '011/2018', srNo: '56C' } };
const furniture = { swsExemption: { notnNo: '011/2018', srNo: '1' } };

test('IGST: the usual serial, or the one already on the item with its own rate', () => {
  assert.deepEqual(igstFromTariff(plastics, null), { notnNo: '009/2025', srNo: 'II127', rate: '18' });
  assert.deepEqual(igstFromTariff(plastics, { notnNo: '9/2025', srNo: 'i265' }), {
    notnNo: '9/2025',
    srNo: 'i265',
    rate: '5',
  });
  assert.deepEqual(igstFromTariff(plastics, { notnNo: '009/2025' }), {
    notnNo: '009/2025',
    srNo: 'II127',
    rate: '18',
  });
});

test('IGST: a serial the list does not have gets no rate unless every serial has the same one', () => {
  assert.equal(igstFromTariff(plastics, { notnNo: '009/2025', srNo: 'I999' }), null);
  assert.equal(
    igstFromTariff({ ...plastics, igstRateVaries: false }, { notnNo: '009/2025', srNo: 'II999' }).rate,
    '18',
  );
  assert.equal(igstFromTariff({ igstRate: null }, null), null);
  assert.equal(igstFromTariff(null, null), null);
});

test('health cess is filled only where nothing was typed', () => {
  assert.equal(healthCessFromTariff(dental, {}), '5');
  assert.equal(healthCessFromTariff(dental, { healthCessRate: '0' }), '');
  assert.equal(healthCessFromTariff(dental, { healthCessNotificationNo: '008/2020' }), '');
  assert.equal(healthCessFromTariff(furniture, {}), '');
});

test('SWS exemption: not over a typed rate or notification, 56C not with a health cess exemption', () => {
  const form = { usualRateIsBlank: true };
  assert.equal(swsExemptionFromTariff(furniture, { swsRate: '10' }, form).srNo, '1');
  assert.equal(swsExemptionFromTariff(furniture, { swsRate: '10' }), null);
  assert.equal(swsExemptionFromTariff(furniture, { swsRate: '5' }, form), null);
  assert.equal(swsExemptionFromTariff(furniture, { swsNotificationNo: '011/2018' }, form), null);
  assert.equal(swsExemptionFromTariff(dental, {}, form).srNo, '56C');
  assert.equal(swsExemptionFromTariff(dental, { healthCessNotificationNo: '008/2020' }, form), null);
  assert.equal(swsExemptionFromTariff({}, {}, form), null);
});

test('BCD: the amount per unit of the tariff line comes with its unit and basis, once', () => {
  const knitted = { exact: true, bcdRate: 20, bcd: { rate: 20, amount: 115, uqc: 'kgs', basis: 'H' } };
  assert.deepEqual(specificBcdFromTariff(knitted, { bcdSpecAmount: '' }), { amount: '115', unit: 'KGS', basis: 'H' });
  // typed already, a line with Rs 0, a rate-only line, and the nearest line of a heading: nothing is filled
  assert.equal(specificBcdFromTariff(knitted, { bcdSpecAmount: '120' }), null);
  assert.equal(specificBcdFromTariff({ exact: true, bcd: { rate: 10, amount: 0, basis: 'A' } }, {}), null);
  assert.equal(specificBcdFromTariff({ exact: true, bcdRate: 10 }, {}), null);
  assert.equal(specificBcdFromTariff({ ...knitted, exact: false }, {}), null);
});
