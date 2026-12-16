import { searchApprovalVouchers } from './approvalSystem.service.js';

export async function vouchers(req, res) {
  res.json(await searchApprovalVouchers(req.query));
}
