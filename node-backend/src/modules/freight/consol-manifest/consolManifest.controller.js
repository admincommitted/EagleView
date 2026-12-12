import { fyWhere, scope, where as branchWhereOf } from '../../../utils/awb/awbBranch.js';
import { userNameOf } from '../awb/shared/awbNumbers.js';
import * as consolManifestService from './consolManifest.service.js';

/** Who asks, and for which branch: the branch picked in the top bar limits what is listed and opened. */
const contextOf = async (req) => ({ user: userNameOf(req.user), branchWhere: await branchWhereOf(req) });

export async function listManifests(req, res) {
  const context = { branchWhere: await branchWhereOf(req), yearWhere: await fyWhere(req) };
  res.json(await consolManifestService.listManifests(req.query, context));
}

export async function newManifestDefaults(req, res) {
  res.json(await consolManifestService.newManifestDefaults(await contextOf(req)));
}

export async function housesFromDockets(req, res) {
  res.json(await consolManifestService.housesFromDockets(req.query.mawbNo));
}

export function checkOnScreen(req, res) {
  res.json(consolManifestService.checkOnScreen(req.body || {}));
}

export async function getManifest(req, res) {
  res.json(await consolManifestService.getManifest(req.params.id, await contextOf(req)));
}

export async function createManifest(req, res) {
  const context = { user: userNameOf(req.user), branchId: (await scope(req)).saveId };
  res.status(201).json(await consolManifestService.createManifest(req.body || {}, context));
}

export async function updateManifest(req, res) {
  res.json(await consolManifestService.updateManifest(req.params.id, req.body || {}, await contextOf(req)));
}

export async function removeManifest(req, res) {
  res.json(await consolManifestService.removeManifest(req.params.id, await contextOf(req)));
}

export async function makeFile(req, res) {
  res.json(await consolManifestService.makeFile(req.params.id, req.body || {}, await contextOf(req)));
}

export async function downloadFiling(req, res) {
  res.json(await consolManifestService.downloadFiling(req.params.filingId, await contextOf(req)));
}

export async function readReply(req, res) {
  res.json(await consolManifestService.readReply(req.params.filingId, req.body || {}, await contextOf(req)));
}

export async function writeIgmToDockets(req, res) {
  res.json(await consolManifestService.writeIgmToDockets(req.params.id, req.body || {}, await contextOf(req)));
}
