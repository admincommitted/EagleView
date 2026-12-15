import { userNameOf } from '../shared/hubHttp.js';
import {
  createPurchaseEntry,
  getPurchaseEntry,
  modifyPurchaseEntry,
  purchaseRepeats,
  searchPurchaseEntries,
} from './purchaseEntry.service.js';

const userOf = (req) => ({ id: (req.user && req.user.id) || null, name: userNameOf(req) });

export async function getPurchaseEntries(req, res) {
  res.json(await searchPurchaseEntries(req.params.screen, req.query));
}

export async function getPurchaseRepeats(req, res) {
  res.json(await purchaseRepeats(req.params.screen, req.query));
}

export async function getPurchase(req, res) {
  res.json(await getPurchaseEntry(req.params.screen, req.params.id));
}

export async function createPurchase(req, res) {
  res.json(await createPurchaseEntry(req.params.screen, req.body, userOf(req)));
}

export async function changePurchase(req, res) {
  await modifyPurchaseEntry(req.params.screen, req.params.id, req.body, userNameOf(req));
  res.json({ success: true });
}
