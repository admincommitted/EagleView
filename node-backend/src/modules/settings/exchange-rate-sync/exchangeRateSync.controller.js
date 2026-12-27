import * as exchangeRateSyncService from './exchangeRateSync.service.js';

const userNameOf = (req) => (req.user && (req.user.username || req.user.name)) || 'Admin';

export async function status(req, res) {
  res.json(await exchangeRateSyncService.syncStatus());
}

export async function notice(req, res) {
  res.json(await exchangeRateSyncService.loginNotice());
}

export async function save(req, res) {
  res.json(await exchangeRateSyncService.saveSchedule(req.body || {}));
}

export async function runNow(req, res) {
  res.json(await exchangeRateSyncService.runNow(userNameOf(req)));
}
