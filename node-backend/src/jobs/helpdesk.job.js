import cron from 'node-cron';
import { sweep } from '../modules/purchase/helpdesk/helpdesk.service.js';

// every half hour: close the resolved tickets nobody answered and remind about the ones past their time. The same
// work is done when someone opens a ticket list, so a server with its background jobs off still gets it.
const EVERY_HALF_HOUR = '*/30 * * * *';

export function startHelpdeskJob(app) {
  cron.schedule(
    EVERY_HALF_HOUR,
    async () => {
      try {
        const result = await sweep(app, { force: true });
        if (result.closed || result.told)
          console.log(`[Help Desk] ${result.closed} ticket(s) closed, ${result.told} late alert(s)`);
      } catch (error) {
        console.warn('[Help Desk]', error.message);
      }
    },
    { timezone: 'Asia/Kolkata' },
  );
}
