import { checkpointDb, optimizeDb } from '../utils/db/dbIndexes.js';

const DB_MAINTENANCE_INTERVAL_MS = 6 * 60 * 60 * 1000;

async function runDbMaintenance() {
  await checkpointDb();
  await optimizeDb();
}

/** Database upkeep every 6 hours (on MS SQL both steps are no-ops: the server manages its log and statistics itself). */
export function startDbMaintenanceJob() {
  setInterval(runDbMaintenance, DB_MAINTENANCE_INTERVAL_MS).unref();
}
