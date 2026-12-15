import { searchBankReco, updateBankReco, uploadBankReco } from './bankReco.service.js';

export async function search(req, res) {
  res.json(await searchBankReco(req.query));
}

export async function update(req, res) {
  res.json(await updateBankReco(req.body));
}

export async function upload(req, res) {
  res.json(await uploadBankReco(req.file, req.query));
}
