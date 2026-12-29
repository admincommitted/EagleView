import { Op } from 'sequelize';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { Asset, AssetAssignment, POItem, PurchaseOrder, sequelize } from '../../../models/index.js';
import { badRequest, dayOr, errorBody, idsOf, tagOf, text, todayIst } from './assetCommon.js';
import { openRepairsByAsset } from './assetRepairs.service.js';
import { holderOf, userIdForName } from './assetHolder.js';

const EDITABLE_FIELDS = [
  'assetName', 'description', 'status', 'assignedTo', 'assignedDepartment', 'branch', 'category', 'assetTag', 'purchaseValue',
  'sourcePurchaseId', 'warrantyExpiryDate',
];
const DEFAULT_ALERT_DAYS = 30;
const MAX_ALERT_DAYS = 365;
const ALERT_LIMIT = 50;
const ONE_DAY_MS = 86400000;
const MAX_UNITS_PER_LINE = 500;
const MAX_HISTORY_ROWS = 5000;

/** The editable fields the form sent ('' saved as null). */
const editableFields = (body) => Object.fromEntries(
  EDITABLE_FIELDS.filter((key) => body[key] !== undefined).map((key) => [key, body[key] === '' ? null : body[key]]),
);

async function findAsset(assetId) {
  const asset = await Asset.findByPk(assetId);
  if (!asset) throw new NotFoundError('Asset not found', errorBody('Asset not found'));
  return asset;
}

/** Every asset, newest first; one with a vendor for repair carries that repair (underRepair). */
export async function listAssets() {
  const [assets, repairs] = await Promise.all([Asset.findAll({ order: [['createdAt', 'DESC']] }), openRepairsByAsset()]);
  return assets.map((asset) => {
    const repair = repairs.get(asset.id);
    return repair ? { ...asset.get({ plain: true }), underRepair: true, repair } : asset;
  });
}

/** Warranties expired or expiring within the next N days (1 to 365, default 30). */
export function listExpiringWarranties(daysValue) {
  const days = Math.min(Math.max(parseInt(daysValue, 10) || DEFAULT_ALERT_DAYS, 1), MAX_ALERT_DAYS);
  const until = new Date(Date.now() + days * ONE_DAY_MS).toISOString().slice(0, 10);
  return Asset.findAll({
    where: { warrantyExpiryDate: { [Op.ne]: null, [Op.lte]: until }, status: { [Op.ne]: 'DISCARDED' } },
    order: [['warrantyExpiryDate', 'ASC']],
    limit: ALERT_LIMIT,
  });
}

/** A new asset; without a tag it gets AST-00001 from its id. */
export async function createAsset(body, doneBy) {
  const asset = await Asset.create({ inwardDate: todayIst(), ...editableFields(body || {}) });
  if (!asset.assetTag) await asset.update({ assetTag: tagOf(asset.id) });
  await AssetAssignment.create({ assetId: asset.id, action: 'INWARD', actionDate: asset.inwardDate || todayIst(), remarks: asset.description, doneBy });
  return asset;
}

// an edit that changes who has the asset is written to its history as well
export async function updateAsset(assetId, body, doneBy) {
  const asset = await findAsset(assetId);
  const before = { assignedTo: text(asset.assignedTo), department: text(asset.assignedDepartment), status: asset.status };
  await asset.update(editableFields(body || {}));
  const holderChanged = text(asset.assignedTo) !== before.assignedTo || text(asset.assignedDepartment) !== before.department;
  // this edit carries a name only: the asset keeps a user when the name is exactly one user's, and none otherwise
  if (text(asset.assignedTo) !== before.assignedTo || asset.status !== 'ASSIGNED') {
    const stillHeld = asset.status === 'ASSIGNED' && text(asset.assignedTo);
    await asset.update({ assignedUserId: stillHeld ? await userIdForName(asset.assignedTo) : null });
  }
  if (asset.status === 'ASSIGNED' && (holderChanged || before.status !== 'ASSIGNED')) {
    await asset.update({ assignedDate: todayIst() });
    await AssetAssignment.create({
      assetId: asset.id, action: before.status === 'ASSIGNED' ? 'TRANSFER' : 'ASSIGN', assignedTo: asset.assignedTo,
      department: asset.assignedDepartment, actionDate: todayIst(), doneBy,
    });
  }
  return asset;
}

/** Discards the asset (with the reason and an optional photo) and frees it from whoever had it. */
export async function discardAsset(assetId, body, photoUrl, doneBy) {
  const asset = await findAsset(assetId);
  if (!body || !body.reason) throw new BadRequestError('reason is required', errorBody('reason is required'));
  await AssetAssignment.create({
    assetId: asset.id, action: 'DISCARD', assignedTo: asset.assignedTo, department: asset.assignedDepartment, actionDate: todayIst(),
    remarks: body.reason, doneBy,
  });
  await asset.update({
    status: 'DISCARDED',
    discardReason: body.reason,
    discardPhotoUrl: photoUrl || asset.discardPhotoUrl,
    assignedTo: null,
    assignedUserId: null,
    assignedDepartment: null,
  });
  return asset;
}

