import cron from 'node-cron';
import { sendWarrantyMail } from '../modules/purchase/assets/assetWarrantyMail.service.js';

// 9:20 in the morning, Indian time: the day's warranty alert mail (does nothing while it is switched off)
const DAILY_AT = '20 9 * * *';

export function startAssetWarrantyMailJob() {
  cron.schedule(DAILY_AT, async () => {
    try {
      const result = await sendWarrantyMail();
      if (result.sent) console.log(`[Asset warranty mail] ${result.sent} asset(s) mailed to ${result.to}`);
    } catch (error) {
      console.warn('[Asset warranty mail]', error.message);
    }
  }, { timezone: 'Asia/Kolkata' });
}
