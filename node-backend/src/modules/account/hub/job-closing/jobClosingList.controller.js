import { userNameOf } from '../shared/hubHttp.js';
import { closeJobs, openJobs, searchJobs } from './jobClosingList.service.js';

export async function search(req, res) {
  res.json(await searchJobs(req.query));
}

export async function close(req, res) {
  res.json(await closeJobs(req.body, userNameOf(req)));
}

export async function open(req, res) {
  res.json(await openJobs(req.body, userNameOf(req)));
}
