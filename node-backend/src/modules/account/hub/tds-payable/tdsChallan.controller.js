import { userNameOf } from '../shared/hubHttp.js';
import {
  challanOf,
  deleteChallanLine,
  saveChallan,
  searchDeductions,
  searchPaymentVouchers,
  submittedDeductions,
  tdsAccounts,
} from './tdsChallan.service.js';

export async function accounts(req, res) {
  res.json(await tdsAccounts());
}

export async function vouchers(req, res) {
  res.json(await searchPaymentVouchers(req.query));
}

export async function challan(req, res) {
  res.json(await challanOf(req.query.voucherId));
}

export async function deductions(req, res) {
  res.json(await searchDeductions(req.query));
}

export async function save(req, res) {
  res.json(await saveChallan(req.body, userNameOf(req)));
}

export async function removeLine(req, res) {
  res.json(await deleteChallanLine(req.params.paymentVoucherId, req.params.voucherId, req.params.tdsLedgerId));
}

export async function submitted(req, res) {
  res.json(await submittedDeductions(req.query));
}
