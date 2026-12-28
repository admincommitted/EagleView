// Admin Dashboard: purchase, assets and consumable stock in one answer, for a date range and a branch.
// Money is the approved PO total (by PO date); "this month" and the pending lists are always as of today.
import { Op } from 'sequelize';
import {
  Asset, AssetRepair, ConsumableEntry, POItem, PurchaseOrder, Vendor,
} from '../../../models/index.js';
import { dayOr, text, todayIst } from '../assets/assetCommon.js';
import { stockSummary } from '../consumables/consumableReports.service.js';
import { summary as helpdeskSummary } from '../helpdesk/helpdesk.service.js';

const DAY_MS = 86400000;
const WAITING_DAYS = 2;
const WARRANTY_DAYS = 30;
const TOP_VENDORS = 10;
const LIST_LIMIT = 50;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const sameText = (one, other) => String(one || '').trim().toUpperCase() === String(other || '').trim().toUpperCase();
const daysBetween = (from, to) => Math.floor((new Date(to) - new Date(from)) / DAY_MS);
// a Date (or text) as YYYY-MM-DD in Indian time
const isoDayOf = (value) => {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? '' : new Date(time + 5.5 * 3600000).toISOString().slice(0, 10);
};
const lastYear = (iso) => `${Number(iso.slice(0, 4)) - 1}${iso.slice(4)}`;

// 1 April of the financial year today falls in
const financialYearStart = (today) => {
  const year = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 4 ? 1 : 0);
  return `${year}-04-01`;
};

const sumBy = (rows, keyOf, valueOf) => {
  const sums = new Map();
  rows.forEach((row) => {
    const key = keyOf(row);
    sums.set(key, money((sums.get(key) || 0) + valueOf(row)));
  });
  return [...sums].map(([name, value]) => ({ name, value })).sort((one, other) => other.value - one.value);
};

/** Every month from `from` to `to` as YYYY-MM, with its short label (Apr 26). */
function monthsOf(from, to) {
  const list = [];
  let year = Number(from.slice(0, 4));
  let month = Number(from.slice(5, 7));
  const endKey = to.slice(0, 7);
  for (let guard = 0; guard < 36; guard += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    list.push({ key, label: `${MONTHS[month - 1]} ${String(year).slice(2)}` });
    if (key >= endKey) break;
    month += 1;
    if (month > 12) { month = 1; year += 1; }
  }
  return list;
}

const lineValue = (item) => (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0) + (Number(item.gstAmount) || 0);

