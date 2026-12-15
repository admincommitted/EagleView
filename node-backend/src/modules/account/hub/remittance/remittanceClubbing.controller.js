import { userNameOf } from '../shared/hubHttp.js';
import {
  createClub,
  deleteClub,
  deleteClubPosting,
  getClub,
  invoicesToClub,
  modifyClub,
  modifyClubPosting,
  postClub,
  previewClubPosting,
  searchClubs,
} from './remittanceClubbing.service.js';

const userOf = (req) => ({ id: (req.user && req.user.id) || null, name: userNameOf(req) });
const done = (res) => res.json({ success: true });

export async function getClubs(req, res) {
  res.json(await searchClubs(req.query));
}

export async function getInvoicesToClub(req, res) {
  res.json(await invoicesToClub(req.query));
}

export async function getOneClub(req, res) {
  res.json(await getClub(req.params.id));
}

export async function createOneClub(req, res) {
  res.json(await createClub(req.body, userOf(req)));
}

export async function changeOneClub(req, res) {
  await modifyClub(req.params.id, req.body, userNameOf(req));
  done(res);
}

export async function removeOneClub(req, res) {
  await deleteClub(req.params.id);
  done(res);
}

export async function previewPosting(req, res) {
  res.json(await previewClubPosting(req.params.id, req.body));
}

export async function createPosting(req, res) {
  res.json(await postClub(req.params.id, req.body, userOf(req)));
}

export async function changePosting(req, res) {
  await modifyClubPosting(req.params.id, req.body, userNameOf(req));
  done(res);
}

export async function removePosting(req, res) {
  await deleteClubPosting(req.params.id, userNameOf(req));
  done(res);
}
