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
