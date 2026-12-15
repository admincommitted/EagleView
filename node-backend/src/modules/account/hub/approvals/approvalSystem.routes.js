import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { vouchers } from './approvalSystem.controller.js';

// Approval System as on iCAFFE: the Search of its Vouchers part
const router = Router();

router.get('/approval-system/vouchers', handleHubRoute(vouchers, { useErrorStatus: true }));

export default router;
