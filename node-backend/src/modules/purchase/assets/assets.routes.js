import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { UPLOADS_DIR } from '../../../config/env.js';
import { asyncHandler } from '../../../core/http/index.js';
import { validate } from '../../../middlewares/validate.middleware.js';
import {
  assetHistory, assignAssets, attachBill, attachPhoto, closeRepair, createAsset, discardAsset, importAssets, linkOldHolders, listAssets, listEmployees,
  listExpiringWarranties,
  listRepairs, moveToBranch, receivePoLine, returnAssets, saveWarrantyMailSettings, sendForRepair, sendWarrantyMailNow, updateAsset,
  warrantyMailSettings,
} from './assets.controller.js';
import { createAssetSchema } from './assets.validation.js';
import registerRoutes from './assetRegister.routes.js';

/** /api/assets - Asset Management (AssetManagement page, Dashboard warranty alerts). */
const ASSET_UPLOADS_DIR = path.join(UPLOADS_DIR, 'assets');
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const IMAGE_OR_PDF_RE = /^(image\/|application\/pdf)/;

const assetFileName = (req, file) => `asset_${req.params.id}_${Date.now()}`
  + path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '');

// a file that is not an image or PDF is skipped (no error); the route then says the file is missing
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(ASSET_UPLOADS_DIR, { recursive: true });
      cb(null, ASSET_UPLOADS_DIR);
    },
    filename: (req, file, cb) => cb(null, assetFileName(req, file)),
  }),
  limits: { fileSize: MAX_FILE_BYTES },
  fileFilter: (req, file, cb) => cb(null, IMAGE_OR_PDF_RE.test(file.mimetype || '')),
});

const router = Router();

router.get('/', asyncHandler(listAssets));
router.get('/alerts/expiring', asyncHandler(listExpiringWarranties));
// units of a PO line into stock, giving out / taking back several assets at once, and the history
router.post('/receive/:itemId', asyncHandler(receivePoLine));
router.post('/assign', asyncHandler(assignAssets));
// the user list an asset is given from, and matching the names typed before it
router.get('/employees', asyncHandler(listEmployees));
router.post('/link-holders', asyncHandler(linkOldHolders));
router.post('/return', asyncHandler(returnAssets));
router.get('/history', asyncHandler(assetHistory));
router.get('/:id/history', asyncHandler(assetHistory));
// the register (categories, details, photos, documents, contracts, services, expiries)
router.use(registerRoutes);
// branch moves, repairs, old assets from Excel and the expiry alert mail
router.post('/move-branch', asyncHandler(moveToBranch));
router.get('/repairs', asyncHandler(listRepairs));
router.post('/repairs', asyncHandler(sendForRepair));
router.post('/repairs/:repairId/close', asyncHandler(closeRepair));
router.post('/import', asyncHandler(importAssets));
router.get('/warranty-mail', asyncHandler(warrantyMailSettings));
router.put('/warranty-mail', asyncHandler(saveWarrantyMailSettings));
router.post('/warranty-mail/send', asyncHandler(sendWarrantyMailNow));
router.post('/', validate({ body: createAssetSchema }, { errorBody: (message) => ({ error: message }) }), asyncHandler(createAsset));
router.put('/:id', asyncHandler(updateAsset));
router.post('/:id/discard', upload.single('photo'), asyncHandler(discardAsset));
router.post('/:id/bill', upload.single('bill'), asyncHandler(attachBill));
router.post('/:id/photo', upload.single('photo'), asyncHandler(attachPhoto));

export default router;
