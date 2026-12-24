import { start as startCustomsWatch } from '../utils/customs/cbicCustomsWatch.js';

/**
 * New customs / trade notifications: in the bell, and mailed with the PDF (Settings > Email > Customs and trade updates).
 * cbicCustomsWatch sets its own timing: first check 2 minutes after start, then every 10 minutes per source.
 */
export function startCustomsWatchJob(app) {
  startCustomsWatch(app);
}
