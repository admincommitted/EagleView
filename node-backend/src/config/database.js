import { DataTypes, Op, QueryTypes, Sequelize } from 'sequelize';
import tedious from 'tedious';
import { env } from './env.js';

// MS SQL Server (node-backend/.env: DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, DB_ENCRYPT, DB_INSTANCE_NAME).
// Several users work at once, so the pool keeps more connections than the old single-file SQLite one did.
const POOL = { max: 25, min: 0, acquire: 60000, idle: 10000 };
// the account reports add up the whole voucher history: give them longer than tedious' 15 s default
const REQUEST_TIMEOUT_MS = 120000;
// Set on every new connection (the cause of the "backend hangs until restart"):
// - XACT_ABORT ON: when a statement in a transaction fails or is stopped (time-out), SQL Server rolls the whole
//   transaction back at once. Without it the transaction stayed open, the connection went back to the pool still
//   holding its locks, and every later read of those rows waited - until the backend was restarted.
// - LOCK_TIMEOUT 30 s: a read that waits for another transaction's lock stops with an error after 30 s instead of
//   holding its connection for the full 2-minute request time-out (many such waits used up the whole pool).
const SESSION_SETTINGS_SQL = 'SET XACT_ABORT ON; SET LOCK_TIMEOUT 30000;';

const { name, user, password, host, encrypt, instanceName, port } = env.database;

export const sequelize = new Sequelize(name, user, password, {
  host,
  port: instanceName ? undefined : port,
  dialect: 'mssql',
  logging: false,
  dialectOptions: {
    options: { encrypt, trustServerCertificate: true, instanceName, requestTimeout: REQUEST_TIMEOUT_MS },
  },
  pool: POOL,
});

sequelize.addHook(
  'afterConnect',
  (connection) =>
    new Promise((resolve, reject) => {
      connection.execSqlBatch(
        new tedious.Request(SESSION_SETTINGS_SQL, (error) => (error ? reject(error) : resolve())),
      );
    }),
);

// The code was written for SQLite, where a raw SELECT gave every date back as the text that was stored:
// '2026-11-30' for a date-only column and '2026-11-30 10:20:30.123 +00:00' for a date-time one (Sequelize's format).
// MS SQL gives JavaScript Date objects instead, so raw SELECT rows are turned back into that same text here
// (and true / false of a BIT column back into 1 / 0).
// (Model reads - findAll / findOne - are left alone: Sequelize itself turns their dates into the right values.)
const twoDigits = (number) => String(number).padStart(2, '0');

function sqliteDateText(date) {
  if (Number.isNaN(date.getTime())) return null;
  const day = `${date.getUTCFullYear()}-${twoDigits(date.getUTCMonth() + 1)}-${twoDigits(date.getUTCDate())}`;
  const isMidnight =
    date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
  if (isMidnight) return day;
  const time = `${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())}:${twoDigits(date.getUTCSeconds())}`;
  return `${day} ${time}.${String(date.getUTCMilliseconds()).padStart(3, '0')} +00:00`;
}

// a BIT column comes back as true / false; SQLite gave 1 / 0, and the code compares with 1 / 0
function datesAsText(rows) {
  if (!Array.isArray(rows)) return rows;
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    for (const key of Object.keys(row)) {
      const value = row[key];
      if (value instanceof Date) row[key] = sqliteDateText(value);
      else if (value === true) row[key] = 1;
      else if (value === false) row[key] = 0;
    }
  }
  return rows;
}

const originalQuery = sequelize.query.bind(sequelize);
sequelize.query = async function queryWithTextDates(sql, options) {
  const result = await originalQuery(sql, options);
  if (!options || options.model) return result;
  if (options.type === QueryTypes.SELECT) return datesAsText(result);
  if (options.type === undefined || options.type === QueryTypes.RAW) {
    if (Array.isArray(result) && Array.isArray(result[0])) datesAsText(result[0]);
  }
  return result;
};

/** Nothing to tune on MS SQL at startup (SQLite needed its PRAGMAs here). Kept so the startup order stays the same. */
export async function applyDatabaseSettings() {
  await sequelize.authenticate();
  console.log(`MS SQL connected: ${host}${instanceName ? '\\' + instanceName : ''} / ${name}`);
}

export { DataTypes, Op };
