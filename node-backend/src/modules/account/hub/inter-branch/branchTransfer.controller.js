import { userNameOf } from '../shared/hubHttp.js';
import {
  deleteAccept,
  deleteRaise,
  listAccepted,
  listPending,
  listRaised,
  modifyAccept,
  modifyRaise,
  saveAccept,
  saveRaise,
} from './branchTransfer.service.js';

const DONE = { success: true };

export async function raised(req, res) {
  res.json(await listRaised(req.query));
}

export async function pending(req, res) {
  res.json(await listPending(req.query));
}

export async function accepted(req, res) {
  res.json(await listAccepted(req.query));
}

export async function raise(req, res) {
  res.json(await saveRaise(req.body, userNameOf(req)));
}

export async function changeRaise(req, res) {
  res.json(await modifyRaise(req.params.id, req.body, userNameOf(req)));
}

export async function removeRaise(req, res) {
  await deleteRaise(req.params.id, req.query, userNameOf(req));
  res.json(DONE);
}

export async function accept(req, res) {
  res.json(await saveAccept(req.params.id, req.body, userNameOf(req)));
}

export async function changeAccept(req, res) {
  res.json(await modifyAccept(req.params.id, req.body, userNameOf(req)));
}

export async function removeAccept(req, res) {
  await deleteAccept(req.params.id, req.query, userNameOf(req));
  res.json(DONE);
}
