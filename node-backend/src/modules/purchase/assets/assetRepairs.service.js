// Repairs: an asset goes to a vendor and comes back. The asset keeps its status (in stock / assigned); an OPEN
// repair row is what marks it "under repair", and the history gets a line each way.
import { Op } from 'sequelize';
import { NotFoundError } from '../../../core/http/index.js';
import { Asset, AssetAssignment, AssetRepair, sequelize } from '../../../models/index.js';
import { badRequest, dayOr, errorBody, idsOf, text, todayIst } from './assetCommon.js';

const MAX_REPAIR_ROWS = 2000;

/** The open repair of each asset now with a vendor, by asset id. */
export async function openRepairsByAsset() {
  const rows = await AssetRepair.findAll({ where: { status: 'OPEN' }, raw: true });
  return new Map(rows.map((row) => [row.assetId, row]));
}

/** Sends one or several assets to a vendor for repair on a date. */
export async function sendForRepair(body, doneBy) {
  const ids = idsOf(body);
  if (!ids.length) throw badRequest('Select the assets first');
  const vendorName = text(body.vendorName);
  const problem = text(body.problem);
  if (!vendorName) throw badRequest('Enter the repair vendor');
  if (!problem) throw badRequest('Enter the problem');
  const day = dayOr(body.date, todayIst());
  const expectedDate = dayOr(body.expectedDate, null);
  const remarks = text(body.remarks) || null;
  return sequelize.transaction(async (transaction) => {
    const assets = await Asset.findAll({ where: { id: ids }, transaction });
    if (assets.length !== ids.length) throw badRequest('Some of these assets were not found');
    const discarded = assets.filter((asset) => asset.status === 'DISCARDED');
    if (discarded.length) throw badRequest(`Discarded asset(s) can not go for repair: ${discarded.map((asset) => asset.assetTag).join(', ')}`);
    const open = await AssetRepair.findAll({ where: { assetId: ids, status: 'OPEN' }, transaction });
    if (open.length) {
      const tags = assets.filter((asset) => open.some((row) => row.assetId === asset.id)).map((asset) => asset.assetTag);
      throw badRequest(`Already with a repair vendor: ${tags.join(', ')}`);
    }
    for (const asset of assets) {
      await AssetRepair.create({ assetId: asset.id, vendorName, problem, sentDate: day, expectedDate, remarks, sentBy: doneBy, status: 'OPEN' }, { transaction });
      await AssetAssignment.create({
        assetId: asset.id, action: 'REPAIR_OUT', assignedTo: asset.assignedTo, department: asset.assignedDepartment,
        actionDate: day, remarks: [`to ${vendorName}`, problem, remarks].filter(Boolean).join(' - '), doneBy,
      }, { transaction });
    }
    return { updated: assets.length };
  });
}

/** An asset back from repair: the day, what it cost and any remarks. */
export async function closeRepair(repairId, body, doneBy) {
  const repair = await AssetRepair.findByPk(repairId);
  if (!repair) throw new NotFoundError('Repair not found', errorBody('Repair not found'));
  if (repair.status !== 'OPEN') throw badRequest('This repair is already closed');
  const day = dayOr(body && body.date, todayIst());
  if (day < repair.sentDate) throw badRequest('The return date is before the day it was sent');
  const costText = text(body && body.cost);
  const cost = costText === '' ? null : Number(costText);
  if (cost !== null && !(cost >= 0)) throw badRequest('Cost must be a number');
  const remarks = text(body && body.remarks) || null;
  return sequelize.transaction(async (transaction) => {
    const asset = await Asset.findByPk(repair.assetId, { transaction });
    await repair.update({ status: 'CLOSED', returnDate: day, cost, closedBy: doneBy, remarks: [repair.remarks, remarks].filter(Boolean).join(' | ') || null }, { transaction });
    await AssetAssignment.create({
      assetId: repair.assetId, action: 'REPAIR_BACK', assignedTo: asset && asset.assignedTo, department: asset && asset.assignedDepartment,
      actionDate: day, remarks: [`from ${repair.vendorName || '-'}`, cost !== null ? `cost Rs ${cost.toFixed(2)}` : '', remarks].filter(Boolean).join(' - '), doneBy,
    }, { transaction });
    return repair;
  });
}

/** Repairs, newest first: open, closed or all, sent between two dates. */
export async function listRepairs(query = {}) {
  const where = {};
  const status = text(query.status).toUpperCase();
  if (status === 'OPEN' || status === 'CLOSED') where.status = status;
  const from = dayOr(query.from, '');
  const to = dayOr(query.to, '');
  if (from || to) where.sentDate = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  const rows = await AssetRepair.findAll({ where, order: [['sentDate', 'DESC'], ['id', 'DESC']], limit: MAX_REPAIR_ROWS, raw: true });
  const assets = await Asset.findAll({ where: { id: [...new Set(rows.map((row) => row.assetId))] }, attributes: ['id', 'assetTag', 'assetName', 'assignedTo'], raw: true });
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  return rows.map((row) => {
    const asset = byId.get(row.assetId) || {};
    return { ...row, assetTag: asset.assetTag || '', assetName: asset.assetName || '', assignedTo: asset.assignedTo || '' };
  });
}
