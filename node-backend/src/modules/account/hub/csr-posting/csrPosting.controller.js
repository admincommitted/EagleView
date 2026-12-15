import { where as awbBranchWhere } from '../../../../utils/awb/awbBranch.js';
import { userNameOf } from '../shared/hubHttp.js';
import {
  createCsrPosting,
  csrParties,
  deleteCsrPosting,
  getCsrPosting,
  previewCsrPosting,
} from './csrPosting.service.js';

const userOf = (req) => ({ id: (req.user && req.user.id) || null, name: userNameOf(req) });

// the AWBs are those of the branch picked in the top bar, as on the freight side's own CSR statement
export async function getParties(req, res) {
  res.json(await csrParties(req.query, await awbBranchWhere(req)));
}

export async function getOne(req, res) {
  res.json(await getCsrPosting(req.params.id));
}

export async function preview(req, res) {
  res.json(await previewCsrPosting(req.body, await awbBranchWhere(req)));
}

export async function create(req, res) {
  res.json(await createCsrPosting(req.body, userOf(req), await awbBranchWhere(req)));
}

export async function remove(req, res) {
  await deleteCsrPosting(req.params.id, userNameOf(req));
  res.json({ success: true });
}
