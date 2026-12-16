import { Router } from 'express';
import { validate } from '../../../middlewares/validate.middleware.js';
import { recordErrorAnswer, routeHandler } from '../shared/errorAnswers.js';
import {
  createDepartment,
  deleteDepartment,
  listDepartments,
  updateDepartment,
} from './department.controller.js';
import {
  departmentCreateSchema,
  departmentErrorBody,
  departmentUpdateSchema,
} from './department.validation.js';

const router = Router();

router.get('/departments', routeHandler(listDepartments));
router.post(
  '/departments',
  validate({ body: departmentCreateSchema }, { errorBody: departmentErrorBody }),
  routeHandler(createDepartment, recordErrorAnswer()),
);
router.put(
  '/departments/:id',
  validate({ body: departmentUpdateSchema }, { errorBody: departmentErrorBody }),
  routeHandler(updateDepartment, recordErrorAnswer()),
);
router.delete('/departments/:id', routeHandler(deleteDepartment, recordErrorAnswer(500)));

export default router;
