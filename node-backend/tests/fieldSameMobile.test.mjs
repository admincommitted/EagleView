// One mobile number, one agent, however the number is typed.
// Run: node --test tests/fieldSameMobile.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FieldAgent } from '../src/models/index.js';
import { addAgent, updateAgent } from '../src/modules/field-tracking/fieldTracking.service.js';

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

/** Edits FB-05 without a database, with FB-06 next to him; answers the agent after the edit. */
async function edited(changes) {
  const agent = FieldAgent.build({ id: 'FB-05', name: 'Ravi', phone: '9876543210', role: 'Airport Runner' });
  const other = FieldAgent.build({ id: 'FB-06', name: 'Amit', phone: '+91 98765 43211' });
  agent.update = async (values) => agent.set(values);
  const { findAll, findOne } = FieldAgent;
  FieldAgent.findAll = async () => [agent, other];
  FieldAgent.findOne = async ({ where }) => (where.id === 'FB-05' && where.isActive ? agent : null);
  try {
    const { id = 'FB-05', ...body } = changes;
    return (await updateAgent(id, body, null)).data;
  } finally {
    Object.assign(FieldAgent, { findAll, findOne });
  }
}

test('an edit keeps the own mobile number and saves the rest', async () => {
  assert.deepEqual(
    await edited({ name: ' Ravi  Kumar ', phone: '9876543210', role: '', vehicleNumber: 'DL 1C 1234' }),
    {
      id: 'FB-05',
      name: 'Ravi Kumar',
      phone: '9876543210',
      role: 'Airport Runner',
      vehicleNumber: 'DL 1C 1234',
    },
  );
});

test('an edit is refused: number of another agent, wrong number, no name, unknown agent', async () => {
  await assert.rejects(edited({ name: 'Ravi', phone: '9876543211' }), /already used by Amit \(FB-06\)/);
  await assert.rejects(edited({ name: 'Ravi', phone: '98765' }), /10-digit/);
  await assert.rejects(edited({ name: ' ', phone: '9876543210' }), /Name is required/);
  await assert.rejects(edited({ id: 'FB-99', name: 'Ravi', phone: '9876543210' }), /not found/);
});
