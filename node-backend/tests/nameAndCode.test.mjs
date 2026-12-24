import test from 'node:test';
import assert from 'node:assert/strict';
import { countryByCode, countryByName, currencyByCode } from '../../frontend/src/utils/nameAndCode.js';

const countries = [
  { code: 'DE', name: 'GERMANY' },
  { code: 'SE', name: 'SWEDEN' },
  { code: 'US', name: 'UNITED STATES' },
  { code: 'AE', name: 'UNITED ARAB EMIRATES' },
];

test('while a country is typed only its full name gives a code', () => {
  assert.equal(countryByName(countries, 'sweden').code, 'SE');
  assert.equal(countryByName(countries, 'SWED'), null);
  assert.equal(countryByName(countries, 'DE'), null);
  assert.equal(countryByName(countries, ''), null);
});

test('leaving the box: the code, or a start that only one country has, is enough', () => {
  assert.equal(countryByName(countries, 'de', true).name, 'GERMANY');
  assert.equal(countryByName(countries, 'SWE', true).code, 'SE');
  assert.equal(countryByName(countries, 'UNITED', true), null);
  assert.equal(countryByName(countries, 'ZZZ', true), null);
});

test('a country and a currency are found by their code', () => {
  assert.equal(countryByCode(countries, 'us').name, 'UNITED STATES');
  assert.equal(countryByCode(countries, ''), null);
  const currencies = [
    { currencyCode: 'USD', exportRate: 91.5 },
    { currencyCode: 'EUR', exportRate: 96.85 },
  ];
  assert.equal(currencyByCode(currencies, 'eur').exportRate, 96.85);
  assert.equal(currencyByCode(currencies, 'EU'), null);
  assert.equal(currencyByCode(undefined, 'USD'), null);
});
