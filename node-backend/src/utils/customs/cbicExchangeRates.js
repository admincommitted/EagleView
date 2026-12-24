// CBIC customs exchange rates from ICEGATE 2.0 (ERAM).
// CBIC publishes the customs exchange rates (22 currencies, import and export) on ICEGATE on the evening of the 1st and
// 3rd Thursday, effective from the next midnight. ICEGATE 2.0 serves them from two public JSON endpoints (no login,
// no captcha):
//   POST https://foservices.icegate.gov.in/cbu/icegateapi/getnotdetails      {}                -> [{ notificationNumber: "29/2026", notPublishDate: "15-10-2026" }, ...]
//   POST https://foservices.icegate.gov.in/cbu/icegateapi/igexratepublishnot {"notNum":"29/2026"} -> { notificationNumber, notPublishDate: "16-10-2026" (the EFFECTIVE date),
//        status: 1, error: null, currencyDetail: [{ currencyCode: "EUR", currencyDesc: "EURO", units: "1.0", cbicImport: 108.55, cbicExport: 104.85 }, ...] }
// Rates are rupees per `units` of the currency (JPY / KRW per 100).
//
// A notification is published the evening BEFORE it comes into force, so every notification read from ICEGATE is kept
// with its effective date in CurrencyRateHistory, and the master gets only the one IN FORCE TODAY (India), switched by
// a 10-minute check from the history (no network) - so the new rates come in at midnight. A BE takes the rate in force
// on its job date (GET /api/masters/currencies/in-force?date=, used by the Invoices tab and the BE builder).
import { Op, sequelize } from '../../config/database.js';
import { AppSetting, Currency, CurrencyRateHistory } from '../../models/index.js';
import { audienceOf, claimAlert, ringBell } from '../common/alertAudience.js';
import { rateChangesReady, rateSnapshot, recordRateChange } from './currencyRateChanges.js';
import { DEFAULT_TIMES, cleanTimes, isDue, nextSlot } from './exchangeRateSchedule.js';

const BASE = process.env.ICEGATE_FO_URL || 'https://foservices.icegate.gov.in';
const HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US',
  channel: 'browser',
  Origin: BASE,
  Referer: BASE + '/',
};
const TIMEOUT = 20000;
const IST_OFFSET_MS = 330 * 60000;
const RATE_EPSILON = 1e-9;
const NOTIFICATION_SETTING_KEY = 'cbic_exrate_notn';
const AUTO_SETTING_KEY = 'cbic_exrate_auto';
const READ_SETTING_KEY = 'cbic_exrate_read';
// ICEGATE is read every day: two days without an answer means a new notification may have been missed
const READ_TOO_OLD_MS = 2 * 24 * 60 * 60 * 1000;
const TIMES_SETTING_KEY = 'cbic_exrate_times';
const LOG_SETTING_KEY = 'cbic_exrate_log';
const RUNS_KEPT = 30;
const FIVE_MINUTES_MS = 5 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;
const FIRST_SYNC_DELAY_MS = 60 * 1000;
const HISTORY_NOTIFICATIONS_TO_READ = 8;

async function post(path, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT);
  let res;
  try {
    res = await fetch(`${BASE}/${path}`, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify(body || {}),
      signal: controller.signal,
    });
  } catch (e) {
    throw new Error(
      e.name === 'AbortError'
        ? `ICEGATE did not answer within ${TIMEOUT / 1000} s`
        : `ICEGATE not reachable: ${e.message}`,
    );
  } finally {
    clearTimeout(timeout);
  }
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (!res.ok) throw new Error(`ICEGATE answered HTTP ${res.status}${data && data.message ? ': ' + data.message : ''}`);
  if (data === null) throw new Error('ICEGATE answered something that is not JSON (' + text.slice(0, 80) + ')');
  return data;
}

