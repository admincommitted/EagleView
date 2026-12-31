import path from 'node:path';
import dotenv from 'dotenv';

export const BACKEND_ROOT = path.resolve(import.meta.dirname, '..', '..');

dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

const MIN_JWT_SECRET_LENGTH = 16;

const readJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      '[Auth] JWT_SECRET is missing or too short in node-backend/.env. Server will not start without it.',
    );
  }
  return secret;
};

/** Settings read from node-backend/.env (and the process environment). */
export const env = Object.freeze({
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: readJwtSecret(),
  jobsDisabled: process.env.DISABLE_JOBS === '1',
  // MS SQL Server only (the old SQLite file is read only by scripts/copySqliteToMssql.js)
  database: Object.freeze({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 1433,
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    encrypt: process.env.DB_ENCRYPT === 'true',
    instanceName: process.env.DB_INSTANCE_NAME || undefined,
  }),
});

export const UPLOADS_DIR = path.join(BACKEND_ROOT, 'uploads');
export const PUBLIC_DIR = path.join(BACKEND_ROOT, 'public');
export const ASSETS_DIR = path.join(BACKEND_ROOT, 'assets');
export const TARIFF_LOOKUP_DIR = path.join(BACKEND_ROOT, '_tariff_load');
export const LOGS_DIR = path.join(BACKEND_ROOT, 'logs');
// the project's own logs folder: PM2's logs and one overview file a day (utils/daily-log)
export const DAILY_LOG_DIR = path.join(BACKEND_ROOT, '..', 'logs');
