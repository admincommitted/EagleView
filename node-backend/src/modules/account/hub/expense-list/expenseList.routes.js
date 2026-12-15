import { Router } from 'express';
import { handleHubRoute } from '../shared/hubHttp.js';
import { changeExpense, createExpense, getExpense, getExpenseVouchers } from './expenseList.controller.js';

// Expense List: job expenses paid in cash, by bank or through a journal
const router = Router();
const handle = (controller) => handleHubRoute(controller, { useErrorStatus: true });

router.get('/expense-list', handle(getExpenseVouchers));
router.get('/expense-list/:id', handle(getExpense));
router.post('/expense-list', handle(createExpense));
router.put('/expense-list/:id', handle(changeExpense));

export default router;
