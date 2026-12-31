// One overview file a day in the project's logs folder: logs/2026-12-31_logs.txt. It is written again every minute, so
// it can be opened at any time of the day. today_stats.json holds the same figures, for the server to go on with after
// a restart.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DAILY_LOG_DIR } from '../../config/env.js';
import { memoryNow } from '../serverHealth.js';
import { dayReport } from './dayReport.js';
import { clockOf, continueDay, dayOf, noteMemory, noteServerStart, todayStats, whenDayEnds } from './dayStats.js';

const WRITE_EVERY_MS = 60 * 1000;
const STATE_FILE = path.join(DAILY_LOG_DIR, 'today_stats.json');

async function writeDay(stats) {
  try {
    await fs.mkdir(DAILY_LOG_DIR, { recursive: true });
    await fs.writeFile(path.join(DAILY_LOG_DIR, `${stats.day}_logs.txt`), dayReport(stats, clockOf(new Date())));
  } catch (error) {
    // the file may be held open by another program: the next minute tries again
    console.warn('[Daily log] not written:', error.message);
  }
}

async function writeToday() {
  noteMemory(memoryNow().rssMb);
  const stats = todayStats();
  await writeDay(stats);
  try {
    await fs.writeFile(STATE_FILE, JSON.stringify(stats));
  } catch (error) {
    console.warn('[Daily log] figures not kept:', error.message);
  }
}

async function readEarlierToday() {
  try {
    const saved = JSON.parse(await fs.readFile(STATE_FILE, 'utf8'));
    if (saved.day === dayOf(new Date())) continueDay(saved);
  } catch {
    // the first start with this log, or an unreadable file: the day begins at zero
  }
}

/** Starts the daily log. Call once, when the server listens. */
export async function startDailyLog(startTime) {
  whenDayEnds(writeDay);
  await readEarlierToday();
  noteServerStart(startTime);
  await writeToday();
  setInterval(writeToday, WRITE_EVERY_MS).unref();
}
