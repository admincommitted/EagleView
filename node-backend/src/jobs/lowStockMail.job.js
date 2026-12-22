import cron from 'node-cron';
import { sendLowStockMail } from '../modules/purchase/consumables/lowStockMail.service.js';

// 9:25 in the morning, Indian time: the consumables to order (does nothing while the mail is switched off)
const DAILY_AT = '25 9 * * *';

export function startLowStockMailJob() {
  cron.schedule(DAILY_AT, async () => {
    try {
      const result = await sendLowStockMail();
      if (result.sent) console.log(`[Low stock mail] ${result.sent} item(s) mailed to ${result.to}`);
    } catch (error) {
      console.warn('[Low stock mail]', error.message);
    }
  }, { timezone: 'Asia/Kolkata' });
}
