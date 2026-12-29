// Move to Consumables, the whole save (consumables.service.js: moveAssetsToStock) with the tables kept here in memory:
// the stock entries made, the asset records removed, the PO line marked as stock - and nothing touched on a refusal.
//   node --test tests/moveAssetsToStock.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { sequelize } from '../src/config/database.js';
import {
  Asset,
  AssetAssignment,
  AssetContractLink,
  AssetRepair,
  AssetServiceLog,
  ConsumableEntry,
  ConsumableItem,
  POItem,
  PurchaseOrder,
  Vendor,
} from '../src/models/index.js';
import { moveAssetsToStock } from '../src/modules/purchase/consumables/consumables.service.js';

let db;
const fresh = () => {
  const asset = (id, more = {}) => ({
    id,
    assetTag: `AST-0090${id}`,
    assetName: 'Barcode Label',
    status: 'IN_STOCK',
    assignedTo: null,
    branch: 'DELHI',
    category: 'Stationery',
    purchaseValue: '275.00',
    poItemId: 40,
    quantity: 1,
    billNo: null,
    ...more,
  });
  db = {
    assets: [asset(6), asset(7), asset(8), asset(9, { assetName: 'LAPTOP', poItemId: 41, purchaseValue: '50000' })],
    history: [6, 7, 8, 9].map((assetId) => ({ assetId, action: 'INWARD' })),
    repairs: [],
    contracts: [],
    services: [],
    lines: [
      { id: 40, PO_ID: 4, itemName: 'BARCODE LABEL', isReceived: true, receivedAs: 'ASSETS' },
      { id: 41, PO_ID: 4, itemName: 'LAPTOP', isReceived: true, receivedAs: 'ASSETS' },
    ],
    orders: [{ id: 4, poNumber: 'PO-2026-0004', VendorID: 2 }],
    items: [],
    entries: [],
  };
  for (const line of db.lines) line.update = async (changes) => Object.assign(line, changes);
};
const idsIn = (where, key = 'id') => [].concat(where[key]);
const notInward = (where) => where.action && Object.getOwnPropertySymbols(where.action).length > 0;

sequelize.transaction = async (work) => work({});
Asset.findAll = async ({ where }) => db.assets.filter((row) => idsIn(where).includes(row.id));
Asset.count = async ({ where }) => db.assets.filter((row) => row.poItemId === where.poItemId).length;
Asset.destroy = async ({ where }) => {
  db.assets = db.assets.filter((row) => !idsIn(where).includes(row.id));
};
AssetAssignment.findAll = async ({ where }) =>
  db.history.filter(
    (row) => idsIn(where, 'assetId').includes(row.assetId) && (!notInward(where) || row.action !== 'INWARD'),
  );
AssetAssignment.destroy = async ({ where }) => {
  db.history = db.history.filter((row) => !idsIn(where, 'assetId').includes(row.assetId));
};
AssetRepair.findAll = async ({ where }) => db.repairs.filter((row) => idsIn(where, 'assetId').includes(row.assetId));
AssetContractLink.findAll = async ({ where }) =>
  db.contracts.filter((row) => idsIn(where, 'assetId').includes(row.assetId));
AssetServiceLog.findAll = async ({ where }) =>
  db.services.filter((row) => idsIn(where, 'assetId').includes(row.assetId));
POItem.findAll = async ({ where }) => db.lines.filter((row) => idsIn(where).includes(row.id));
PurchaseOrder.findAll = async ({ where }) => db.orders.filter((row) => idsIn(where).includes(row.id));
Vendor.findByPk = async (id) => (id === 2 ? { vendorName: 'LABEL HOUSE' } : null);
ConsumableItem.findByPk = async (id) => db.items.find((row) => row.id === id) || null;
ConsumableItem.findOne = async ({ where }) => db.items.find((row) => row.name === where.name) || null;
ConsumableItem.create = async (values) => {
  const row = { id: db.items.length + 1, ...values };
  db.items.push(row);
  return row;
};
ConsumableEntry.create = async (values) => {
  const row = { id: 500 + db.entries.length, ...values };
  db.entries.push(row);
  return row;
};
ConsumableEntry.update = async (changes, { where }) => {
  for (const row of db.entries) if (idsIn(where).includes(row.id)) Object.assign(row, changes);
};

const snapshot = () =>
  JSON.stringify([
    db.assets.map((row) => row.id),
    db.history.length,
    db.entries.length,
    db.items.length,
    db.lines.map((line) => line.receivedAs),
  ]);
const refused = async (body, words) => {
  const before = snapshot();
  await assert.rejects(moveAssetsToStock(body, 'ADMIN'), (error) => words.test(error.message));
  assert.equal(snapshot(), before, 'a refusal changes nothing');
};

test('a whole PO line of labels becomes one stock entry and its asset records are removed', async () => {
  fresh();
  const reply = await moveAssetsToStock({ ids: [6, 7, '8'], unit: 'roll' }, 'ADMIN');
  assert.deepEqual(reply, { refNo: 'CIN-000500', item: 'BARCODE LABEL', unit: 'ROLL', qty: 3, removed: 3 });
  assert.deepEqual(
    db.assets.map((row) => row.id),
    [9],
    'the laptop stays an asset',
  );
  assert.deepEqual(
    db.history.map((row) => row.assetId),
    [9],
  );
  const [entry] = db.entries;
  assert.equal(db.entries.length, 1);
  assert.deepEqual(
    [
      entry.itemId,
      entry.branch,
      entry.type,
      entry.qty,
      entry.rate,
      entry.amount,
      entry.vendorName,
      entry.poItemId,
      entry.poNumber,
      entry.refNo,
      entry.doneBy,
      entry.remarks,
    ],
    [
      1,
      'DELHI',
      'IN',
      3,
      275,
      825,
      'LABEL HOUSE',
      40,
      'PO-2026-0004',
      'CIN-000500',
      'ADMIN',
      'Moved from assets: AST-00906 to AST-00908 (3 units) (PO-2026-0004)',
    ],
  );
  assert.deepEqual(
    db.lines.map((line) => line.receivedAs),
    ['STOCK', 'ASSETS'],
    'only the moved line is stock now',
  );
  assert.deepEqual(db.items, [{ id: 1, name: 'BARCODE LABEL', unit: 'ROLL', category: 'Stationery', minLevel: 0 }]);
});

test('an item of the consumable list is used when it is picked', async () => {
  fresh();
  db.items.push({ id: 1, name: 'THERMAL LABEL ROLL', unit: 'ROLL' });
  const reply = await moveAssetsToStock({ ids: [6, 7, 8], itemId: '1' }, 'ADMIN');
  assert.equal(reply.item, 'THERMAL LABEL ROLL');
  assert.equal(db.items.length, 1);
});

test('refused, with nothing changed', async () => {
  fresh();
  await refused({ ids: [] }, /Tick the assets to move/);
  await refused({ ids: [6, 7] }, /tick all 3 units of the line \(2 ticked\)/);
  await refused({ ids: [6, 7, 8, 99] }, /no longer there/);
  db.assets[1].status = 'ASSIGNED';
  db.assets[1].assignedTo = 'RAVI';
  await refused({ ids: [6, 7, 8] }, /Only assets In Stock can be moved - not AST-00907/);
  fresh();
  db.history.push({ assetId: 8, action: 'RETURN' });
  await refused({ ids: [6, 7, 8] }, /have been used as assets.*AST-00908/);
  fresh();
  db.repairs.push({ assetId: 6 });
  await refused({ ids: [6, 7, 8] }, /have been used as assets.*AST-00906/);
});