// "16-10-2026" -> "2026-10-16"
const dmyToIso = (s) => {
  const m = /^(\d{2})-(\d{2})-(\d{4})/.exec(String(s || '').trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};

// [{ number: "29/2026", published: "2026-10-15" }, ...] newest first
async function listNotifications() {
  const list = await post('cbu/icegateapi/getnotdetails', {});
  return (Array.isArray(list) ? list : [])
    .map((n) => ({ number: String(n.notificationNumber || ''), published: dmyToIso(n.notPublishDate) }))
    .filter((n) => n.number && n.published)
    .sort((a, b) => b.published.localeCompare(a.published));
}

// rates of one notification: { number, effective: "2026-10-16", rates: [{ code, name, units, importRate, exportRate }] }
async function getNotification(number) {
  const data = await post('cbu/icegateapi/igexratepublishnot', { notNum: number });
  if (!data || !Array.isArray(data.currencyDetail) || !data.currencyDetail.length) {
    throw new Error(`ICEGATE has no rates for notification ${number}${data && data.error ? ': ' + data.error : ''}`);
  }
  return {
    number: String(data.notificationNumber || number),
    effective: dmyToIso(data.notPublishDate),
    rates: data.currencyDetail
      .map((c) => ({
        code: String(c.currencyCode || '').toUpperCase(),
        name: String(c.currencyDesc || '').trim(),
        units: Number(c.units) || 1,
        importRate: Number(c.cbicImport),
        exportRate: Number(c.cbicExport),
      }))
      .filter((r) => /^[A-Z]{3}$/.test(r.code) && r.importRate > 0 && r.exportRate > 0),
  };
}

// today in India, 'YYYY-MM-DD', whatever the zone of the machine (toISOString() is the UTC day: yesterday before 5:30 am)
const todayIST = () => new Date(Date.now() + IST_OFFSET_MS).toISOString().slice(0, 10);
const labelOf = (number) => `CBIC ${number}`;
const perUnit = (rate, units) => +(rate / units).toFixed(6);

// the newest notification PUBLISHED on or before a date (ICEGATE's list has only the publish date; the effective date,
// normally the next day, comes with the notification itself)
async function notificationFor(isoDate) {
  const on = isoDate || todayIST();
  const list = await listNotifications();
  const hit = list.find((n) => n.published <= on);
  if (!hit) throw new Error(`No CBIC exchange-rate notification on or before ${on}`);
  return hit;
}

// write a notification's rates into the Currency master. Rates per ONE unit (the screens and the BE builder work per
// unit; JPY / KRW are per 100 on ICEGATE). Returns what was done.
async function applyToMaster(notn, { createMissing = true, user = 'System' } = {}) {
  const label = labelOf(notn.number);
  const effectiveDate = notn.effective ? new Date(notn.effective + 'T00:00:00') : null;
  let updated = 0,
    created = 0,
    unchanged = 0;
  await rateChangesReady();
  for (const rate of notn.rates) {
    const importRate = perUnit(rate.importRate, rate.units),
      exportRate = perUnit(rate.exportRate, rate.units);
    const row = await Currency.findOne({ where: { currencyCode: rate.code } });
    if (row) {
      const same =
        Math.abs((parseFloat(row.importRate) || 0) - importRate) < RATE_EPSILON &&
        Math.abs((parseFloat(row.exportRate) || 0) - exportRate) < RATE_EPSILON &&
        String(row.notificationNo || '') === label;
      if (same) {
        unchanged++;
        continue;
      }
      const before = rateSnapshot(row);
      await sequelize.transaction(async (transaction) => {
        await row.update(
          {
            importRate,
            exportRate,
            standard: true,
            effectiveDate,
            notificationNo: label,
            ...(row.currencyName ? {} : { currencyName: rate.name }),
          },
          { transaction },
        );
        await recordRateChange({ before, after: rateSnapshot(row), action: 'CBIC', by: user }, transaction);
      });
      updated++;
    } else if (createMissing) {
      await sequelize.transaction(async (transaction) => {
        const made = await Currency.create(
          {
            currencyCode: rate.code,
            currencyName: rate.name || rate.code,
            importRate,
            exportRate,
            standard: true,
            effectiveDate,
            notificationNo: label,
          },
          { transaction },
        );
        await recordRateChange({ before: null, after: rateSnapshot(made), action: 'CBIC', by: user }, transaction);
      });
      created++;
    }
  }
  const [setting] = await AppSetting.findOrCreate({
    where: { key: NOTIFICATION_SETTING_KEY },
    defaults: {
      key: NOTIFICATION_SETTING_KEY,
      value: '',
      group: 'icegate',
      label: 'CBIC exchange-rate notification in the Currency master',
    },
  });
  await setting.update({
    value: JSON.stringify({
      number: notn.number,
      effective: notn.effective,
      syncedAt: new Date().toISOString(),
      by: user,
      currencies: notn.rates.length,
    }),
  });
  return {
    notification: notn.number,
    effective: notn.effective,
    currencies: notn.rates.length,
    updated,
    created,
    unchanged,
  };
}

// ---- history ----
let historyTableReady = null;
const ensureHist = () =>
  (historyTableReady =
    historyTableReady ||
    CurrencyRateHistory.sync().catch((e) => {
      historyTableReady = null;
      throw e;
    }));

// keep one notification's rates (per 1 unit) in the history; returns { added, changed }
async function storeNotification(notn, source = 'ICEGATE') {
  await ensureHist();
  if (!notn || !notn.number || !/^\d{4}-\d{2}-\d{2}$/.test(String(notn.effective || '')))
    return { added: 0, changed: 0 };
  const label = labelOf(notn.number);
  let added = 0,
    changed = 0;
  for (const rate of notn.rates || []) {
    const units = Number(rate.units) || 1;
    const importRate = perUnit(rate.importRate, units),
      exportRate = perUnit(rate.exportRate, units);
    const row = await CurrencyRateHistory.findOne({ where: { currencyCode: rate.code, notificationNo: label } });
    if (!row) {
      await CurrencyRateHistory.create({
        currencyCode: rate.code,
        currencyName: rate.name || rate.code,
        units,
        importRate,
        exportRate,
        effectiveDate: notn.effective,
        notificationNo: label,
        source,
      });
      added++;
    } else if (
      Math.abs(Number(row.importRate) - importRate) > RATE_EPSILON ||
      Math.abs(Number(row.exportRate) - exportRate) > RATE_EPSILON ||
      row.effectiveDate !== notn.effective
    ) {
      await row.update({ importRate, exportRate, effectiveDate: notn.effective, units });
      changed++;
    }
  }
  return { added, changed };
}

// read from ICEGATE the newest `latest` notifications that are not in the history yet
async function refreshHistory({ latest = HISTORY_NOTIFICATIONS_TO_READ } = {}) {
  await ensureHist();
  const list = await listNotifications();
  const storedRows = await CurrencyRateHistory.findAll({
    attributes: ['notificationNo'],
    group: ['notificationNo'],
    raw: true,
  });
  const stored = new Set(storedRows.map((r) => r.notificationNo));
  const fetched = [];
  for (const [index, n] of list.slice(0, latest).entries()) {
    // the newest one is read every time: CBIC can correct its rates under the same number
    if (index > 0 && stored.has(labelOf(n.number))) continue;
    const notn = await getNotification(n.number);
    const result = await storeNotification(notn);
    if (result.added || result.changed) fetched.push(`${notn.number} (effective ${notn.effective})`);
  }
  return { fetched, listed: list.length };
}

// the notifications in the history, newest effective date first: [{ label, number, effective, count }]
async function historyNotifications() {
  await ensureHist();
  const rows = await CurrencyRateHistory.findAll({ attributes: ['notificationNo', 'effectiveDate'], raw: true });
  const countByKey = new Map();
  for (const r of rows) {
    const key = r.notificationNo + '|' + r.effectiveDate;
    countByKey.set(key, (countByKey.get(key) || 0) + 1);
  }
  return [...countByKey.entries()]
    .map(([key, count]) => {
      const [label, effective] = key.split('|');
      return { label, number: label.replace(/^CBIC\s*/, ''), effective, count };
    })
    .sort(
      (a, b) => b.effective.localeCompare(a.effective) || b.label.localeCompare(a.label, undefined, { numeric: true }),
    );
}

const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));

