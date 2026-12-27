import { ApiError, BadRequestError } from '../../../core/http/index.js';
import { Currency } from '../../../models/index.js';
import * as cbicRates from '../../../utils/customs/cbicExchangeRates.js';
import { timesProblem } from '../../../utils/customs/exchangeRateSchedule.js';
import { setCbicAutoSync } from '../../master/currency/currency.service.js';

const bodyOf = (error) => ({ body: { success: false, error } });

const rateRow = (row) => ({
  code: row.currencyCode,
  name: row.currencyName,
  importRate: Number(row.importRate),
  exportRate: Number(row.exportRate),
});

/** The schedule, the last runs, and the CBIC rates as the Currency master has them now. */
export async function syncStatus() {
  const [auto, times, runs, read, inForce, next, master] = await Promise.all([
    cbicRates.autoEnabled(),
    cbicRates.scheduleTimes(),
    cbicRates.syncRuns(),
    cbicRates.lastRead(),
    cbicRates.notificationInForce(),
    cbicRates.nextNotification(),
    cbicRates.lastSync(),
  ]);
  const startedAt = cbicRates.autoSyncStartedAt();
  const label = master ? `CBIC ${master.number}` : '';
  const rows = label
    ? await Currency.findAll({ where: { notificationNo: label }, order: [['currencyCode', 'ASC']] })
    : [];
  return {
    success: true,
    auto,
    times,
    runs,
    read,
    inForce,
    next,
    master,
    rates: rows.map(rateRow),
    // the timers run only in a backend whose background jobs are on: without them no time set here does anything
    jobsOn: Boolean(startedAt),
    nextRun: auto && startedAt ? await cbicRates.nextRun() : null,
  };
}

// the currencies most of the office's invoices are in, in the order the popup lists them
const NOTICE_CURRENCIES = ['USD', 'EUR', 'GBP', 'AED', 'JPY', 'CNY', 'SGD', 'AUD', 'CAD', 'CHF'];

/**
 * What the popup after login shows: the CBIC notification whose rates are in the Currency master, since when they are
 * in force, the rates of the main currencies, and the next notification when one is already published. Open to every
 * signed-in user - it needs no right on the Exchange Rate Sync screen.
 */
export async function loginNotice() {
  const [master, next, read] = await Promise.all([
    cbicRates.lastSync(),
    cbicRates.nextNotification(),
    cbicRates.lastRead(),
  ]);
  if (!master) return { success: true, master: null, next: null, tooOld: false, rates: [] };
  const rows = await Currency.findAll({
    where: { notificationNo: `CBIC ${master.number}`, currencyCode: NOTICE_CURRENCIES },
  });
  const place = (row) => NOTICE_CURRENCIES.indexOf(row.currencyCode);
  return {
    success: true,
    master: { number: master.number, effective: master.effective, syncedAt: master.syncedAt || null },
    next: next ? { number: next.number, effective: next.effective } : null,
    // ICEGATE was not read for two days: a newer notification may be in force
    tooOld: Boolean(read && read.tooOld),
    rates: rows.sort((first, second) => place(first) - place(second)).map(rateRow),
  };
}

/** { auto, times: ['07:00', '19:00'] } */
export async function saveSchedule({ auto, times }) {
  const problem = timesProblem(times);
  if (problem) throw new BadRequestError(problem, bodyOf(problem));
  await cbicRates.saveScheduleTimes(times);
  await setCbicAutoSync(auto !== false);
  return syncStatus();
}

/** Reads ICEGATE now and puts the rates in force today into the Currency master. */
export async function runNow(user) {
  let result;
  try {
    result = await cbicRates.syncNow({ force: true, user });
  } catch (error) {
    throw new ApiError(502, error.message, bodyOf(error.message));
  }
  return { ...(await syncStatus()), result };
}
