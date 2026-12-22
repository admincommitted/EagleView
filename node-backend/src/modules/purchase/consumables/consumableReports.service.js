// Consumable stock reports: the stock of each item at each branch (with low stock), one item's ledger with a running
// balance, the register of slips, and consumption by department / employee / item between two dates.
import { Op } from 'sequelize';
import { ConsumableEntry, ConsumableItem } from '../../../models/index.js';
import { badRequest, dayOr, text } from '../assets/assetCommon.js';
import { ALL_TYPES, averageRates, keyOf, money, signOf } from './consumableCommon.js';

const MAX_ROWS = 5000;
const allBranches = (value) => !text(value) || text(value).toUpperCase() === 'ALL';
const round = (qty) => Math.round(qty * 1000) / 1000;

const dateRange = (query) => {
  const from = dayOr(query.from, '');
  const to = dayOr(query.to, '');
  return from || to ? { entryDate: { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) } } : {};
};

/**
 * Stock now: one row per item and branch it has moved at (one row with 0 for an active item never stocked there),
 * with value at the average buying rate and low = at or under the item's minimum level.
 */
export async function stockSummary(query = {}) {
  const branch = allBranches(query.branch) ? '' : text(query.branch);
  const [items, entries, rates] = await Promise.all([
    ConsumableItem.findAll({ order: [['name', 'ASC']], raw: true }),
    ConsumableEntry.findAll({ where: branch ? { branch } : {}, attributes: ['itemId', 'branch', 'type', 'qty'], raw: true }),
    averageRates(),
  ]);
  const totals = new Map();
  entries.forEach((entry) => {
    const key = keyOf(entry.itemId, entry.branch);
    const total = totals.get(key) || { itemId: entry.itemId, branch: entry.branch, inQty: 0, outQty: 0 };
    if (signOf(entry.type) > 0) total.inQty += Number(entry.qty);
    else total.outQty += Number(entry.qty);
    totals.set(key, total);
  });
  const rows = [];
  items.forEach((item) => {
    const mine = [...totals.values()].filter((total) => total.itemId === item.id);
    if (!mine.length && item.isActive) mine.push({ itemId: item.id, branch: branch || '', inQty: 0, outQty: 0 });
    mine.forEach((total) => {
      const balance = round(total.inQty - total.outQty);
      const rate = rates.get(item.id) || 0;
      const minLevel = Number(item.minLevel) || 0;
      rows.push({
        itemId: item.id, name: item.name, unit: item.unit, category: item.category, isActive: item.isActive, branch: total.branch,
        inQty: round(total.inQty), outQty: round(total.outQty), balance, rate, value: money(balance * rate), minLevel,
        low: minLevel > 0 && balance <= minLevel,
      });
    });
  });
  return rows;
}

/** One item's entries, oldest first, with the balance before `from` and a running balance (one branch or all). */
export async function itemLedger(query = {}) {
  const itemId = parseInt(query.itemId, 10);
  if (!(itemId > 0)) throw badRequest('Pick the item');
  const item = await ConsumableItem.findByPk(itemId, { raw: true });
  if (!item) throw badRequest('Item not found');
  const where = { itemId, ...(allBranches(query.branch) ? {} : { branch: text(query.branch) }) };
  const from = dayOr(query.from, '');
  const before = from ? await ConsumableEntry.findAll({ where: { ...where, entryDate: { [Op.lt]: from } }, attributes: ['type', 'qty'], raw: true }) : [];
  const opening = round(before.reduce((sum, entry) => sum + signOf(entry.type) * Number(entry.qty), 0));
  const rows = await ConsumableEntry.findAll({ where: { ...where, ...dateRange(query) }, order: [['entryDate', 'ASC'], ['id', 'ASC']], limit: MAX_ROWS, raw: true });
  let running = opening;
  return {
    item,
    opening,
    rows: rows.map((entry) => {
      const qty = Number(entry.qty);
      running = round(running + signOf(entry.type) * qty);
      return { ...entry, qty, inQty: signOf(entry.type) > 0 ? qty : 0, outQty: signOf(entry.type) < 0 ? qty : 0, balance: running };
    }),
    closing: running,
  };
}

/** The slips (stock in, issue, transfer, count), newest first: by type, branch, dates and a word to search. */
export async function entryRegister(query = {}) {
  const where = { ...dateRange(query) };
  if (!allBranches(query.branch)) where.branch = text(query.branch);
  const types = text(query.type).toUpperCase();
  if (types === 'TRANSFER') where.type = ['TRANSFER_OUT', 'TRANSFER_IN'];
  else if (types === 'ADJUST') where.type = ['ADJUST_PLUS', 'ADJUST_MINUS'];
  else if (ALL_TYPES.includes(types)) where.type = types;
  const [rows, items] = await Promise.all([
    ConsumableEntry.findAll({ where, order: [['entryDate', 'DESC'], ['id', 'DESC']], limit: MAX_ROWS, raw: true }),
    ConsumableItem.findAll({ attributes: ['id', 'name', 'unit'], raw: true }),
  ]);
  const byId = new Map(items.map((item) => [item.id, item]));
  const needle = text(query.search).toLowerCase();
  return rows
    .map((entry) => ({ ...entry, qty: Number(entry.qty), itemName: byId.get(entry.itemId)?.name || '', unit: byId.get(entry.itemId)?.unit || '' }))
    .filter((entry) => !needle || [entry.itemName, entry.refNo, entry.issuedTo, entry.department, entry.vendorName, entry.billNo, entry.poNumber, entry.purpose]
      .some((value) => String(value || '').toLowerCase().includes(needle)));
}

const GROUPS = {
  department: (entry) => entry.department || '(No department)',
  employee: (entry) => entry.issuedTo || '(No name)',
  item: () => '',
  branch: (entry) => entry.branch,
};

/** What was issued between two dates, summed by department, employee, branch or item (with each item's quantity). */
export async function consumption(query = {}) {
  const by = GROUPS[text(query.by)] ? text(query.by) : 'department';
  const where = { type: 'ISSUE', ...dateRange(query) };
  if (!allBranches(query.branch)) where.branch = text(query.branch);
  const [rows, items] = await Promise.all([
    ConsumableEntry.findAll({ where, attributes: ['itemId', 'branch', 'qty', 'amount', 'issuedTo', 'department'], raw: true }),
    ConsumableItem.findAll({ attributes: ['id', 'name', 'unit'], raw: true }),
  ]);
  const byId = new Map(items.map((item) => [item.id, item]));
  const groups = new Map();
  rows.forEach((entry) => {
    const name = GROUPS[by](entry);
    const key = `${name}|${entry.itemId}`;
    const group = groups.get(key) || { group: name, itemId: entry.itemId, item: byId.get(entry.itemId)?.name || '', unit: byId.get(entry.itemId)?.unit || '', qty: 0, value: 0, slips: 0 };
    group.qty = round(group.qty + Number(entry.qty));
    group.value = money(group.value + (Number(entry.amount) || 0));
    group.slips += 1;
    groups.set(key, group);
  });
  return [...groups.values()].sort((one, other) => one.group.localeCompare(other.group) || one.item.localeCompare(other.item));
}
