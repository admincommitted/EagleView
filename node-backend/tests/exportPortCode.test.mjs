// The port code of a foreign port: three letters on an air job, as the office's files carry it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  airPortCode,
  airportAsPort,
  filedPortCode,
  foreignPortList,
  isAirJob,
} from '../../frontend/src/utils/exportPortCode.js';
import { filedPortCode as filedInTheSb } from '../src/utils/customs/sbPortCode.js';
import { commissionBasisFor } from '../../frontend/src/utils/exportFob.js';
import { eouFlag } from '../src/utils/customs/sbEouFlags.js';

test('the Y / N boxes of an EOU row go as chosen, and as a dot when nobody filled them', () => {
  assert.equal(eouFlag('Y'), 'Y');
  assert.equal(eouFlag('yes'), 'Y');
  assert.equal(eouFlag('N'), 'N');
  assert.equal(eouFlag(' n '), 'N');
  assert.equal(eouFlag('.'), '.');
  assert.equal(eouFlag(''), '.');
  assert.equal(eouFlag(undefined), '.');
});

test('an air job files the 3-letter airport code, a sea job the code it holds', () => {
  // iCAFFE job 33401: Indianapolis is IND in the flat file and in the JSON
  for (const filed of [filedPortCode, filedInTheSb]) {
    assert.equal(filed('USIND', 'US', 'AIR'), 'IND');
    assert.equal(filed('usind', 'us', 'Air'), 'IND');
    assert.equal(filed('IND', 'US', 'AIR'), 'IND');
    assert.equal(filed('FRPAR', 'FR', 'AIR'), 'PAR');
    assert.equal(filed('USIND', 'US', 'SEA'), 'USIND');
    assert.equal(filed('AEJEA', 'AE', 'SEA'), 'AEJEA');
    assert.equal(filed('USIND', 'US', ''), 'USIND');
    // not a code of that country, an Indian port, a name in the box, no country: left alone
    assert.equal(filed('USIND', 'DE', 'AIR'), 'USIND');
    assert.equal(filed('INDEL4', 'IN', 'AIR'), 'INDEL4');
    assert.equal(filed('INBOM', 'IN', 'AIR'), 'INBOM');
    assert.equal(filed('PARIS', 'FR', 'AIR'), 'PARIS');
    assert.equal(filed('USIND', '', 'AIR'), 'USIND');
    assert.equal(filed('', 'US', 'AIR'), '');
    assert.equal(filed(undefined, 'US', 'AIR'), '');
  }
  assert.equal(airPortCode('DEFRA', 'DE'), 'FRA');
  assert.equal(isAirJob('AIR'), true);
  assert.equal(isAirJob('SEA'), false);
  assert.equal(isAirJob(undefined), false);
});

test('the port list of an air job offers every foreign port once, under three letters', () => {
  const airports = [
    { iataCode: 'ind', countryCode: 'us', cityName: 'INDIANAPOLIS', airportName: 'INDIANAPOLIS INTERNATIONAL AIRPORT' },
    { iataCode: 'FRA', countryCode: 'DE', cityName: 'FRANKFURT', airportName: '' },
  ].map(airportAsPort);
  assert.deepEqual(airports[0], {
    portCode: 'IND',
    iataCode: 'ind',
    countryCode: 'US',
    portName: 'INDIANAPOLIS - INDIANAPOLIS INTERNATIONAL AIRPORT',
    category: 'AIR',
  });
  const ports = [
    { portCode: 'USIND', portName: 'INDIANAPOLIS' },
    { portCode: 'USNYC', portName: 'NEW YORK' },
    { portCode: 'FRPAR', portName: 'PARIS', countryCode: 'FR' },
    { portCode: 'USPAR', portName: 'PARIS, TEXAS' },
    { portCode: 'USNYC', portName: 'NEW YORK (AGAIN)' },
  ];
  const byAir = foreignPortList(ports, airports, 'AIR');
  assert.deepEqual(
    byAir.map((port) => `${port.portCode} ${port.countryCode} ${port.portName}`),
    [
      'IND US INDIANAPOLIS - INDIANAPOLIS INTERNATIONAL AIRPORT',
      'FRA DE FRANKFURT',
      'NYC US NEW YORK',
      'PAR FR PARIS',
      'PAR US PARIS, TEXAS',
    ],
  );
  // by sea the ports stay as they are, each code once, and no airport is offered
  const bySea = foreignPortList(ports, airports, 'SEA');
  assert.deepEqual(
    bySea.map((port) => port.portCode),
    ['USIND', 'USNYC', 'FRPAR', 'USPAR'],
  );
  assert.deepEqual(foreignPortList(undefined, undefined, 'AIR'), []);
});

test('a commission is of the invoice value when the invoice carries freight, else of the FOB', () => {
  assert.equal(commissionBasisFor('CIF'), 'CIF');
  assert.equal(commissionBasisFor('CF'), 'CIF');
  assert.equal(commissionBasisFor('ci'), 'CIF');
  assert.equal(commissionBasisFor('FOB'), 'FOB');
  assert.equal(commissionBasisFor(''), 'FOB');
  assert.equal(commissionBasisFor(undefined), 'FOB');
});
