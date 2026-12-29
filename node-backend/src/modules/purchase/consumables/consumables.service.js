// Consumable stock: the item list, and stock coming in (bill or PO), going out (issue), moving between branches and
// counted (adjustment). Every save checks that no branch goes below zero.
import { NotFoundError } from '../../../core/http/index.js';
import { Op } from 'sequelize';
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
  sequelize,
} from '../../../models/index.js';
import { moveProblems, stockGroups, tagsNote } from '../assets/assetToStock.js';
import { badRequest, dayOr, errorBody, text, todayIst } from '../assets/assetCommon.js';
import { averageRates, balances, keyOf, money, qtyOf, signOf } from './consumableCommon.js';

const MAX_LINES = 100;
const MAX_ASSETS_MOVED = 2000;
const REF_PREFIX = { IN: 'CIN', ISSUE: 'ISS', TRANSFER: 'TRF', ADJUST: 'ADJ' };
const show = (qty) => String(Math.round(qty * 1000) / 1000);

// ---- items -------------------------------------------------------------------------------------------------------

export const listItems = () => ConsumableItem.findAll({ order: [['name', 'ASC']] });

/** A new item (id empty) or a change to one: name and unit in capitals, minimum level 0 or more. */
export async function saveItem(id, body = {}) {
  const name = text(body.name).toUpperCase();
  if (!name) throw badRequest('Enter the item name');
  const minLevel = qtyOf(body.minLevel === '' || body.minLevel == null ? 0 : body.minLevel);
  if (!(minLevel >= 0)) throw badRequest('Minimum level must be 0 or more');
  const values = {
    name,
    unit: text(body.unit).toUpperCase() || 'PCS',
    category: text(body.category) || null,
    minLevel,
    isActive: body.isActive === undefined ? true : body.isActive === true || String(body.isActive) === 'true',
  };
  const same = await ConsumableItem.findOne({ where: { name } });
  if (same && String(same.id) !== String(id || '')) throw badRequest(`${name} is already in the list`);
  if (!id) return ConsumableItem.create(values);
  const item = await ConsumableItem.findByPk(id);
  if (!item) throw new NotFoundError('Item not found', errorBody('Item not found'));
  return item.update(values);
}

/** An item never used can go; one with stock entries can only be set not active. */
export async function deleteItem(id) {
  const item = await ConsumableItem.findByPk(id);
  if (!item) throw new NotFoundError('Item not found', errorBody('Item not found'));
  if (await ConsumableEntry.count({ where: { itemId: item.id } }))
    throw badRequest(`${item.name} has stock entries: untick Active instead of deleting it`);
  await item.destroy();
  return { deleted: true };
}

// ---- entries -----------------------------------------------------------------------------------------------------

/** The lines of a slip: each with a known, active item and a quantity above 0 (rate where it is a purchase). */
async function linesOf(body, withRate) {
  const lines = (Array.isArray(body.lines) ? body.lines : []).filter((line) => line && (line.itemId || text(line.qty)));
  if (!lines.length) throw badRequest('Add at least one item');
  if (lines.length > MAX_LINES) throw badRequest(`At most ${MAX_LINES} items on one slip`);
  const items = await ConsumableItem.findAll({
    where: { id: [...new Set(lines.map((line) => parseInt(line.itemId, 10)).filter((id) => id > 0))] },
  });
  const byId = new Map(items.map((item) => [item.id, item]));
  return lines.map((line, index) => {
    const item = byId.get(parseInt(line.itemId, 10));
    if (!item) throw badRequest(`Line ${index + 1}: pick the item`);
    if (!item.isActive) throw badRequest(`Line ${index + 1}: ${item.name} is not active`);
    const qty = qtyOf(line.qty);
    if (!(qty > 0)) throw badRequest(`Line ${index + 1}: quantity of ${item.name} must be above 0`);
    const rate = withRate ? money(line.rate) : null;
    if (withRate && !(rate >= 0)) throw badRequest(`Line ${index + 1}: rate of ${item.name} must be a number`);
    return { item, qty, rate };
  });
}

