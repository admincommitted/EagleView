import { clearImportTracking, importLiveTracking } from './importDashboard.service.js';

/** After a call that changes import jobs has been answered, the next dashboard reads its figures again. */
export function clearImportTrackingOnWrite(req, res, next) {
  if (req.method !== 'GET') res.on('finish', clearImportTracking);
  next();
}

export async function liveTracking(req, res) {
  res.json(await importLiveTracking());
}
