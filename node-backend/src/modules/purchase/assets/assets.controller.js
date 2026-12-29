import { ApiResponse } from '../../../core/http/index.js';
import * as assetsService from './assets.service.js';
import * as importService from './assetImport.service.js';
import * as repairsService from './assetRepairs.service.js';
import * as warrantyMail from './assetWarrantyMail.service.js';
import * as holders from './assetHolder.js';

const HTTP_CREATED = 201;

// the login that did it, for the asset history
const doneByOf = (req) => (req.user && (req.user.fullName || req.user.name || req.user.username)) || '';
const uploadedFileUrl = (file) => (file ? '/uploads/assets/' + file.filename : undefined);

/** The users an asset can be given to. */
export async function listEmployees(req, res) {
  ApiResponse.send(res, await holders.employees());
}

/** Puts the user on the assets given out by a typed name, where the name is exactly one user's. */
export async function linkOldHolders(req, res) {
  ApiResponse.send(res, await holders.linkOldHolders());
}

export async function listAssets(req, res) {
  ApiResponse.send(res, await assetsService.listAssets());
}

export async function listExpiringWarranties(req, res) {
  ApiResponse.send(res, await assetsService.listExpiringWarranties(req.query.days));
}

export async function createAsset(req, res) {
  ApiResponse.send(res, await assetsService.createAsset(req.body, doneByOf(req)), HTTP_CREATED);
}

export async function updateAsset(req, res) {
  ApiResponse.send(res, await assetsService.updateAsset(req.params.id, req.body, doneByOf(req)));
}

export async function discardAsset(req, res) {
  ApiResponse.send(res, await assetsService.discardAsset(req.params.id, req.body, uploadedFileUrl(req.file), doneByOf(req)));
}

// assetIds (comma separated) puts the same bill on the other assets too, e.g. every unit of one PO
export async function attachBill(req, res) {
  const others = String((req.body && req.body.assetIds) || '').split(',').filter(Boolean);
  const body = req.body || {};
  ApiResponse.send(res, await assetsService.attachBillToAssets([req.params.id, ...others], uploadedFileUrl(req.file), body.warrantyExpiryDate));
}

export async function attachPhoto(req, res) {
  ApiResponse.send(res, await assetsService.attachAssetFile(req.params.id, 'photoUrl', uploadedFileUrl(req.file)));
}

export async function receivePoLine(req, res) {
  ApiResponse.send(res, await assetsService.receivePoLine(req.params.itemId, doneByOf(req)), HTTP_CREATED);
}

export async function assignAssets(req, res) {
  ApiResponse.send(res, await assetsService.assignAssets(req.body, doneByOf(req)));
}

export async function returnAssets(req, res) {
  ApiResponse.send(res, await assetsService.returnAssets(req.body, doneByOf(req)));
}

export async function moveToBranch(req, res) {
  ApiResponse.send(res, await assetsService.moveToBranch(req.body, doneByOf(req)));
}

export async function listRepairs(req, res) {
  ApiResponse.send(res, await repairsService.listRepairs(req.query));
}

export async function sendForRepair(req, res) {
  ApiResponse.send(res, await repairsService.sendForRepair(req.body || {}, doneByOf(req)));
}

export async function closeRepair(req, res) {
  ApiResponse.send(res, await repairsService.closeRepair(req.params.repairId, req.body, doneByOf(req)));
}

export async function importAssets(req, res) {
  ApiResponse.send(res, await importService.importAssets(req.body, doneByOf(req)), HTTP_CREATED);
}

export async function warrantyMailSettings(req, res) {
  ApiResponse.send(res, await warrantyMail.warrantyMailSettings());
}

export async function saveWarrantyMailSettings(req, res) {
  ApiResponse.send(res, await warrantyMail.saveWarrantyMailSettings(req.body));
}

export async function sendWarrantyMailNow(req, res) {
  ApiResponse.send(res, await warrantyMail.sendWarrantyMail({ manual: true }));
}

export async function assetHistory(req, res) {
  ApiResponse.send(res, await assetsService.assetHistory({ ...req.query, ...(req.params.id ? { assetId: req.params.id } : {}) }));
}
