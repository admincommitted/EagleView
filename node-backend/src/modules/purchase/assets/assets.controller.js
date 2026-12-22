import { ApiResponse } from '../../../core/http/index.js';
import * as assetsService from './assets.service.js';

const HTTP_CREATED = 201;

// the login that did it, for the asset history
const doneByOf = (req) => (req.user && (req.user.fullName || req.user.name || req.user.username)) || '';
const uploadedFileUrl = (file) => (file ? '/uploads/assets/' + file.filename : undefined);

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
  ApiResponse.send(res, await assetsService.attachBillToAssets([req.params.id, ...others], uploadedFileUrl(req.file)));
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

export async function assetHistory(req, res) {
  ApiResponse.send(res, await assetsService.assetHistory({ ...req.query, ...(req.params.id ? { assetId: req.params.id } : {}) }));
}
