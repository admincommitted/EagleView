import { Router } from 'express';
import { ApiResponse, asyncHandler } from '../../../core/http/index.js';
import { adminDashboard } from './adminDashboard.service.js';

/** /api/admin-dashboard - the Admin Dashboard (purchase, assets, consumables); needs the Admin Dashboard view right. */
const router = Router();

router.get('/', asyncHandler(async (req, res) => ApiResponse.send(res, await adminDashboard(req.query))));

export default router;
