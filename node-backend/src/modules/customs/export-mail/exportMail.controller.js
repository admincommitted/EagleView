import {
  accessOf,
  listMails,
  mailboxes,
  readMail,
  removeMailbox,
  saveAccess,
  savedMailboxes,
  saveMailbox,
  testMailbox,
} from './exportMail.service.js';

export async function mailboxList(req, res) {
  res.json(await mailboxes(req.user));
}

export async function mailList(req, res) {
  const { mailboxId, days, fresh } = req.query;
  res.json(await listMails({ mailboxId, days, fresh: fresh === '1' }, req.user));
}

export async function settingsList(req, res) {
  res.json(await savedMailboxes());
}

export async function settingsSave(req, res) {
  res.json(await saveMailbox(req.body));
}

export async function settingsRemove(req, res) {
  res.json(await removeMailbox(req.params.id));
}

export async function settingsTest(req, res) {
  res.json(await testMailbox(req.params.id));
}

export async function accessRead(req, res) {
  res.json(await accessOf(req.query.userId));
}

export async function accessSave(req, res) {
  res.json(await saveAccess(req.body || {}));
}

export async function mailRead(req, res) {
  const { mailboxId, uid, others, replies } = req.query;
  res.json(await readMail({ mailboxId, uid, others, replies }, req.user));
}
