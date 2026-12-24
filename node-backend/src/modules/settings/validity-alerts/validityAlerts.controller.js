import * as validityService from './validityAlerts.service.js';

const userNameOf = (req) => (req.user && (req.user.username || req.user.email)) || 'user';

export const list = async (req, res) => res.json(await validityService.validityAlerts());
export const recipients = async (req, res) => res.json(await validityService.recipientChoices());
export const add = async (req, res) => res.json(await validityService.addLine(req.body, userNameOf(req)));
export const update = async (req, res) => res.json(await validityService.updateLine(req.params.id, req.body, userNameOf(req)));
export const remove = async (req, res) => res.json(await validityService.removeLine(req.params.id));
export const saveMail = async (req, res) => res.json(await validityService.saveMailSettings(req.body));
export const runNow = async (req, res) => res.json(await validityService.runValidityAlerts(req.app, userNameOf(req)));
export const test = async (req, res) => res.json(await validityService.sendTest(req.app, { id: Number(req.user.id), role: req.user.role }));
