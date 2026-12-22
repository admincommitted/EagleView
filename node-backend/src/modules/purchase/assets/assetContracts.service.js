// AMC, warranty, insurance, rent / lease and other contracts that cover assets; and the service log of each asset.
import { Op } from 'sequelize';
import { NotFoundError } from '../../../core/http/index.js';
import { Asset, AssetContract, AssetContractLink, AssetServiceLog, sequelize } from '../../../models/index.js';
import { ISO_DAY, badRequest, dayOr, errorBody, text, todayIst } from './assetCommon.js';

export const CONTRACT_TYPES = ['AMC', 'WARRANTY', 'INSURANCE', 'RENT', 'LEASE', 'OTHER'];
const money = (value) => (text(value) === '' ? null : Math.round((Number(value) || 0) * 100) / 100);

/** Contracts with the assets each covers: active ones, or all; ending by a day; of an asset. */
export async function listContracts(query = {}) {
  const where = {};
  if (text(query.status).toUpperCase() !== 'ALL') where.isActive = true;
  if (CONTRACT_TYPES.includes(text(query.type).toUpperCase())) where.contractType = text(query.type).toUpperCase();
  const rows = await AssetContract.findAll({ where, order: [['endDate', 'ASC']], raw: true });
  const links = await AssetContractLink.findAll({ where: { contractId: rows.map((row) => row.id) }, raw: true });
  const assets = await Asset.findAll({ where: { id: [...new Set(links.map((link) => link.assetId))] }, attributes: ['id', 'assetTag', 'assetName', 'branch'], raw: true });
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const today = todayIst();
  return rows.map((row) => {
    const covered = links.filter((link) => link.contractId === row.id).map((link) => byId.get(link.assetId)).filter(Boolean);
    return { ...row, assets: covered, daysLeft: Math.round((Date.parse(row.endDate) - Date.parse(today)) / 86400000) };
  });
}

/** A new contract or a change to one, with the assets it covers (ids). */
export async function saveContract(id, body = {}, doneBy, documentUrl) {
  const contractType = text(body.contractType).toUpperCase();
  if (!CONTRACT_TYPES.includes(contractType)) throw badRequest(`Type must be one of ${CONTRACT_TYPES.join(', ')}`);
  const endDate = dayOr(body.endDate, '');
  if (!endDate) throw badRequest('Enter the end date');
  const startDate = dayOr(body.startDate, null);
  if (startDate && startDate > endDate) throw badRequest('The end date is before the start date');
  const assetIds = [...new Set((Array.isArray(body.assetIds) ? body.assetIds : String(body.assetIds || '').split(',')).map((value) => parseInt(value, 10)).filter((value) => value > 0))];
  if (!assetIds.length) throw badRequest('Tick the assets this contract covers');
  const values = {
    contractType, endDate, startDate, vendorName: text(body.vendorName) || null, contractNo: text(body.contractNo) || null,
    amount: money(body.amount), visitsPerYear: parseInt(body.visitsPerYear, 10) || null, contactName: text(body.contactName) || null,
    contactPhone: text(body.contactPhone) || null, remarks: text(body.remarks) || null,
    isActive: body.isActive === undefined ? true : body.isActive === true || String(body.isActive) === 'true',
    ...(documentUrl ? { documentUrl } : {}),
  };
  return sequelize.transaction(async (transaction) => {
    if (await Asset.count({ where: { id: assetIds }, transaction }) !== assetIds.length) throw badRequest('Some of these assets were not found');
    let contract;
    if (id) {
      contract = await AssetContract.findByPk(id, { transaction });
      if (!contract) throw new NotFoundError('Contract not found', errorBody('Contract not found'));
      await contract.update(values, { transaction });
      await AssetContractLink.destroy({ where: { contractId: contract.id }, transaction });
    } else {
      contract = await AssetContract.create({ ...values, doneBy }, { transaction });
    }
    await AssetContractLink.bulkCreate(assetIds.map((assetId) => ({ contractId: contract.id, assetId })), { transaction });
    return contract;
  });
}

export async function deleteContract(id) {
  const contract = await AssetContract.findByPk(id);
  if (!contract) throw new NotFoundError('Contract not found', errorBody('Contract not found'));
  await sequelize.transaction(async (transaction) => {
    await AssetContractLink.destroy({ where: { contractId: contract.id }, transaction });
    await contract.destroy({ transaction });
  });
  return { deleted: true };
}

// ---- service log -------------------------------------------------------------------------------------------------

export async function addServiceLog(assetId, body = {}, doneBy) {
  const asset = await Asset.findByPk(assetId);
  if (!asset) throw new NotFoundError('Asset not found', errorBody('Asset not found'));
  const serviceType = text(body.serviceType);
  if (!serviceType) throw badRequest('Enter what was done (service, gas filling, battery, calibration ...)');
  const serviceDate = dayOr(body.serviceDate, todayIst());
  const nextDueDate = ISO_DAY.test(text(body.nextDueDate)) ? text(body.nextDueDate) : null;
  if (nextDueDate && nextDueDate <= serviceDate) throw badRequest('Next due date must be after the service date');
  return AssetServiceLog.create({
    assetId: asset.id, serviceType, serviceDate, nextDueDate, vendorName: text(body.vendorName) || null, cost: money(body.cost),
    reading: text(body.reading) || null, remarks: text(body.remarks) || null, doneBy,
  });
}

export async function deleteServiceLog(id) {
  const row = await AssetServiceLog.findByPk(id);
  if (!row) throw new NotFoundError('Service line not found', errorBody('Service line not found'));
  await row.destroy();
  return { deleted: true };
}

/** Service lines of all assets between two dates (for the Excel and the dashboard). */
export async function listServiceLogs(query = {}) {
  const from = dayOr(query.from, '');
  const to = dayOr(query.to, '');
  const where = from || to ? { serviceDate: { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) } } : {};
  const rows = await AssetServiceLog.findAll({ where, order: [['serviceDate', 'DESC']], limit: 5000, raw: true });
  const assets = await Asset.findAll({ where: { id: [...new Set(rows.map((row) => row.assetId))] }, attributes: ['id', 'assetTag', 'assetName'], raw: true });
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  return rows.map((row) => ({ ...row, assetTag: byId.get(row.assetId)?.assetTag || '', assetName: byId.get(row.assetId)?.assetName || '' }));
}