/** Refuses when taking these quantities would leave an item below zero at the branch. */
function checkEnough(stock, branch, taken) {
  const short = [];
  const totals = new Map();
  taken.forEach(({ item, qty }) => totals.set(item.id, { item, qty: (totals.get(item.id)?.qty || 0) + qty }));
  totals.forEach(({ item, qty }) => {
    const have = stock.get(keyOf(item.id, branch)) || 0;
    if (qty > have + 1e-9) short.push(`${item.name}: ${show(have)} ${item.unit} in stock, ${show(qty)} asked`);
  });
  if (short.length) throw badRequest(`Not enough stock at ${branch} - ${short.join('; ')}`);
}

// the lines of one slip share a reference made from the first line's id, e.g. ISS-000123
async function stampRef(prefix, entries, transaction) {
  const refNo = `${prefix}-${String(entries[0].id).padStart(6, '0')}`;
  await ConsumableEntry.update({ refNo }, { where: { id: entries.map((entry) => entry.id) }, transaction });
  return refNo;
}

const branchOf = (value, label = 'branch') => {
  const branch = text(value);
  if (!branch) throw badRequest(`Pick the ${label}`);
  return branch;
};

/** Stock coming in on a bill (or the opening stock): branch, date, vendor, bill no., and the items with rate. */
export async function stockIn(body = {}, doneBy) {
  const branch = branchOf(body.branch);
  const day = dayOr(body.date, todayIst());
  const lines = await linesOf(body, true);
  const common = {
    branch,
    type: 'IN',
    entryDate: day,
    vendorName: text(body.vendorName) || null,
    billNo: text(body.billNo) || null,
    remarks: text(body.remarks) || null,
    doneBy,
  };
  return sequelize.transaction(async (transaction) => {
    const saved = [];
    for (const { item, qty, rate } of lines) {
      saved.push(
        await ConsumableEntry.create(
          { ...common, itemId: item.id, qty, rate, amount: money(qty * rate) },
          { transaction },
        ),
      );
    }
    return { refNo: await stampRef(REF_PREFIX.IN, saved, transaction), lines: saved.length };
  });
}

/** Items given out at a branch to an employee / department, valued at the average buying rate. */
export async function issueStock(body = {}, doneBy) {
  const branch = branchOf(body.branch);
  const issuedTo = text(body.issuedTo).toUpperCase() || null;
  const department = text(body.department) || null;
  if (!issuedTo && !department) throw badRequest('Enter the employee name or the department');
  const day = dayOr(body.date, todayIst());
  const lines = await linesOf(body, false);
  return sequelize.transaction(async (transaction) => {
    checkEnough(
      await balances(
        transaction,
        lines.map((line) => line.item.id),
      ),
      branch,
      lines,
    );
    const rates = await averageRates(transaction);
    const saved = [];
    for (const { item, qty } of lines) {
      const rate = rates.get(item.id) || 0;
      saved.push(
        await ConsumableEntry.create(
          {
            itemId: item.id,
            branch,
            type: 'ISSUE',
            qty,
            rate,
            amount: money(qty * rate),
            entryDate: day,
            issuedTo,
            department,
            purpose: text(body.purpose) || null,
            remarks: text(body.remarks) || null,
            doneBy,
          },
          { transaction },
        ),
      );
    }
    return { refNo: await stampRef(REF_PREFIX.ISSUE, saved, transaction), lines: saved.length };
  });
}