// the notification in force on a date (default today, India) / the next one after it
async function notificationInForce(date) {
  const on = isDay(date) ? date : todayIST();
  return (await historyNotifications()).find((n) => n.effective <= on) || null;
}
async function nextNotification(date) {
  const on = isDay(date) ? date : todayIST();
  const later = (await historyNotifications()).filter((n) => n.effective > on);
  return later.length ? later[later.length - 1] : null;
}

// rates in force on a date: per currency the history row with the newest effective date on or before it
async function ratesInForce(date) {
  await ensureHist();
  const on = isDay(date) ? date : todayIST();
  const rows = await CurrencyRateHistory.findAll({
    where: { effectiveDate: { [Op.lte]: on } },
    order: [
      ['effectiveDate', 'DESC'],
      ['id', 'DESC'],
    ],
    raw: true,
  });
  const byCode = new Map();
  for (const r of rows) if (!byCode.has(r.currencyCode)) byCode.set(r.currencyCode, r);
  return { date: on, rates: [...byCode.values()] };
}

// all history rows of some currencies, newest effective date first: Map code -> rows
async function historyOf(codes) {
  await ensureHist();
  const list = [
    ...new Set(
      (codes || [])
        .map((c) =>
          String(c || '')
            .trim()
            .toUpperCase(),
        )
        .filter(Boolean),
    ),
  ];
  if (!list.length) return new Map();
  const rows = await CurrencyRateHistory.findAll({
    where: { currencyCode: { [Op.in]: list } },
    order: [
      ['effectiveDate', 'DESC'],
      ['id', 'DESC'],
    ],
    raw: true,
  });
  const byCode = new Map();
  for (const r of rows) {
    if (!byCode.has(r.currencyCode)) byCode.set(r.currencyCode, []);
    byCode.get(r.currencyCode).push(r);
  }
  return byCode;
}

