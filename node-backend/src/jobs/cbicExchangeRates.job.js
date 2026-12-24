import { startAutoSync } from '../utils/customs/cbicExchangeRates.js';

/**
 * CBIC customs exchange rates from ICEGATE into the rate history and the Currency master, every day at the times of
 * Settings > Exchange Rates. Off with the "Read every day" tick of that page (setting cbic_exrate_auto = 0).
 */
export function startExchangeRateSyncJob(app) {
  startAutoSync(app);
}
