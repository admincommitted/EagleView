import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import {
  changeEntry,
  createEntry,
  deleteReversal,
  getEntry,
  getEntryRepeats,
  getEntryVouchers,
  getTdsRate,
  postReversal,
} from './voucherEntry.controller.js';

// The Receipt, Payment and Journal Voucher screens (:screen = receipt | payment | journal). The fixed paths stand
// before the ones with a parameter in the same place.
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/voucher-entry/tds-rate', handle(getTdsRate));
router.get('/voucher-entry/:screen', handle(getEntryVouchers));
router.get('/voucher-entry/:screen/repeats', handle(getEntryRepeats));
router.get('/voucher-entry/:screen/:id', handle(getEntry));
router.post('/voucher-entry/:screen', handle(createEntry));
router.put('/voucher-entry/:screen/:id', handle(changeEntry));
// cheque reversal of a Receipt / Payment: Post (with the reversal date) and Delete
router.post('/voucher-entry/:screen/:id/reversal', handle(postReversal));
router.delete('/voucher-entry/:screen/:id/reversal', handle(deleteReversal));

export default router;