/** Saves an uploaded file's URL in one of the asset's file columns (billUrl / photoUrl). */
export async function attachAssetFile(assetId, column, fileUrl) {
  const asset = await findAsset(assetId);
  if (!fileUrl) throw new BadRequestError('Image or PDF file is required', errorBody('Image or PDF file is required'));
  await asset.update({ [column]: fileUrl });
  return asset;
}

/** One uploaded bill put on several assets at once: the units of a PO usually all come on the same bill. */
export async function attachBillToAssets(assetIds, fileUrl, warrantyTill) {
  if (!fileUrl) throw new BadRequestError('Image or PDF file is required', errorBody('Image or PDF file is required'));
  const ids = [...new Set(assetIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  const found = await Asset.count({ where: { id: ids } });
  if (!ids.length || found !== ids.length) throw new BadRequestError('Some of these assets were not found', errorBody('Some of these assets were not found'));
  const warranty = dayOr(warrantyTill, null);
  await Asset.update({ billUrl: fileUrl, ...(warranty ? { warrantyExpiryDate: warranty } : {}) }, { where: { id: ids } });
  return { updated: ids.length, billUrl: fileUrl };
}

// ---- units of a PO line, assignment and history ------------------------------------------------------------------

/** The assets already made for a PO line: by its id, or (made before units were counted) the same name on that PO. */
async function assetsOfPoLine(item, transaction) {
  const linked = await Asset.findAll({ where: { poItemId: item.id }, transaction });
  const older = await Asset.findAll({
    where: { poItemId: null, sourcePurchaseId: item.PO_ID, assetName: item.itemName },
    order: [['id', 'ASC']],
    transaction,
  });
  return { linked, older };
}

/**
 * Stock inward of a PO line: one asset for every unit (10 mice = AST-... x 10). A line received earlier as a single
 * asset gets its missing units now; the asset made then is counted, not made again.
 */
export async function receivePoLine(itemId, doneBy) {
  return sequelize.transaction(async (transaction) => {
    const item = await POItem.findByPk(itemId, { include: [{ model: PurchaseOrder }], transaction });
    if (!item) throw new NotFoundError('PO item not found', errorBody('PO item not found'));
    const po = item.PurchaseOrder;
    if (po && po.status !== 'Approved') throw new BadRequestError('PO is not approved', errorBody('PO is not approved'));
    if (item.receivedAs === 'STOCK') throw badRequest('This PO item went into consumable stock, not assets');
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    if (quantity > MAX_UNITS_PER_LINE) throw new BadRequestError(`At most ${MAX_UNITS_PER_LINE} units per line`, errorBody('Too many units'));

    const { linked, older } = await assetsOfPoLine(item, transaction);
    const adopted = older.slice(0, Math.max(0, quantity - linked.length));
    for (const asset of adopted) await asset.update({ poItemId: item.id }, { transaction });
    const have = linked.length + adopted.length;
    const missing = quantity - have;
    if (missing <= 0 && item.isReceived) throw new ConflictError('All units of this item are already in stock', errorBody('All units are already in stock'));

    const day = todayIst();
    const made = [];
    for (let unit = 0; unit < missing; unit += 1) {
      const asset = await Asset.create({
        assetName: item.itemName,
        description: po ? `Received via PO: ${po.poNumber}` : 'Received via PO',
        purchaseValue: item.unitPrice,
        branch: (po && po.branch) || 'Head Office',
        category: (po && po.category) || 'General Admin',
        sourcePurchaseId: item.PO_ID,
        poItemId: item.id,
        inwardDate: day,
        status: 'IN_STOCK',
      }, { transaction });
      await asset.update({ assetTag: tagOf(asset.id) }, { transaction });
      await AssetAssignment.create({
        assetId: asset.id, action: 'INWARD', actionDate: day, doneBy,
        remarks: `${po ? po.poNumber : 'PO'} - unit ${have + unit + 1} of ${quantity}`,
      }, { transaction });
      made.push(asset);
    }
    if (!item.isReceived) await item.update({ isReceived: true, receivedAt: new Date(), receivedAs: 'ASSETS' }, { transaction });
    return { created: made.length, units: quantity, assets: made };
  });
}


async function assetsForAction(body, transaction) {
  const ids = idsOf(body);
  if (!ids.length) throw new BadRequestError('Select the assets first', errorBody('Select the assets first'));
  const assets = await Asset.findAll({ where: { id: ids }, transaction });
  const discarded = assets.filter((asset) => asset.status === 'DISCARDED');
  if (discarded.length) {
    const message = `Discarded asset(s) can not be given out: ${discarded.map((asset) => asset.assetTag || asset.id).join(', ')}`;
    throw new BadRequestError(message, errorBody(message));
  }
  return assets;
}

/**
 * Gives the chosen assets to one employee / department on a date (an asset someone else had is a transfer). The
 * employee is a user picked from the user list (see holderOf); a department alone is allowed too.
 */
export async function assignAssets(body, doneBy) {
  const { assignedUserId, assignedTo } = await holderOf(body);
  const department = text(body && body.department);
  if (!assignedTo && !department) throw new BadRequestError('Choose the employee or enter the department', errorBody('Choose the employee or enter the department'));
  const day = dayOr(body && body.date, todayIst());
  const remarks = text(body && body.remarks) || null;
  const branch = text(body && body.branch) || null;
  const repairs = await openRepairsByAsset();
  return sequelize.transaction(async (transaction) => {
    const assets = await assetsForAction(body, transaction);
    const away = assets.filter((asset) => repairs.has(asset.id));
    if (away.length) throw badRequest(`With a repair vendor, can not be given out: ${away.map((asset) => asset.assetTag).join(', ')}`);
    for (const asset of assets) {
      const transfer = asset.status === 'ASSIGNED';
      await AssetAssignment.create({
        assetId: asset.id, action: transfer ? 'TRANSFER' : 'ASSIGN', assignedTo: assignedTo || null, department: department || null,
        actionDate: day, remarks: transfer ? [`from ${text(asset.assignedTo) || '-'} (${text(asset.assignedDepartment) || '-'})`, remarks].filter(Boolean).join(' - ') : remarks,
        doneBy, branch,
      }, { transaction });
      await asset.update({
        status: 'ASSIGNED', assignedTo: assignedTo || null, assignedUserId, assignedDepartment: department || null, assignedDate: day, ...(branch ? { branch } : {}),
      }, { transaction });
    }
    return { updated: assets.length };
  });
}

/** Takes the chosen assets back into stock. */
export async function returnAssets(body, doneBy) {
  const day = dayOr(body && body.date, todayIst());
  const remarks = text(body && body.remarks) || null;
  return sequelize.transaction(async (transaction) => {
    const assets = (await assetsForAction(body, transaction)).filter((asset) => asset.status === 'ASSIGNED');
    for (const asset of assets) {
      await AssetAssignment.create({
        assetId: asset.id, action: 'RETURN', assignedTo: asset.assignedTo, department: asset.assignedDepartment, actionDate: day, remarks, doneBy,
      }, { transaction });
      await asset.update({ status: 'IN_STOCK', assignedTo: null, assignedUserId: null, assignedDepartment: null, assignedDate: null }, { transaction });
    }
    return { updated: assets.length };
  });
}

/** Moves the chosen assets to another branch (they keep whoever holds them). */
export async function moveToBranch(body, doneBy) {
  const branch = text(body && body.branch);
  if (!branch) throw badRequest('Pick the branch');
  const day = dayOr(body && body.date, todayIst());
  const remarks = text(body && body.remarks) || null;
  return sequelize.transaction(async (transaction) => {
    const assets = (await assetsForAction(body, transaction)).filter((asset) => text(asset.branch) !== branch);
    for (const asset of assets) {
      await AssetAssignment.create({
        assetId: asset.id, action: 'MOVE', assignedTo: asset.assignedTo, department: asset.assignedDepartment, branch, actionDate: day, doneBy,
        remarks: [`from ${text(asset.branch) || '-'}`, remarks].filter(Boolean).join(' - '),
      }, { transaction });
      await asset.update({ branch }, { transaction });
    }
    return { updated: assets.length };
  });
}

/** History lines, newest first: of one asset, or of all assets between two dates / for a department / a person. */
export async function assetHistory(query = {}) {
  const where = {};
  const assetId = parseInt(query.assetId, 10);
  if (assetId > 0) where.assetId = assetId;
  const from = dayOr(query.from, '');
  const to = dayOr(query.to, '');
  if (from || to) where.actionDate = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  if (text(query.department)) where.department = { [Op.like]: `%${text(query.department)}%` };
  if (text(query.person)) where.assignedTo = { [Op.like]: `%${text(query.person)}%` };
  if (text(query.action)) where.action = text(query.action).toUpperCase();
  const rows = await AssetAssignment.findAll({
    where,
    include: [{ model: Asset, as: 'asset', attributes: ['id', 'assetTag', 'assetName', 'status'] }],
    order: [['actionDate', 'DESC'], ['id', 'DESC']],
    limit: MAX_HISTORY_ROWS,
  });
  return rows.map((row) => {
    const plain = row.get({ plain: true });
    return { ...plain, assetTag: plain.asset ? plain.asset.assetTag : '', assetName: plain.asset ? plain.asset.assetName : '' };
  });
}
