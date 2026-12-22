// Shared bits of consumable stock: which entry types add and which take away, quantities, and the balance of an item
// at a branch.
import { ConsumableEntry } from '../../../models/index.js';

export const IN_TYPES = ['IN', 'ADJUST_PLUS', 'TRANSFER_IN'];
export const OUT_TYPES = ['ISSUE', 'ADJUST_MINUS', 'TRANSFER_OUT'];
export const ALL_TYPES = [...IN_TYPES, ...OUT_TYPES];

/** +1 for a type that adds to stock, -1 for one that takes away. */
export const signOf = (type) => (IN_TYPES.includes(type) ? 1 : -1);

// three decimals, enough for kg / litres
export const qtyOf = (value) => {
  const number = Number(String(value ?? '').trim() === '' ? NaN : value);
  return Number.isFinite(number) ? Math.round(number * 1000) / 1000 : NaN;
};
export const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
export const keyOf = (itemId, branch) => `${itemId}|${String(branch || '').toUpperCase()}`;

/** Stock now of every item at every branch, by keyOf(itemId, branch); limited to some item ids when given. */
export async function balances(transaction, itemIds) {
  const rows = await ConsumableEntry.findAll({
    where: itemIds ? { itemId: itemIds } : {},
    attributes: ['itemId', 'branch', 'type', 'qty'],
    raw: true,
    transaction,
  });
  const totals = new Map();
  rows.forEach((row) => {
    const key = keyOf(row.itemId, row.branch);
    totals.set(key, (totals.get(key) || 0) + signOf(row.type) * Number(row.qty));
  });
  return totals;
}

/** The average buying rate of each item: all IN amounts over all IN quantities (every branch). */
export async function averageRates(transaction) {
  const rows = await ConsumableEntry.findAll({ where: { type: 'IN' }, attributes: ['itemId', 'qty', 'amount'], raw: true, transaction });
  const sums = new Map();
  rows.forEach((row) => {
    const sum = sums.get(row.itemId) || { qty: 0, amount: 0 };
    sum.qty += Number(row.qty) || 0;
    sum.amount += Number(row.amount) || 0;
    sums.set(row.itemId, sum);
  });
  return new Map([...sums].map(([itemId, sum]) => [itemId, sum.qty ? money(sum.amount / sum.qty) : 0]));
}
