import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import {
  changePurchase,
  createPurchase,
  getPurchase,
  getPurchaseEntries,
  getPurchaseRepeats,
} from './purchaseEntry.controller.js';

// The purchase screens (:screen = trade | tradercm | nontrade | nontradercm). The fixed path stands before the one
// with a parameter in the same place.
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/purchase-entry/:screen', handle(getPurchaseEntries));
router.get('/purchase-entry/:screen/repeats', handle(getPurchaseRepeats));
router.get('/purchase-entry/:screen/:id', handle(getPurchase));
router.post('/purchase-entry/:screen', handle(createPurchase));
router.put('/purchase-entry/:screen/:id', handle(changePurchase));

export default router;
