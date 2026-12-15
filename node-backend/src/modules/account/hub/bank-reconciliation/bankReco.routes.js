import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { gstr2bUpload } from '../../voucher/voucher.uploads.js';
import { search, update, upload } from './bankReco.controller.js';

// Bank Reconciliation as on iCAFFE: Search, Update and the CSV of clear dates (kept in memory while it is read)
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/bank-reco', handle(search));
router.post('/bank-reco/update', handle(update));
router.post('/bank-reco/upload', gstr2bUpload.single('file'), handle(upload));

export default router;
