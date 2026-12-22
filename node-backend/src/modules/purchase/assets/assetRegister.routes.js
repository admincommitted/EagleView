import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { UPLOADS_DIR } from '../../../config/env.js';
import { ApiResponse, asyncHandler } from '../../../core/http/index.js';
import * as categories from './assetCategories.service.js';
import * as contracts from './assetContracts.service.js';
import { upcomingExpiries } from './assetExpiries.service.js';
import * as register from './assetRegister.service.js';

/**
 * The asset register under /api/assets: categories and their boxes, adding / changing an asset with its details,
 * photos and documents, the asset card, contracts (AMC, insurance ...), the service log and the expiry list.
 */
const ASSET_UPLOADS_DIR = path.join(UPLOADS_DIR, 'assets');
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_PHOTOS_AT_ONCE = 12;
const HTTP_CREATED = 201;
const IMAGE_OR_PDF_RE = /^(image\/|application\/pdf)/;

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(ASSET_UPLOADS_DIR, { recursive: true });
      cb(null, ASSET_UPLOADS_DIR);
    },
    filename: (req, file, cb) => cb(null, `asset_${req.params.id || 'contract'}_${Date.now()}_${Math.round(Math.random() * 1e6)}`
      + path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '')),
  }),
  limits: { fileSize: MAX_FILE_BYTES },
  fileFilter: (req, file, cb) => cb(null, IMAGE_OR_PDF_RE.test(file.mimetype || '')),
});
const urlOf = (file) => (file ? '/uploads/assets/' + file.filename : undefined);
const doneByOf = (req) => (req.user && (req.user.fullName || req.user.name || req.user.username)) || '';
const send = (work, status) => asyncHandler(async (req, res) => ApiResponse.send(res, await work(req), status));

const router = Router();

router.get('/categories', send(() => categories.listCategories()));
router.post('/categories', send((req) => categories.saveCategory(null, req.body), HTTP_CREATED));
router.put('/categories/:categoryId', send((req) => categories.saveCategory(req.params.categoryId, req.body)));
router.delete('/categories/:categoryId', send((req) => categories.deleteCategory(req.params.categoryId)));

router.post('/register', send((req) => register.createRegisteredAsset(req.body, doneByOf(req)), HTTP_CREATED));
router.put('/register/:id', send((req) => register.updateRegisteredAsset(req.params.id, req.body)));
router.get('/:id/card', send((req) => register.assetCard(req.params.id)));
router.post('/:id/photos', upload.array('photos', MAX_PHOTOS_AT_ONCE), send((req) => register.addPhotos(req.params.id, (req.files || []).map(urlOf))));
router.post('/:id/photos/remove', send((req) => register.removePhoto(req.params.id, req.body && req.body.url)));
router.post('/:id/documents', upload.single('document'), send((req) => register.addDocument(req.params.id, req.body && req.body.name, urlOf(req.file))));
router.post('/:id/documents/remove', send((req) => register.removeDocument(req.params.id, req.body && req.body.url)));

router.get('/contracts', send((req) => contracts.listContracts(req.query)));
router.post('/contracts', upload.single('document'), send((req) => contracts.saveContract(null, req.body, doneByOf(req), urlOf(req.file)), HTTP_CREATED));
router.put('/contracts/:contractId', upload.single('document'), send((req) => contracts.saveContract(req.params.contractId, req.body, doneByOf(req), urlOf(req.file))));
router.delete('/contracts/:contractId', send((req) => contracts.deleteContract(req.params.contractId)));

router.get('/services', send((req) => contracts.listServiceLogs(req.query)));
router.post('/:id/services', send((req) => contracts.addServiceLog(req.params.id, req.body, doneByOf(req)), HTTP_CREATED));
router.delete('/services/:serviceId', send((req) => contracts.deleteServiceLog(req.params.serviceId)));

router.get('/expiries', send((req) => upcomingExpiries(req.query)));

export default router;
