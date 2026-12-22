// The asset register: an asset with its category boxes (RAM, registration no., stamping date ...), brand / model /
// serial, own or rented, place, several photos and documents; and the asset card that shows all of it together.
import { NotFoundError } from '../../../core/http/index.js';
import {
  Asset, AssetAssignment, AssetContract, AssetContractLink, AssetRepair, AssetServiceLog, sequelize,
} from '../../../models/index.js';
import { ISO_DAY, badRequest, errorBody, text, todayIst } from './assetCommon.js';
import { findCategory, nextTag } from './assetCategories.service.js';

const OWNERSHIP = ['OWN', 'RENT', 'LEASE'];
const MAX_PHOTOS = 12;
const MAX_DOCUMENTS = 20;

export const parseJson = (value, fallback) => {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value || 'null') : value;
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
};

/** The category boxes of a form, checked against the category: required ones filled, numbers and dates right. */
export function cleanDetails(category, details = {}) {
  const clean = {};
  (category ? category.fields : []).forEach((field) => {
    let value = details[field.key];
    value = value === undefined || value === null ? '' : String(value).trim();
    if (!value) {
      if (field.required) throw badRequest(`${category.name}: ${field.label} is needed`);
      return;
    }
    if (field.type === 'number' && !Number.isFinite(Number(value))) throw badRequest(`${field.label} must be a number`);
    if (field.type === 'date' && !ISO_DAY.test(value)) throw badRequest(`${field.label} must be a date`);
    if (field.type === 'select' && field.options && !field.options.includes(value)) throw badRequest(`${field.label}: pick one of ${field.options.join(', ')}`);
    if (field.type === 'yesno') value = ['yes', 'true', 'y', '1'].includes(value.toLowerCase()) ? 'Yes' : 'No';
    clean[field.key] = field.type === 'text' ? value.toUpperCase() : value;
  });
  return clean;
}

/** The register fields of a form (category, brand ..., ownership, place, details). */
export async function registerFields(body, existing) {
  const categoryId = parseInt(body.categoryId ?? existing?.categoryId, 10) || null;
  const category = categoryId ? await findCategory(categoryId) : null;
  if (categoryId && !category) throw badRequest('Category not found');
  const ownership = OWNERSHIP.includes(text(body.ownership).toUpperCase()) ? text(body.ownership).toUpperCase() : 'OWN';
  const quantity = category && category.trackBy === 'COUNT' ? Math.max(1, parseInt(body.quantity, 10) || 1) : 1;
  const day = (value) => (ISO_DAY.test(text(value)) ? text(value) : null);
  return {
    category,
    values: {
      categoryId,
      ...(category ? { category: category.name } : {}),
      brand: text(body.brand).toUpperCase() || null,
      model: text(body.model).toUpperCase() || null,
      serialNo: text(body.serialNo).toUpperCase() || null,
      ownership,
      rentVendor: ownership === 'OWN' ? null : text(body.rentVendor) || null,
      rentAmount: ownership === 'OWN' || text(body.rentAmount) === '' ? null : Number(body.rentAmount) || 0,
      rentTill: ownership === 'OWN' ? null : day(body.rentTill),
      location: text(body.location) || null,
      quantity,
      details: JSON.stringify(cleanDetails(category, parseJson(body.details, {}))),
    },
  };
}

const COMMON_FIELDS = ['assetName', 'description', 'branch', 'purchaseValue', 'warrantyExpiryDate', 'inwardDate', 'vendorName', 'billNo'];

/** A new asset from the register form: code from its category (LAP-0001) and a Received line in its history. */
export async function createRegisteredAsset(body = {}, doneBy) {
  const name = text(body.assetName).toUpperCase();
  if (!name) throw badRequest('Enter the asset name');
  const { category, values } = await registerFields(body);
  const common = Object.fromEntries(COMMON_FIELDS.filter((key) => body[key] !== undefined && body[key] !== '').map((key) => [key, body[key]]));
  return sequelize.transaction(async (transaction) => {
    const assetTag = text(body.assetTag).toUpperCase() || (category ? await nextTag(category.code, transaction) : null);
    if (assetTag && await Asset.count({ where: { assetTag }, transaction })) throw badRequest(`Asset code ${assetTag} is already in use`);
    const asset = await Asset.create({
      ...common, ...values, assetName: name, assetTag, status: 'IN_STOCK', inwardDate: common.inwardDate || todayIst(),
      branch: text(body.branch) || 'Head Office',
    }, { transaction });
    if (!asset.assetTag) await asset.update({ assetTag: 'AST-' + String(asset.id).padStart(5, '0') }, { transaction });
    await AssetAssignment.create({ assetId: asset.id, action: 'INWARD', actionDate: asset.inwardDate, remarks: 'Added to the register', branch: asset.branch, doneBy }, { transaction });
    return asset;
  });
}