export async function adminDashboard(query = {}) {
  const today = todayIst();
  const to = dayOr(query.to, today);
  const from = dayOr(query.from, financialYearStart(to));
  const branch = text(query.branch).toUpperCase() === 'ALL' ? '' : text(query.branch);
  const inBranch = (value) => !branch || sameText(value, branch);
  const monthStart = `${today.slice(0, 7)}-01`;

  // the Help Desk card must never take the dashboard down with it: no figures when its tables can not be read
  const helpdesk = await helpdeskSummary({ branch: branch || 'ALL' }).catch(() => null);
  const [orders, assets, openRepairs, entries, stock] = await Promise.all([
    PurchaseOrder.findAll({ include: [{ model: Vendor, attributes: ['vendorName'] }, { model: POItem, as: 'items' }] }),
    Asset.findAll({ raw: true }),
    AssetRepair.findAll({ where: { status: 'OPEN' }, raw: true }),
    ConsumableEntry.findAll({ where: { type: ['IN', 'ISSUE'], entryDate: { [Op.gte]: lastYear(from) } }, raw: true }),
    stockSummary({ branch: branch || 'ALL' }),
  ]);
  const pos = orders.map((order) => order.get({ plain: true })).filter((order) => inBranch(order.branch || 'Head Office'));
  const approved = pos.filter((order) => order.status === 'Approved');
  const inRange = (day, start = from, end = to) => day && day >= start && day <= end;
  const approvedNow = approved.filter((order) => inRange(order.date));
  const approvedBefore = approved.filter((order) => inRange(order.date, lastYear(from), lastYear(to)));
  const total = (list) => money(list.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0));

  // ---- purchase
  const pending = pos.filter((order) => order.status === 'Pending Approval');
  const pendingRows = pending.map((order) => {
    const since = isoDayOf(order.submittedAt || order.createdAt);
    return { id: order.id, poNumber: order.poNumber, vendor: order.Vendor?.vendorName || '', branch: order.branch || '', amount: money(order.totalAmount), since, days: daysBetween(since, today) };
  }).sort((one, other) => other.days - one.days);
  const grnRows = approved.flatMap((order) => (order.items || []).filter((item) => !item.isReceived).map((item) => ({
    poId: order.id, poNumber: order.poNumber, item: item.itemName, qty: Number(item.quantity) || 0, value: money(lineValue(item)),
    branch: order.branch || '', approvedOn: order.actionAt ? isoDayOf(order.actionAt) : String(order.date || '').slice(0, 10),
  })));
  const monthly = monthsOf(from, to).map(({ key, label }) => {
    const previousKey = `${Number(key.slice(0, 4)) - 1}${key.slice(4)}`;
    return {
      month: label,
      current: total(approvedNow.filter((order) => String(order.date).startsWith(key))),
      previous: total(approvedBefore.filter((order) => String(order.date).startsWith(previousKey))),
    };
  });
  const approvedLines = approvedNow.flatMap((order) => (order.items || []).map((item) => ({ ...item, branch: order.branch })));

  // ---- assets
  const repairsByAsset = new Map(openRepairs.map((repair) => [repair.assetId, repair]));
  const liveAssets = assets.filter((asset) => asset.status !== 'DISCARDED' && inBranch(asset.branch));
  const warrantyUntil = new Date(Date.parse(today) + WARRANTY_DAYS * DAY_MS).toISOString().slice(0, 10);
  const assetValue = (asset) => Number(asset.purchaseValue) || 0;
  const overdueRepairs = openRepairs
    .filter((repair) => repair.expectedDate && repair.expectedDate < today)
    .map((repair) => ({ ...repair, asset: assets.find((asset) => asset.id === repair.assetId) }))
    .filter((repair) => repair.asset && inBranch(repair.asset.branch))
    .map((repair) => ({
      repairId: repair.id, assetTag: repair.asset.assetTag, assetName: repair.asset.assetName, vendor: repair.vendorName,
      expectedDate: repair.expectedDate, days: daysBetween(repair.expectedDate, today),
    }));
  const warranties = liveAssets
    .filter((asset) => asset.warrantyExpiryDate && asset.warrantyExpiryDate <= warrantyUntil)
    .map((asset) => ({ id: asset.id, assetTag: asset.assetTag, assetName: asset.assetName, assignedTo: asset.assignedTo, warrantyExpiryDate: asset.warrantyExpiryDate, days: daysBetween(today, asset.warrantyExpiryDate) }))
    .sort((one, other) => one.days - other.days);

  // ---- consumables
  const myEntries = entries.filter((entry) => inBranch(entry.branch));
  const issued = myEntries.filter((entry) => entry.type === 'ISSUE' && inRange(entry.entryDate));
  const lowStock = stock.filter((row) => row.low && row.isActive);

  return {
    range: { from, to, branch: branch || 'ALL', today },
    kpis: {
      pendingApproval: { count: pending.length, amount: total(pending) },
      approved: { count: approvedNow.length, amount: total(approvedNow), lastYear: total(approvedBefore) },
      thisMonth: { amount: total(approved.filter((order) => inRange(order.date, monthStart, today))) },
      grnPending: { lines: grnRows.length, amount: money(grnRows.reduce((sum, row) => sum + row.value, 0)) },
      assets: {
        total: liveAssets.length,
        assigned: liveAssets.filter((asset) => asset.status === 'ASSIGNED').length,
        inStock: liveAssets.filter((asset) => asset.status === 'IN_STOCK').length,
        underRepair: liveAssets.filter((asset) => repairsByAsset.has(asset.id)).length,
        value: money(liveAssets.reduce((sum, asset) => sum + assetValue(asset), 0)),
      },
      lowStock: lowStock.length,
      helpdesk,
      consumables: {
        issuedThisMonth: money(myEntries.filter((entry) => entry.type === 'ISSUE' && inRange(entry.entryDate, monthStart, today)).reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0)),
        issuedInRange: money(issued.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0)),
        stockValue: money(stock.reduce((sum, row) => sum + row.value, 0)),
      },
    },
    charts: {
      monthly,
      byBranch: sumBy(approvedNow, (order) => order.branch || 'Head Office', (order) => Number(order.totalAmount) || 0),
      byCategory: sumBy(approvedNow, (order) => order.category || 'Other', (order) => Number(order.totalAmount) || 0),
      topVendors: sumBy(approvedNow, (order) => order.Vendor?.vendorName || 'No vendor', (order) => Number(order.totalAmount) || 0).slice(0, TOP_VENDORS),
      byDepartment: sumBy(approvedLines, (item) => item.department || 'No department', lineValue),
      consumablesByDepartment: sumBy(issued, (entry) => entry.department || entry.issuedTo || 'Not named', (entry) => Number(entry.amount) || 0),
      assetsByCategory: sumBy(liveAssets, (asset) => asset.category || 'General', () => 1),
      assetsByBranch: sumBy(liveAssets, (asset) => asset.branch || 'Head Office', () => 1),
      assetValueByCategory: sumBy(liveAssets, (asset) => asset.category || 'General', assetValue),
    },
    todo: {
      waitingApproval: pendingRows.filter((row) => row.days >= WAITING_DAYS).slice(0, LIST_LIMIT),
      grnPending: grnRows.slice(0, LIST_LIMIT),
      overdueRepairs: overdueRepairs.slice(0, LIST_LIMIT),
      lowStock: lowStock.slice(0, LIST_LIMIT).map((row) => ({ itemId: row.itemId, name: row.name, branch: row.branch, balance: row.balance, minLevel: row.minLevel, unit: row.unit })),
      warranties: warranties.slice(0, LIST_LIMIT),
    },
  };
}
