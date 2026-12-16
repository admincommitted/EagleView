import { userNameOf } from '../shared/hubHttp.js';
import { listDivisionMapping, saveDivisionMapping } from './divisionMapping.service.js';

export async function getDivisionMapping(req, res) {
  res.json(await listDivisionMapping());
}

export async function changeDivisionMapping(req, res) {
  res.json({ ok: true, mapped: await saveDivisionMapping(req.body, userNameOf(req)) });
}