/** Changes the register details of an asset (not who holds it: that is Assign / Return). */
export async function updateRegisteredAsset(assetId, body = {}) {
  const asset = await Asset.findByPk(assetId);
  if (!asset) throw new NotFoundError('Asset not found', errorBody('Asset not found'));
  const { values } = await registerFields(body, asset);
  const common = Object.fromEntries(COMMON_FIELDS.filter((key) => body[key] !== undefined).map((key) => [key, body[key] === '' ? null : body[key]]));
  if (common.assetName !== undefined) {
    common.assetName = text(common.assetName).toUpperCase();
    if (!common.assetName) throw badRequest('Enter the asset name');
  }
  await asset.update({ ...common, ...values });
  return asset;
}

// ---- photos and documents ----------------------------------------------------------------------------------------

async function assetOf(assetId) {
  const asset = await Asset.findByPk(assetId);
  if (!asset) throw new NotFoundError('Asset not found', errorBody('Asset not found'));
  return asset;
}

/** Adds photos (the first one also becomes the row's picture when it has none). */
export async function addPhotos(assetId, urls) {
  if (!urls.length) throw badRequest('Pick at least one photo');
  const asset = await assetOf(assetId);
  const photos = [...parseJson(asset.photos, []), ...urls];
  if (photos.length > MAX_PHOTOS) throw badRequest(`At most ${MAX_PHOTOS} photos on one asset`);
  await asset.update({ photos: JSON.stringify(photos), ...(asset.photoUrl ? {} : { photoUrl: urls[0] }) });
  return { photos };
}

export async function removePhoto(assetId, url) {
  const asset = await assetOf(assetId);
  const photos = parseJson(asset.photos, []).filter((photo) => photo !== url);
  await asset.update({ photos: JSON.stringify(photos), ...(asset.photoUrl === url ? { photoUrl: photos[0] || null } : {}) });
  return { photos };
}

/** A document (RC, insurance policy, warranty card, stamping certificate ...) with its name. */
export async function addDocument(assetId, name, url) {
  if (!url) throw badRequest('Pick the file (image or PDF)');
  const asset = await assetOf(assetId);
  const documents = [...parseJson(asset.documents, []), { name: text(name) || 'Document', url, addedOn: todayIst() }];
  if (documents.length > MAX_DOCUMENTS) throw badRequest(`At most ${MAX_DOCUMENTS} documents on one asset`);
  await asset.update({ documents: JSON.stringify(documents) });
  return { documents };
}

export async function removeDocument(assetId, url) {
  const asset = await assetOf(assetId);
  const documents = parseJson(asset.documents, []).filter((document) => document.url !== url);
  await asset.update({ documents: JSON.stringify(documents) });
  return { documents };
}

// ---- the asset card ----------------------------------------------------------------------------------------------

/** Everything about one asset: register details with its category, contracts, service log, repairs and history. */
export async function assetCard(assetId) {
  const asset = (await assetOf(assetId)).get({ plain: true });
  const links = await AssetContractLink.findAll({ where: { assetId: asset.id }, raw: true });
  const [category, contracts, services, repairs, history] = await Promise.all([
    asset.categoryId ? findCategory(asset.categoryId) : null,
    links.length ? AssetContract.findAll({ where: { id: links.map((link) => link.contractId) }, order: [['endDate', 'DESC']], raw: true }) : [],
    AssetServiceLog.findAll({ where: { assetId: asset.id }, order: [['serviceDate', 'DESC'], ['id', 'DESC']], raw: true }),
    AssetRepair.findAll({ where: { assetId: asset.id }, order: [['sentDate', 'DESC']], raw: true }),
    AssetAssignment.findAll({ where: { assetId: asset.id }, order: [['actionDate', 'DESC'], ['id', 'DESC']], raw: true }),
  ]);
  return {
    asset: { ...asset, details: parseJson(asset.details, {}), photos: parseJson(asset.photos, []), documents: parseJson(asset.documents, []) },
    category, contracts, services, repairs, history,
  };
}
