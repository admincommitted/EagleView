import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { accounts, challan, deductions, removeLine, save, submitted, vouchers } from './tdsChallan.controller.js';

// TDS Payable Updation as on iCAFFE: Query, the challan of a payment voucher, Search, Save, Delete of a line, Print
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/tds-updation/accounts', handle(accounts));
router.get('/tds-updation/vouchers', handle(vouchers));
router.get('/tds-updation/challan', handle(challan));
router.get('/tds-updation/deductions', handle(deductions));
router.get('/tds-updation/submitted', handle(submitted));
router.post('/tds-updation/save', handle(save));
router.delete('/tds-updation/lines/:paymentVoucherId/:voucherId/:tdsLedgerId', handle(removeLine));

export default router;