/** Stock sent from one branch to another: out at one, in at the other, under one reference. */
export async function transferStock(body = {}, doneBy) {
  const fromBranch = branchOf(body.fromBranch, 'from branch');
  const toBranch = branchOf(body.toBranch, 'to branch');
  if (fromBranch.toUpperCase() === toBranch.toUpperCase()) throw badRequest('From and To branch are the same');
  const day = dayOr(body.date, todayIst());
  const lines = await linesOf(body, false);
  const remarks = text(body.remarks) || null;
  return sequelize.transaction(async (transaction) => {
    checkEnough(
      await balances(
        transaction,
        lines.map((line) => line.item.id),
      ),
      fromBranch,
      lines,
    );
    const rates = await averageRates(transaction);
    const saved = [];
    for (const { item, qty } of lines) {
      const rate = rates.get(item.id) || 0;
      const common = { itemId: item.id, qty, rate, amount: money(qty * rate), entryDate: day, doneBy };
      saved.push(
        await ConsumableEntry.create(
          {
            ...common,
            branch: fromBranch,
            type: 'TRANSFER_OUT',
            remarks: [`to ${toBranch}`, remarks].filter(Boolean).join(' - '),
          },
          { transaction },
        ),
      );
      saved.push(
        await ConsumableEntry.create(
          {
            ...common,
            branch: toBranch,
            type: 'TRANSFER_IN',
            remarks: [`from ${fromBranch}`, remarks].filter(Boolean).join(' - '),
          },
          { transaction },
        ),
      );
    }
    return { refNo: await stampRef(REF_PREFIX.TRANSFER, saved, transaction), lines: lines.length };
  });
}

/** Physical count: each line gives what was counted; the difference from the books is booked, with the reason. */
export async function adjustStock(body = {}, doneBy) {
  const branch = branchOf(body.branch);
  const reason = text(body.reason);
  if (!reason) throw badRequest('Enter the reason (counted, damaged, lost ...)');
  const day = dayOr(body.date, todayIst());
  const raw = (Array.isArray(body.lines) ? body.lines : []).filter((line) => line && line.itemId);
  if (!raw.length) throw badRequest('Add at least one item');
  const items = await ConsumableItem.findAll({ where: { id: raw.map((line) => parseInt(line.itemId, 10)) } });
  const byId = new Map(items.map((item) => [item.id, item]));
  return sequelize.transaction(async (transaction) => {
    const stock = await balances(
      transaction,
      items.map((item) => item.id),
    );
    const rates = await averageRates(transaction);
    const saved = [];
    for (const [index, line] of raw.entries()) {
      const item = byId.get(parseInt(line.itemId, 10));
      if (!item) throw badRequest(`Line ${index + 1}: pick the item`);
      const counted = qtyOf(line.countedQty);
      if (!(counted >= 0)) throw badRequest(`Line ${index + 1}: counted quantity of ${item.name} must be 0 or more`);
      const difference = Math.round((counted - (stock.get(keyOf(item.id, branch)) || 0)) * 1000) / 1000;
      if (!difference) continue;
      const qty = Math.abs(difference);
      const rate = rates.get(item.id) || 0;
      saved.push(
        await ConsumableEntry.create(
          {
            itemId: item.id,
            branch,
            type: difference > 0 ? 'ADJUST_PLUS' : 'ADJUST_MINUS',
            qty,
            rate,
            amount: money(qty * rate),
            entryDate: day,
            remarks: `${reason} (counted ${show(counted)})`,
            doneBy,
          },
          { transaction },
        ),
      );
    }
    if (!saved.length) return { refNo: null, lines: 0 };
    return { refNo: await stampRef(REF_PREFIX.ADJUST, saved, transaction), lines: saved.length };
  });
}

