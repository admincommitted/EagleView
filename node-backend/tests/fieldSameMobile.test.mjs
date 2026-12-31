// One mobile number, one agent, however the number is typed.
// Run: node --test tests/fieldSameMobile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FieldAgent } from '../src/models/index.js';
import { addAgent } from '../src/modules/field-tracking/fieldTracking.service.js';

const saved = FieldAgent.build({ id: 'FB-05', name: 'Ravi', phone: '+91 98765 43210' });

/** Adds an agent from the office without a database; answers what was given back and what was created. */
async function addFromOffice(phone) {
  const created = [];
  const { findAll, create } = FieldAgent;
  FieldAgent.findAll = async () => [saved];
  FieldAgent.create = async (values) => {
    created.push(values);
    return FieldAgent.build(values);
  };
  try {
    return { ...(await addAgent({ staff: true }, { name: 'Someone', phone }, null)), created };
  } finally {
    Object.assign(FieldAgent, { findAll, create });
  }
}

test('a mobile number in use adds nobody and answers its agent', async () => {
  for (const phone of ['9876543210', '09876543210', '+91-98765-43210']) {
    const { isNew, answer, created } = await addFromOffice(phone);
    assert.equal(isNew, false);
    assert.equal(answer.existing, true);
    assert.equal(answer.data.id, 'FB-05');
    assert.equal(created.length, 0);
  }
});

test('a new mobile number is added', async () => {
  const { isNew, created } = await addFromOffice('9876543211');
  assert.equal(isNew, true);
  assert.equal(created[0].id, 'FB-06');
});
