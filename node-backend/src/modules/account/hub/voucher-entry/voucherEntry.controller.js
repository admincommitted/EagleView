import { userNameOf } from '../shared/hubHttp.js';
import {
  createEntryVoucher,
  entryRepeats,
  entryTdsRate,
  getEntryVoucher,
  modifyEntryVoucher,
  searchEntryVouchers,
} from './voucherEntry.service.js';
import { deleteChequeReversal, postChequeReversal } from './chequeReversal.service.js';

const userOf = (req) => ({ id: (req.user && req.user.id) || null, name: userNameOf(req) });

export async function getTdsRate(req, res) {
  res.json(await entryTdsRate(req.query));
}

export async function getEntryVouchers(req, res) {
  res.json(await searchEntryVouchers(req.params.screen, req.query));
}

export async function getEntryRepeats(req, res) {
  res.json(await entryRepeats(req.params.screen, req.query));
}

export async function getEntry(req, res) {
  res.json(await getEntryVoucher(req.params.screen, req.params.id));
}

export async function createEntry(req, res) {
  res.json(await createEntryVoucher(req.params.screen, req.body, userOf(req)));
}

export async function changeEntry(req, res) {
  await modifyEntryVoucher(req.params.screen, req.params.id, req.body, userNameOf(req));
  res.json({ success: true });
}

export async function postReversal(req, res) {
  res.json(await postChequeReversal(req.params.screen, req.params.id, req.body, userOf(req)));
}

export async function deleteReversal(req, res) {
  await deleteChequeReversal(req.params.screen, req.params.id, userNameOf(req));
  res.json({ success: true });
}
