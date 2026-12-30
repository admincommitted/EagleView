import { openDatabaseSync } from 'expo-sqlite';
import type { DayEvent } from '@/types/field';

const KEEP_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const database = openDatabaseSync('daylog.db');
database.execSync(`
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agentId TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    place TEXT NOT NULL,
    at TEXT NOT NULL
  );
`);

/** What the field boy did: his duties and tasks. The server keeps only the present task, so the phone keeps the list. */
export const dayLog = {
  add: async (agentId: string, { kind, title, place, at }: Omit<DayEvent, 'id'>) => {
    await database.runAsync(
      'INSERT INTO events (agentId, kind, title, place, at) VALUES (?, ?, ?, ?, ?)',
      agentId,
      kind,
      title,
      place,
      at,
    );
    await database.runAsync('DELETE FROM events WHERE at < ?', new Date(Date.now() - KEEP_DAYS_MS).toISOString());
  },
  /** the oldest first */
  since: (agentId: string, since: Date) =>
    database.getAllAsync<DayEvent>(
      'SELECT id, kind, title, place, at FROM events WHERE agentId = ? AND at >= ? ORDER BY at, id',
      agentId,
      since.toISOString(),
    ),
};
