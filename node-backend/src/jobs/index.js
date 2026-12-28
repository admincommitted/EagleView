import { env } from '../config/env.js';
import { startExchangeRateSyncJob } from './cbicExchangeRates.job.js';
import { startCustomsWatchJob } from './cbicCustomsWatch.job.js';
import { startDbMaintenanceJob } from './dbMaintenance.job.js';
import { runEmailListener } from './emailListener.job.js';
import { logUsersWithoutRights } from './rightsCheck.job.js';
import { startFsuPollingJob } from './fsuPolling.job.js';
import { startIcegateAckJob } from './icegateAck.job.js';
import { startOfflineAgentAlertJob } from './offlineAgents.job.js';
import { startWhatsappSchedulerJob } from './whatsappScheduler.job.js';
import { startAssetWarrantyMailJob } from './assetWarrantyMail.job.js';
import { startLowStockMailJob } from './lowStockMail.job.js';
import { startHelpdeskJob } from './helpdesk.job.js';
import { startValidityAlertsJob } from './validityAlerts.job.js';

export { prepareDatabase } from './prepareDatabase.js';
export { restartEmailListeners, runEmailListener } from './emailListener.job.js';

/**
 * Starts the timers and listeners of the backend. Call once, after the server listens.
 * The SQLite housekeeping always runs; everything else is off with DISABLE_JOBS=1 (a copy of the backend that must
 * not poll ICEGATE, send mail or WhatsApp).
 */
export function startBackgroundJobs({ app }) {
  startDbMaintenanceJob();
  logUsersWithoutRights();
  if (env.jobsDisabled) {
    console.log('[Jobs] off (DISABLE_JOBS=1)');
    return;
  }
  // each on its own: a job that cannot start must not keep the ones after it from starting
  const jobs = [
    ['offline agents', () => startOfflineAgentAlertJob(app)],
    ['airline status', startFsuPollingJob],
    ['e-mail listener', runEmailListener],
    ['WhatsApp', startWhatsappSchedulerJob],
    ['exchange rates', () => startExchangeRateSyncJob(app)],
    ['customs updates', () => startCustomsWatchJob(app)],
    ['ICEGATE replies', startIcegateAckJob],
    ['asset warranty mail', startAssetWarrantyMailJob],
    ['low stock mail', startLowStockMailJob],
    ['help desk', () => startHelpdeskJob(app)],
    ['validity alerts', () => startValidityAlertsJob(app)],
  ];
  for (const [name, start] of jobs) {
    try {
      start();
    } catch (error) {
      console.error(`[Jobs] ${name} did not start:`, error.message);
    }
  }
}
