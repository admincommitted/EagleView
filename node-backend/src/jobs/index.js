import { env } from '../config/env.js';
import { getAuthToken, getIcegateConfig } from '../modules/icegate/filing/filing.service.js';
import { pollFsuOnce } from '../utils/awb/FsuService.js';
import { autoCheck as checkCustomsUpdates } from '../utils/customs/cbicCustomsWatch.js';
import { runAutoSync as syncExchangeRates, runPromoteCheck as promoteExchangeRates } from '../utils/customs/cbicExchangeRates.js';
import { pollPendingAnswers } from '../utils/customs/icegateAck.js';
import { addCronJob } from './cron.js';
import { checkFinalDocMails } from './emailListener.job.js';
import { markSilentAgentsOffline } from './offlineAgents.job.js';
import { startWhatsappSchedulerJob } from './whatsappScheduler.job.js';

export { prepareDatabase } from './prepareDatabase.js';
export { restartEmailListeners, runEmailListener } from './emailListener.job.js';
export { cronJobStatus } from './cron.js';

const ONE_MINUTE_MS = 60 * 1000;

/**
 * Every timed job of the backend, in one list (cron times, India time). Each runs through jobs/cron.js: never two
 * runs of one job at once, a failure logged once. All are off with DISABLE_JOBS=1 (a copy of the backend that must
 * not poll ICEGATE / Descartes, send mail or WhatsApp).
 */
const CRON_JOBS = (app) => [
  // field agents whose phone sent nothing for 5 minutes: alert the office, mark them Offline
  { name: 'field-agents-offline', schedule: '*/2 * * * *', run: () => markSilentAgentsOffline(app) },
  // LEO copy / first copy / gate pass PDFs mailed by ICEGATE (IMAP of the ICEGATE profiles)
  { name: 'icegate-mail-documents', schedule: '*/2 * * * *', run: checkFinalDocMails, firstRunAfterMs: ONE_MINUTE_MS },
  // air cargo status (FSU) from the Descartes SFTP - Descartes allows one download per 5 minutes
  { name: 'fsu-status', schedule: '*/5 * * * *', run: pollFsuOnce },
  // ICEGATE answers of BEs / Shipping Bills filed through the API in the last 3 days
  { name: 'icegate-acknowledgements', schedule: '*/10 * * * *', run: () => pollPendingAnswers({ getIcegateConfig, getAuthToken }) },
  // new CBIC notifications / circulars mailed with the PDF (Settings > Email; each source has its own due time)
  { name: 'cbic-customs-updates', schedule: '*/10 * * * *', run: checkCustomsUpdates },
  // CBIC exchange rates from ICEGATE into the Currency master (rates change on the 1st / 3rd Thursday)
  { name: 'cbic-exchange-rates', schedule: '0 */6 * * *', run: syncExchangeRates, firstRunAfterMs: ONE_MINUTE_MS },
  // a rate notification that has come into force (so the switch happens at midnight)
  { name: 'cbic-exchange-rates-switch', schedule: '*/10 * * * *', run: promoteExchangeRates },
];

/** Starts the background jobs. Call once, after the server listens. */
export function startBackgroundJobs({ app }) {
  if (env.jobsDisabled) {
    console.log('[Jobs] off (DISABLE_JOBS=1)');
    return;
  }
  const jobs = CRON_JOBS(app);
  for (const job of jobs) addCronJob(job);
  // the daily WhatsApp batch has its own time from Settings > WhatsApp (node-cron inside WhatsappScheduler)
  startWhatsappSchedulerJob();
  console.log(`[Jobs] ${jobs.length} cron jobs started: ${jobs.map((job) => `${job.name} (${job.schedule})`).join(', ')}`);
}
