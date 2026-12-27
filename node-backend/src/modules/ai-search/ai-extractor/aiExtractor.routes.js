import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, BadRequestError } from '../../../core/http/index.js';
import { requireAdmin } from '../../../middlewares/auth.middleware.js';
import {
  extractInvoiceData,
  extractShipmentData,
  shipmentReaderRead,
  shipmentReaderSave,
  shipmentReaderTest,
  shipmentReadStatus,
  startShipmentRead,
  testModel,
} from './aiExtractor.controller.js';
import { MAX_SHIPMENT_PDFS } from './shipmentDocuments.js';

const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

const isPdfOrPicture = (file) =>
  /\.(pdf|jpe?g|png|webp)$/i.test(file.originalname || '') || /^(application\/pdf|image\/)/.test(file.mimetype || '');

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_BYTES },
  fileFilter: (req, file, callback) =>
    callback(isPdfOrPicture(file) ? null : new BadRequestError('Only a PDF or a picture can be read'), true),
});

const router = Router();

router.post('/extract-invoice', documentUpload.single('pdf'), asyncHandler(extractInvoiceData));
router.post('/extract-shipment', documentUpload.array('pdf', MAX_SHIPMENT_PDFS), asyncHandler(extractShipmentData));
// the same reading as a background job: the screen starts it, then asks how far it is (shipmentReadJobs.js)
router.post('/shipment-read', documentUpload.array('pdf', MAX_SHIPMENT_PDFS), asyncHandler(startShipmentRead));
router.get('/shipment-read/:jobId', asyncHandler(shipmentReadStatus));
// Settings > AI Configuration > Reader for export documents (Gemini / Claude / both, and the Claude API key)
router.get('/shipment-reader', requireAdmin, asyncHandler(shipmentReaderRead));
router.put('/shipment-reader', requireAdmin, asyncHandler(shipmentReaderSave));
router.post('/shipment-reader/test', requireAdmin, asyncHandler(shipmentReaderTest));
router.post('/test', documentUpload.single('pdf'), asyncHandler(testModel));

export default router;