// every rate kept in the history, newest effective date first; code = one currency only
async function allHistory(code) {
  await ensureHist();
  return CurrencyRateHistory.findAll({
    where: code ? { currencyCode: code } : {},
    order: [
      ['effectiveDate', 'DESC'],
      ['currencyCode', 'ASC'],
    ],
    raw: true,
  });
}

// put the notification in force today into the master, when it is not the one there already (force: always).
// No network: works from the history, so it can run often and switch the rates at midnight.
async function promote({ force = false, user = 'Auto' } = {}) {
  const inForce = await notificationInForce(todayIST());
  if (!inForce) return { skipped: true, message: 'No CBIC rates in the history yet' };
  const last = await lastSync();
  if (!force && last && last.number === inForce.number) {
    return {
      skipped: true,
      notification: inForce.number,
      effective: inForce.effective,
      message: `Currency master already has CBIC notification ${inForce.number}`,
    };
  }
  const rows = await CurrencyRateHistory.findAll({ where: { notificationNo: inForce.label }, raw: true });
  const notn = {
    number: inForce.number,
    effective: inForce.effective,
    rates: rows.map((r) => ({
      code: r.currencyCode,
      name: r.currencyName,
      units: 1,
      importRate: Number(r.importRate),
      exportRate: Number(r.exportRate),
    })),
  };
  return applyToMaster(notn, { user });
}

