import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { gstr2bUpload } from '../../voucher/voucher.uploads.js';
import { getComparison, getUploads, removeUpload, uploadFile } from './gstr2.controller.js';

// GSTR 2: the portal's JSON uploaded (kept in memory while it is read), and its comparison with the purchase bills
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/gstr2', handle(getComparison));
router.get('/gstr2/uploads', handle(getUploads));
router.post('/gstr2/upload', gstr2bUpload.single('file'), handle(uploadFile));
router.delete('/gstr2/uploads', handle(removeUpload));

export default router;
