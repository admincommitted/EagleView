import { userNameOf } from '../shared/hubHttp.js';
import {
  createExpenseVoucher,
  getExpenseVoucher,
  modifyExpenseVoucher,
  searchExpenseVouchers,
} from './expenseList.service.js';

const userOf = (req) => ({ id: (req.user && req.user.id) || null, name: userNameOf(req) });

export async function getExpenseVouchers(req, res) {
  res.json(await searchExpenseVouchers(req.query));
}

export async function getExpense(req, res) {
  res.json(await getExpenseVoucher(req.params.id));
}

export async function createExpense(req, res) {
  res.json(await createExpenseVoucher(req.body, userOf(req)));
}

export async function changeExpense(req, res) {
  await modifyExpenseVoucher(req.params.id, req.body, userNameOf(req));
  res.json({ success: true });
}
