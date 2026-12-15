import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { changeDivisionMapping, getDivisionMapping } from './divisionMapping.controller.js';

const router = Router();

router.get('/division-mapping', handleHubRoute(getDivisionMapping));
router.put('/division-mapping', handleHubRoute(changeDivisionMapping, { useErrorStatus: true }));

export default router;