/** Deletes a whole slip by its reference, unless that would leave some branch below zero. */
export async function deleteSlip(refNo) {
  const ref = text(refNo);
  return sequelize.transaction(async (transaction) => {
    const entries = await ConsumableEntry.findAll({ where: { refNo: ref }, transaction });
    if (!entries.length) throw new NotFoundError('Slip not found', errorBody('Slip not found'));
    if (entries.some((entry) => entry.poItemId))
      throw badRequest('This stock came from a PO: it can not be deleted here');
    const stock = await balances(transaction, [...new Set(entries.map((entry) => entry.itemId))]);
    entries.forEach((entry) => {
      const key = keyOf(entry.itemId, entry.branch);
      stock.set(key, (stock.get(key) || 0) - signOf(entry.type) * Number(entry.qty));
    });
    const negative = entries.filter((entry) => (stock.get(keyOf(entry.itemId, entry.branch)) || 0) < -1e-9);
    if (negative.length)
      throw badRequest(`Deleting ${ref} would leave stock below zero at ${negative[0].branch}: issue entries use it`);
    await ConsumableEntry.destroy({ where: { refNo: ref }, transaction });
    return { deleted: entries.length };
  });
}

/** A PO line received to consumable stock (not as assets): its quantity and rate come in at the PO's branch. */
export async function receivePoLine(poItemId, body = {}, doneBy) {
  return sequelize.transaction(async (transaction) => {
    const line = await POItem.findByPk(poItemId, { transaction });
    if (!line) throw new NotFoundError('PO item not found', errorBody('PO item not found'));
    if (line.isReceived) throw badRequest('This PO item is already received');
    const po = await PurchaseOrder.findByPk(line.PO_ID, { transaction });
    if (!po || po.status !== 'Approved') throw badRequest('PO is not approved');
    let item = await ConsumableItem.findByPk(parseInt(body.itemId, 10) || 0, { transaction });
    if (!item) {
      const name = text(body.newItemName || line.itemName).toUpperCase();
      item =
        (await ConsumableItem.findOne({ where: { name }, transaction })) ||
        (await ConsumableItem.create(
          { name, unit: text(body.unit).toUpperCase() || 'PCS', category: po.category || null, minLevel: 0 },
          { transaction },
        ));
    }
    const qty = qtyOf(body.qty === undefined || body.qty === '' ? line.quantity : body.qty);
    if (!(qty > 0)) throw badRequest('Quantity must be above 0');
    const rate = money(line.unitPrice);
    const vendor = po.VendorID ? await Vendor.findByPk(po.VendorID, { transaction }) : null;
    const entry = await ConsumableEntry.create(
      {
        itemId: item.id,
        branch: text(body.branch) || po.branch || 'Head Office',
        type: 'IN',
        qty,
        rate,
        amount: money(qty * rate),
        entryDate: dayOr(body.date, todayIst()),
        vendorName: vendor ? vendor.vendorName : null,
        poItemId: line.id,
        poNumber: po.poNumber,
        remarks: `Received via PO: ${po.poNumber}`,
        doneBy,
      },
      { transaction },
    );
    const refNo = await stampRef(REF_PREFIX.IN, [entry], transaction);
    await line.update({ isReceived: true, receivedAt: new Date(), receivedAs: 'STOCK' }, { transaction });
    return { refNo, item: item.name, qty };
  });
}

// the assets that were used as assets: anything in their history beyond the inward, a repair, a contract or a service
async function usedAssetIds(ids, transaction) {
  const where = { assetId: ids };
  const [history, repairs, contracts, services] = await Promise.all([
    AssetAssignment.findAll({
      where: { ...where, action: { [Op.ne]: 'INWARD' } },
      attributes: ['assetId'],
      transaction,
    }),
    AssetRepair.findAll({ where, attributes: ['assetId'], transaction }),
    AssetContractLink.findAll({ where, attributes: ['assetId'], transaction }),
    AssetServiceLog.findAll({ where, attributes: ['assetId'], transaction }),
  ]);
  return new Set([...history, ...repairs, ...contracts, ...services].map((row) => row.assetId));
}

/**
 * Move to Consumables: assets that were taken in from a PO as separate units by mistake (labels, paper, toner ...)
 * become a count in consumable stock, at their own rate and branch, and their asset records are removed. Only assets
 * that are still plain stock can go, and a PO line goes as a whole (see assets/assetToStock.js).
 * Body: { ids, itemId | newItemName, unit, date }.
 */
