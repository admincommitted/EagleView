import { userNameOf } from '../shared/hubHttp.js';
import {
  createRemittance,
  getRemittance,
  modifyRemittance,
  previewRemittance,
  remittanceBills,
  searchRemittances,
} from './remittanceOnAccount.service.js';

const userOf = (req) => ({ id: (req.user && req.user.id) || null, name: userNameOf(req) });

export async function getRemittances(req, res) {
  res.json(await searchRemittances(req.query));
}

export async function getRemittanceBills(req, res) {
  res.json(await remittanceBills(req.query));
}

export async function previewOne(req, res) {
  res.json(await previewRemittance(req.body));
}

export async function getOne(req, res) {
  res.json(await getRemittance(req.params.id));
}

export async function createOne(req, res) {
  res.json(await createRemittance(req.body, userOf(req)));
}

export async function changeOne(req, res) {
  await modifyRemittance(req.params.id, req.body, userNameOf(req));
  res.json({ success: true });
}
