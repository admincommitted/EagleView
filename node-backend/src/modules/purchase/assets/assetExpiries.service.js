// Every date coming due on the assets, in one list: warranty, rent agreement, the category boxes marked as alerts
// (insurance, PUC, fitness, stamping, licence ...), contracts (AMC, insurance ...) and the next service due.
import { Op } from 'sequelize';
import { Asset, AssetCategory, AssetContract, AssetContractLink, AssetServiceLog } from '../../../models/index.js';
import { text, todayIst } from './assetCommon.js';
import { parseJson } from './assetRegister.service.js';

const DAY_MS = 86400000;
const CONTRACT_TEXT = { AMC: 'AMC', WARRANTY: 'Extended Warranty', INSURANCE: 'Insurance', RENT: 'Rent Agreement', LEASE: 'Lease', OTHER: 'Contract' };

const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY_MS).toISOString().slice(0, 10);
const daysLeft = (iso, today) => Math.round((Date.parse(iso) - Date.parse(today)) / DAY_MS);

/**
 * Dates due within `days` (and those already past, while the asset is in use), soonest first; one branch or all.
 * Each line has a key that stays the same for the same date, used to mail it once.
 */
export async function upcomingExpiries({ days = 30, branch = '' } = {}) {
  const today = todayIst();
  const until = addDays(today, Math.max(1, Math.min(365, parseInt(days, 10) || 30)));
  const onBranch = (asset) => !text(branch) || text(branch).toUpperCase() === 'ALL' || text(asset.branch).toUpperCase() === text(branch).toUpperCase();
  const [assets, categories, contracts, services] = await Promise.all([
    Asset.findAll({ where: { status: { [Op.ne]: 'DISCARDED' } }, raw: true }),
    AssetCategory.findAll({ raw: true }),
    AssetContract.findAll({ where: { isActive: true, endDate: { [Op.lte]: until } }, raw: true }),
    AssetServiceLog.findAll({ where: { nextDueDate: { [Op.ne]: null } }, order: [['serviceDate', 'DESC'], ['id', 'DESC']], raw: true }),
  ]);
  const live = assets.filter(onBranch);
  const byId = new Map(live.map((asset) => [asset.id, asset]));
  const alertFields = new Map(categories.map((category) => [category.id, parseJson(category.fields, []).filter((field) => field.type === 'date' && field.alert)]));
  const lines = [];
  const push = (asset, kind, label, date, extra = {}) => {
    if (!date || date > until) return;
    lines.push({
      key: `${kind}:${asset ? asset.id : extra.contractId}:${date}`, kind, label, date, daysLeft: daysLeft(date, today),
      assetId: asset?.id || null, assetTag: asset?.assetTag || '', assetName: asset?.assetName || '', branch: asset?.branch || '',
      assignedTo: asset?.assignedTo || '', ...extra,
    });
  };

  live.forEach((asset) => {
    push(asset, 'warranty', 'Warranty', asset.warrantyExpiryDate);
    if (asset.ownership && asset.ownership !== 'OWN') push(asset, 'rent', asset.ownership === 'LEASE' ? 'Lease' : 'Rent Agreement', asset.rentTill);
    const details = parseJson(asset.details, {});
    (alertFields.get(asset.categoryId) || []).forEach((field) => push(asset, `field-${field.key}`, field.label, details[field.key]));
  });

  if (contracts.length) {
    const links = await AssetContractLink.findAll({ where: { contractId: contracts.map((contract) => contract.id) }, raw: true });
    contracts.forEach((contract) => {
      const covered = links.filter((link) => link.contractId === contract.id).map((link) => byId.get(link.assetId)).filter(Boolean);
      if (!covered.length) return;
      push(null, 'contract', `${CONTRACT_TEXT[contract.contractType] || contract.contractType} - ${contract.vendorName || ''}`.replace(/ - $/, ''), contract.endDate, {
        contractId: contract.id, assetTag: covered.map((asset) => asset.assetTag).join(', '),
        assetName: covered.length === 1 ? covered[0].assetName : `${covered.length} assets`, branch: [...new Set(covered.map((asset) => asset.branch))].join(', '),
      });
    });
  }

  // only the newest line of each kind of service counts: a later service replaces the earlier due date
  const newest = new Map();
  services.forEach((row) => {
    const key = `${row.assetId}|${String(row.serviceType).toUpperCase()}`;
    if (!newest.has(key)) newest.set(key, row);
  });
  newest.forEach((row) => {
    const asset = byId.get(row.assetId);
    if (asset) push(asset, `service-${String(row.serviceType).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, `${row.serviceType} due`, row.nextDueDate);
  });

  return lines.sort((one, other) => one.date.localeCompare(other.date));
}
