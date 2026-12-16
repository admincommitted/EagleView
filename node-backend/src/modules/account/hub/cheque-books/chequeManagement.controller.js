import { userNameOf } from '../shared/hubHttp.js';
import { addChequeBook, cancelCheque, queryCheques, uncancelCheque } from './chequeManagement.service.js';

export async function query(req, res) {
  res.json(await queryCheques(req.query));
}

export async function addBook(req, res) {
  res.json(await addChequeBook(req.body));
}

export async function cancel(req, res) {
  res.json(await cancelCheque(req.body, userNameOf(req)));
}

export async function uncancel(req, res) {
  res.json(await uncancelCheque(req.body));
}
