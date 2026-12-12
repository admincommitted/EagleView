import { fyWhere, scope, where as branchWhereOf } from '../../../utils/awb/awbBranch.js';
import { userNameOf } from '../awb/shared/awbNumbers.js';
import * as csnService from './csn.service.js';

/** Who asks, and for which branch: the branch picked in the top bar limits what is listed and opened. */
const contextOf = async (req) => ({ user: userNameOf(req.user), branchWhere: await branchWhereOf(req) });

export async function listJobs(req, res) {
  const context = { branchWhere: await branchWhereOf(req), yearWhere: await fyWhere(req) };
  res.json(await csnService.listJobs(req.query, context));
}

export async function newJobDefaults(req, res) {
  res.json(await csnService.newJobDefaults(await contextOf(req)));
}

export async function blsFromDockets(req, res) {
  res.json(await csnService.blsFromDockets(req.query));
}

export function checkOnScreen(req, res) {
  res.json(csnService.checkOnScreen(req.body || {}));
}

export async function getJob(req, res) {
  res.json(await csnService.getJob(req.params.id, await contextOf(req)));
}

export async function createJob(req, res) {
  const context = { user: userNameOf(req.user), branchId: (await scope(req)).saveId };
  res.status(201).json(await csnService.createJob(req.body || {}, context));
}

export async function updateJob(req, res) {
  res.json(await csnService.updateJob(req.params.id, req.body || {}, await contextOf(req)));
}

export async function removeJob(req, res) {
  res.json(await csnService.removeJob(req.params.id, await contextOf(req)));
}

export async function makeFile(req, res) {
  res.json(await csnService.makeFile(req.params.id, req.body || {}, await contextOf(req)));
}

export async function downloadFiling(req, res) {
  res.json(await csnService.downloadFiling(req.params.filingId, await contextOf(req)));
}

export async function readReply(req, res) {
  res.json(await csnService.readReply(req.params.filingId, req.body || {}, await contextOf(req)));
}

export async function markAccepted(req, res) {
  res.json(await csnService.markAccepted(req.params.id, req.body || {}, await contextOf(req)));
}

export async function signFiling(req, res) {
  res.json(await csnService.signFiling(req.params.filingId, req.body || {}, await contextOf(req)));
}

export async function sendFiling(req, res) {
  res.json(await csnService.sendFiling(req.params.filingId, req.body || {}, await contextOf(req)));
}

export async function fetchReply(req, res) {
  res.json(await csnService.fetchReply(req.params.filingId, await contextOf(req)));
}
