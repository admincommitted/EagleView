import { openDatabaseSync } from 'expo-sqlite';
import type { DayTotals, Ping, Position } from '@/types/field';

const KEEP_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface PingRow extends Position {
  id: number;
  isSent: number;
}

const database = openDatabaseSync('pings.db');
database.execSync(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS pings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agentId TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    accuracy REAL,
    speed REAL NOT NULL,
    heading REAL,
    battery INTEGER,
    recordedAt TEXT NOT NULL,
    isSent INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS pings_waiting ON pings (agentId, isSent, id);
`);

const toPing = ({ isSent, ...row }: PingRow): Ping => ({ ...row, isSent: isSent === 1 });

/** Every position is written here first, so none is lost without internet or when the app is closed. */
export const pingStore = {
  add: async (agentId: string, position: Position) => {
    await database.runAsync(
      `INSERT INTO pings (agentId, lat, lng, accuracy, speed, heading, battery, recordedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      agentId,
      position.lat,
      position.lng,
      position.accuracy,
      position.speed,
      position.heading,
      position.battery,
      position.recordedAt,
    );
  },
  /** the oldest ones that still have to go to the office */
  waiting: async (agentId: string, limit: number) => {
    const rows = await database.getAllAsync<PingRow>(
      'SELECT * FROM pings WHERE agentId = ? AND isSent = 0 ORDER BY id LIMIT ?',
      agentId,
      limit,
    );
    return rows.map(toPing);
  },
  markSent: async (agentId: string, lastId: number) => {
    await database.runAsync(
      'UPDATE pings SET isSent = 1 WHERE agentId = ? AND isSent = 0 AND id <= ?',
      agentId,
      lastId,
    );
  },
  /** sent = since the given time; waiting = all, also of the days before */
  totals: async (agentId: string, since: Date): Promise<DayTotals> => {
    const row = await database.getFirstAsync<{ sent: number | null; waiting: number | null }>(
      'SELECT SUM(isSent = 1 AND recordedAt >= ?) AS sent, SUM(isSent = 0) AS waiting FROM pings WHERE agentId = ?',
      since.toISOString(),
      agentId,
    );
    return { sent: row?.sent ?? 0, waiting: row?.waiting ?? 0 };
  },
  /** the newest first */
  since: async (agentId: string, since: Date) => {
    const rows = await database.getAllAsync<PingRow>(
      'SELECT * FROM pings WHERE agentId = ? AND recordedAt >= ? ORDER BY recordedAt DESC',
      agentId,
      since.toISOString(),
    );
    return rows.map(toPing);
  },
  removeOld: async () => {
    await database.runAsync(
      'DELETE FROM pings WHERE recordedAt < ?',
      new Date(Date.now() - KEEP_DAYS_MS).toISOString(),
    );
  },
};
