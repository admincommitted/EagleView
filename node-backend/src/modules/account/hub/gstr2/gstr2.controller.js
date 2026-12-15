import { userNameOf } from '../shared/hubHttp.js';
import { compareGstr2, gstr2Uploads, removeGstr2Upload, uploadGstr2 } from './gstr2.service.js';

export async function getComparison(req, res) {
  res.json(await compareGstr2(req.query));
}

export async function getUploads(req, res) {
  res.json(await gstr2Uploads());
}

export async function uploadFile(req, res) {
  res.json(await uploadGstr2(req.file, userNameOf(req)));
}

export async function removeUpload(req, res) {
  await removeGstr2Upload(req.query);
  res.json({ success: true });
}
