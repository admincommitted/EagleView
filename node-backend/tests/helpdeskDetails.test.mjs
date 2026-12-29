// What the Help Desk shows about the person who raised a ticket and about the machine it is for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { detailsOf, machineCard, machineLines, personCard } from '../src/modules/purchase/helpdesk/helpdeskDetails.js';
import { seesContact, whoIs } from '../src/modules/purchase/helpdesk/helpdeskRules.js';

test('the contact card of a user carries his seat, mobile and mail', () => {
  const card = personCard({
    id: 7,
    username: 'RAVI',
    fullName: ' Ravi Kumar ',
    designation: 'Executive',
    department: 'Export',
    branch: 'DEL',
    seatNo: ' 2f-14 ',
    contactNumber: '9800000000',
    email: 'ravi@example.com',
  });
  assert.deepEqual(card, {
    id: 7,
    name: 'Ravi Kumar',
    designation: 'Executive',
    department: 'Export',
    branch: 'DEL',
    seatNo: '2F-14',
    mobile: '9800000000',
    email: 'ravi@example.com',
  });
});

test('a user with nothing filled gives empty boxes, and no user gives no card', () => {
  const card = personCard({ id: 3, username: 'GUARD1' });
  assert.equal(card.name, 'GUARD1');
  assert.equal(card.seatNo, '');
  assert.equal(card.mobile, '');
  assert.equal(personCard(null), null);
});

test('the category boxes are read from JSON text, an object, or nothing', () => {
  assert.deepEqual(detailsOf({ details: '{"ipAddress":"192.168.1.20"}' }), { ipAddress: '192.168.1.20' });
  assert.deepEqual(detailsOf({ details: { ram: '16 GB' } }), { ram: '16 GB' });
  assert.deepEqual(detailsOf({ details: 'not json' }), {});
  assert.deepEqual(detailsOf({ details: '"a text"' }), {});
  assert.deepEqual(detailsOf({}), {});
});

test('only the filled network boxes of a machine are listed, IP first', () => {
  const laptop = {
    details: JSON.stringify({ ram: '16 GB', computerName: 'CCC-RAVI', ipAddress: ' 192.168.1.20 ', macAddress: '' }),
  };
  assert.deepEqual(machineLines(laptop), [
    { key: 'ipAddress', label: 'IP Address', value: '192.168.1.20' },
    { key: 'computerName', label: 'Computer Name', value: 'CCC-RAVI' },
  ]);
  assert.deepEqual(machineLines({ details: '{"tonnage":1.5}' }), []);
});

test('the machine card says what it is and where it stands', () => {
  const card = machineCard({
    assetName: 'DELL LATITUDE 5420',
    brand: 'DELL',
    model: 'LATITUDE 5420',
    serialNo: 'SN1',
    location: '2ND FLOOR',
    details: '{"ipAddress":"192.168.1.20"}',
  });
  assert.equal(card.brand, 'DELL LATITUDE 5420');
  assert.equal(card.location, '2ND FLOOR');
  assert.equal(card.lines.length, 1);
  assert.equal(machineCard(null), null);
});

test('the contact card is for those who work on the ticket, not for the user who raised it', () => {
  const categories = [{ id: 1, resolverIds: '[3]' }];
  const ticket = { createdById: 2, categoryId: 1, assignedToId: 4 };
  const owner = whoIs({ id: 2, role: 'user' }, null, categories);
  const resolver = whoIs({ id: 3, role: 'user' }, null, categories);
  const holder = whoIs({ id: 4, role: 'user' }, null, categories);
  const reader = whoIs({ id: 5, role: 'user' }, { canView: true }, categories);
  const stranger = whoIs({ id: 6, role: 'user' }, null, categories);
  const admin = whoIs({ id: 1, role: 'admin' }, null, categories);
  assert.equal(seesContact(ticket, owner), false);
  assert.equal(seesContact(ticket, stranger), false);
  assert.equal(seesContact(ticket, resolver), true);
  assert.equal(seesContact(ticket, holder), true);
  assert.equal(seesContact(ticket, reader), true);
  assert.equal(seesContact(ticket, admin), true);
});