async function lastSync() {
  const row = await AppSetting.findOne({ where: { key: NOTIFICATION_SETTING_KEY } }).catch(() => null);
  if (!row || !row.value) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

/** When ICEGATE last answered with its list of notifications, and why the last try failed ('' when it did not). */
async function lastRead() {
  const row = await AppSetting.findOne({ where: { key: READ_SETTING_KEY } }).catch(() => null);
  let saved = {};
  try {
    saved = JSON.parse((row && row.value) || '{}') || {};
  } catch {
    /* unreadable: as if never read */
  }
  const okAt = saved.okAt || null;
  return {
    okAt,
    triedAt: saved.triedAt || null,
    error: saved.error || '',
    // the rates "in force" come from what was read before: with an old read a newer notification can be missing
    tooOld: !okAt || Date.now() - new Date(okAt).getTime() > READ_TOO_OLD_MS,
  };
}

async function rememberRead(error) {
  try {
    const before = await lastRead();
    const now = new Date().toISOString();
    const [setting] = await AppSetting.findOrCreate({
      where: { key: READ_SETTING_KEY },
      defaults: {
        key: READ_SETTING_KEY,
        value: '',
        group: 'icegate',
        label: 'Last reading of the CBIC exchange rates from ICEGATE',
      },
    });
    await setting.update({
      value: JSON.stringify({ okAt: error ? before.okAt : now, triedAt: now, error: error || '' }),
    });
  } catch (problem) {
    console.warn('[CBIC rates] last read not saved:', problem.message);
  }
}

async function settingJson(key, fallback) {
  const row = await AppSetting.findOne({ where: { key } }).catch(() => null);
  try {
    return JSON.parse((row && row.value) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

async function saveSettingJson(key, label, value) {
  const [setting] = await AppSetting.findOrCreate({
    where: { key },
    defaults: { key, value: '', group: 'icegate', label },
  });
  await setting.update({ value: JSON.stringify(value) });
}

/** The times of the day ICEGATE is read, as ['07:00', '19:00']. */
async function scheduleTimes() {
  const saved = cleanTimes(await settingJson(TIMES_SETTING_KEY, []));
  return saved.length ? saved : DEFAULT_TIMES;
}
const saveScheduleTimes = (times) =>
  saveSettingJson(TIMES_SETTING_KEY, 'Times of the daily CBIC exchange-rate reading', cleanTimes(times));

/** The last runs, newest first: { at, by, ok, error, notification, effective, fetched, updated, created }. */
const syncRuns = () => settingJson(LOG_SETTING_KEY, []);

async function noteRun(run) {
  try {
    const runs = await syncRuns();
    await saveSettingJson(
      LOG_SETTING_KEY,
      'Last readings of the CBIC exchange rates',
      [run, ...runs].slice(0, RUNS_KEPT),
    );
  } catch (problem) {
    console.warn('[CBIC rates] run not noted:', problem.message);
  }
}

/** The next moment ICEGATE is read, as ISO text. */
async function nextRun() {
  return new Date(nextSlot(await scheduleTimes(), Date.now())).toISOString();
}

async function autoEnabled() {
  const row = await AppSetting.findOne({ where: { key: AUTO_SETTING_KEY } }).catch(() => null);
  return !row || String(row.value) !== '0'; // on unless switched off
}

// read the new notifications from ICEGATE into the history, then put the one in force today into the master;
// `force` re-applies it even when it is the one already in the master. ICEGATE not reachable: the history is used.
async function syncNow({ force = false, user = 'System' } = {}) {
  const run = { at: new Date().toISOString(), by: user };
  try {
    const result = await readAndApply({ force, user });
    await noteRun({
      ...run,
      ok: !result.refreshError,
      error: result.refreshError || '',
      notification: result.notification,
      effective: result.effective,
      fetched: (result.refreshed && result.refreshed.fetched) || [],
      updated: result.updated || 0,
      created: result.created || 0,
    });
    return result;
  } catch (error) {
    await noteRun({ ...run, ok: false, error: error.message });
    throw error;
  }
}

async function readAndApply({ force, user }) {
  let refreshed = null,
    refreshError = null;
  try {
    refreshed = await refreshHistory();
  } catch (e) {
    refreshError = e.message;
  }
  await rememberRead(refreshError);
  if (!(await historyNotifications()).length)
    throw new Error(refreshError || 'No CBIC exchange-rate notification found');
  const result = await promote({ force, user });
  const next = await nextNotification();
  return { ...result, refreshed, refreshError, next };
}

async function runScheduledSync(app) {
  try {
    if (!(await autoEnabled())) return;
    const [times, read] = await Promise.all([scheduleTimes(), lastRead()]);
    if (!isDue({ times, now: Date.now(), okAt: read.okAt, triedAt: read.triedAt })) return;
    // force: the rates in force are written again even when the notification is not new, so a CBIC currency that was
    // put on the market rate or typed over is back on the notified rate every day
    const r = await syncNow({ force: true, user: 'Auto' });
    if (r.refreshed && r.refreshed.fetched && r.refreshed.fetched.length)
      console.log(`[CBIC rates] history: ${r.refreshed.fetched.join(', ')}`);
    if (r.updated || r.created)
      console.log(
        `[CBIC rates] Currency master updated to notification ${r.notification} (effective ${r.effective}): ${r.updated} updated, ${r.created} new`,
      );
    if (r.refreshError) console.warn('[CBIC rates] ICEGATE:', r.refreshError, '- the history was used');
  } catch (e) {
    console.warn('[CBIC rates] daily sync:', e.message);
  }
  await tellAdminsWhenOld(app).catch((e) => console.warn('[CBIC rates] alert:', e.message));
}

// two days without a reading: the admins are told in the bell, once a day, till it goes through
async function tellAdminsWhenOld(app) {
  const read = await lastRead();
  if (!read.tooOld || !read.triedAt) return;
  const key = `cbic-rates-old:${todayIST()}`;
  if (!(await claimAlert(key))) return;
  const users = await audienceOf({ groups: ['ADMIN'] });
  await ringBell(app, users, {
    title: 'Exchange rates not read from ICEGATE',
    message: `The CBIC exchange rates could not be read ${read.okAt ? `since ${read.okAt.slice(0, 10)}` : 'yet'}: ${read.error || 'no answer'}. A newer notification can be in force.`,
    type: 'WARNING',
    sentBy: 'SYSTEM',
    linkOf: () => '/settings?tab=exchangerate',
  });
}

async function runPromoteCheck() {
  try {
    if (!(await autoEnabled())) return;
    const r = await promote({ user: 'Auto' });
    if (!r.skipped)
      console.log(
        `[CBIC rates] notification ${r.notification} came into force (${r.effective}): Currency master updated, ${r.updated} updated, ${r.created} new`,
      );
  } catch (e) {
    console.warn('[CBIC rates] promote:', e.message);
  }
}

// Read at the times of Settings > Exchange Rates. A tick every 5 minutes looks whether a reading is due, so a server that
// was off at that time reads as soon as it is up, and a failed reading is tried again. The switch to a notification that
// has come into force is checked every 10 minutes from the history (so it happens at midnight).
let syncTimer = null,
  promoteTimer = null,
  startedAt = null;
function startAutoSync(app) {
  startedAt = new Date().toISOString();
  const tick = () => runScheduledSync(app);
  setTimeout(tick, FIRST_SYNC_DELAY_MS);
  syncTimer = setInterval(tick, FIVE_MINUTES_MS);
  promoteTimer = setInterval(runPromoteCheck, TEN_MINUTES_MS);
  if (promoteTimer.unref) promoteTimer.unref();
  return syncTimer;
}

/** Since when the timers run in this backend; null when its background jobs are off (DISABLE_JOBS=1). */
const autoSyncStartedAt = () => startedAt;

export {
  listNotifications,
  getNotification,
  notificationFor,
  syncNow,
  lastSync,
  lastRead,
  autoEnabled,
  scheduleTimes,
  saveScheduleTimes,
  syncRuns,
  nextRun,
  autoSyncStartedAt,
  startAutoSync,
  BASE,
  todayIST,
  storeNotification,
  historyNotifications,
  notificationInForce,
  nextNotification,
  ratesInForce,
  historyOf,
  allHistory,
  promote,
};
