import { Router } from 'express';
import { asyncHandler } from '../../../core/http/index.js';
import * as controller from './consumables.controller.js';

/**
 * /api/consumables - consumable stock (paper, toner, pantry, cleaning ...) of every branch. Who may see it and who
 * may make entries comes from User Management, module "Consumable Stock" (View / Create / Edit / Delete).
 */
const router = Router();

router.get('/items', asyncHandler(controller.listItems));
router.post('/items', asyncHandler(controller.createItem));
router.put('/items/:id', asyncHandler(controller.updateItem));
router.delete('/items/:id', asyncHandler(controller.deleteItem));

router.get('/stock', asyncHandler(controller.stockSummary));
router.get('/ledger', asyncHandler(controller.itemLedger));
router.get('/entries', asyncHandler(controller.entryRegister));
router.get('/consumption', asyncHandler(controller.consumption));

router.post('/stock-in', asyncHandler(controller.stockIn));
router.post('/issue', asyncHandler(controller.issueStock));
router.post('/transfer', asyncHandler(controller.transferStock));
router.post('/adjust', asyncHandler(controller.adjustStock));
router.post('/receive-po/:itemId', asyncHandler(controller.receivePoLine));
router.post('/from-assets', asyncHandler(controller.moveAssetsToStock));
router.delete('/slips/:refNo', asyncHandler(controller.deleteSlip));

router.get('/low-stock-mail', asyncHandler(controller.lowStockMailSettings));
router.put('/low-stock-mail', asyncHandler(controller.saveLowStockMailSettings));
router.post('/low-stock-mail/send', asyncHandler(controller.sendLowStockMailNow));

export default router;
