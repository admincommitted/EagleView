import cron from 'node-cron';
import { runValidityAlerts } from '../modules/settings/validity-alerts/validityAlerts.service.js';

// 9:15 in the morning, Indian time, then every hour till 19:15: a line added at noon, or a morning on which the server
// was off, is still told the same day. A reminder that went out is not sent again.
const HOURLY_IN_OFFICE_HOURS = '15 9-19 * * *';

/** Validity Alerts (Settings > Validity Alerts): the bell and the mail for dates about to end. */
export function startValidityAlertsJob(app) {
  cron.schedule(HOURLY_IN_OFFICE_HOURS, async () => {
    try {
      const { rung = [], mailed = [], failed = [] } = await runValidityAlerts(app);
      if (rung.length || mailed.length) console.log(`[Validity alerts] bell: ${rung.join(', ') || '-'} | mail: ${mailed.join(', ') || '-'}`);
      if (failed.length) console.warn('[Validity alerts] not mailed:', failed.join('; '));
    } catch (error) {
      console.warn('[Validity alerts]', error.message);
    }
  }, { timezone: 'Asia/Kolkata' });
}