export async function moveAssetsToStock(body = {}, doneBy) {
  const ids = [
    ...new Set((Array.isArray(body.ids) ? body.ids : []).map((id) => parseInt(id, 10)).filter((id) => id > 0)),
  ];
  if (!ids.length) throw badRequest('Tick the assets to move');
  if (ids.length > MAX_ASSETS_MOVED) throw badRequest(`At most ${MAX_ASSETS_MOVED} assets at a time`);
  return sequelize.transaction(async (transaction) => {
    const assets = await Asset.findAll({ where: { id: ids }, transaction });
    if (assets.length !== ids.length)
      throw badRequest('Some of the ticked assets are no longer there - refresh the list');

    const lineIds = [...new Set(assets.map((asset) => asset.poItemId).filter(Boolean))];
    const lines = lineIds.length ? await POItem.findAll({ where: { id: lineIds }, transaction }) : [];
    const orders = lines.length
      ? await PurchaseOrder.findAll({ where: { id: [...new Set(lines.map((line) => line.PO_ID))] }, transaction })
      : [];
    const orderOf = (line) => orders.find((order) => order.id === line.PO_ID) || null;
    const lineUnits = new Map();
    const lineNames = new Map();
    for (const line of lines) {
      lineUnits.set(line.id, await Asset.count({ where: { poItemId: line.id }, transaction }));
      lineNames.set(line.id, `${orderOf(line) ? orderOf(line).poNumber : 'PO'}: ${line.itemName}`);
    }
    const problems = moveProblems(assets, { used: await usedAssetIds(ids, transaction), lineUnits, lineNames });
    if (problems.length) throw badRequest(problems.join('. '));

    let item = await ConsumableItem.findByPk(parseInt(body.itemId, 10) || 0, { transaction });
    if (!item) {
      const name = text(body.newItemName || assets[0].assetName).toUpperCase();
      if (!name) throw badRequest('Give the consumable item a name');
      item =
        (await ConsumableItem.findOne({ where: { name }, transaction })) ||
        (await ConsumableItem.create(
          { name, unit: text(body.unit).toUpperCase() || 'PCS', category: assets[0].category || null, minLevel: 0 },
          { transaction },
        ));
    }

    const day = dayOr(body.date, todayIst());
    const entries = [];
    for (const group of stockGroups(assets)) {
      const line = lines.find((one) => one.id === group.poItemId) || null;
      const order = line ? orderOf(line) : null;
      const vendor = order && order.VendorID ? await Vendor.findByPk(order.VendorID, { transaction }) : null;
      entries.push(
        await ConsumableEntry.create(
          {
            itemId: item.id,
            branch: group.branch,
            type: 'IN',
            qty: group.qty,
            rate: group.rate,
            amount: money(group.qty * group.rate),
            entryDate: day,
            vendorName: vendor ? vendor.vendorName : null,
            billNo: group.billNo || null,
            poItemId: line ? line.id : null,
            poNumber: order ? order.poNumber : null,
            remarks: `Moved from assets: ${tagsNote(group.tags)}${order ? ` (${order.poNumber})` : ''}`,
            doneBy,
          },
          { transaction },
        ),
      );
    }
    const refNo = await stampRef(REF_PREFIX.IN, entries, transaction);

    await AssetAssignment.destroy({ where: { assetId: ids }, transaction });
    await Asset.destroy({ where: { id: ids }, transaction });
    // the line is now stock: Stock Inward no longer offers it for assets
    for (const line of lines) await line.update({ isReceived: true, receivedAs: 'STOCK' }, { transaction });

    return {
      refNo,
      item: item.name,
      unit: item.unit,
      qty: entries.reduce((sum, entry) => sum + Number(entry.qty), 0),
      removed: ids.length,
    };
  });
}
