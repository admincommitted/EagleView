// Daily backup of the EagleView MS SQL database while the backend keeps running.
// SQL Server writes a full backup (.bak) itself - a consistent copy even while users work - checks it
// (RESTORE VERIFYONLY ... WITH CHECKSUM), the copy is compressed and only the newest backups are kept.
//
//   node scripts/backupDatabase.js           -> EDI_AUTOMATION_BACKUPS\db next to the project folder
//   set EDI_BACKUP_DIR=E:\Backups\EDI        -> another folder (another disk / NAS is better than the same disk)
//   set EDI_BACKUP_COPY_DIR=G:\My Drive\EDI_DB -> also copy each backup there (e.g. a Google Drive folder)
//   set EDI_BACKUP_KEEP=7                    -> how many backups to keep in each folder (default 7)
//
// Run it ON the PC where SQL Server runs: SQL Server itself writes the .bak file, as its own Windows account
// (NT Service\MSSQLSERVER). That account needs "Modify" rights on the backup folder (folder > Properties > Security).
// Windows Task Scheduler runs it once a day (SQL Server Express has no SQL Agent for this).
//
// Restore (in SSMS, backend stopped):
//   RESTORE DATABASE [EagleView] FROM DISK = N'D:\...\edi_db_YYYYMMDD_HHMM.bak' WITH REPLACE;
//   (a .bak.gz is unzipped with 7-Zip first)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Sequelize, QueryTypes } from 'sequelize';
import { BACKEND_ROOT, env } from '../src/config/env.js';

const BACKUP_DIR = path.resolve(process.env.EDI_BACKUP_DIR || path.join(BACKEND_ROOT, '..', '..', 'EDI_AUTOMATION_BACKUPS', 'db'));
const COPY_DIR = process.env.EDI_BACKUP_COPY_DIR || '';
const BACKUPS_TO_KEEP = Math.max(1, parseInt(process.env.EDI_BACKUP_KEEP || '7', 10) || 7);
const LOG_FILE = path.join(BACKEND_ROOT, 'logs', 'db_backup.log');
const BACKUP_FILE_NAME = /^edi_db_\d{8}_\d{4}\.bak(\.gz)?$/;
const EXPRESS_ENGINE_EDITION = 4; // SQL Server Express cannot compress backups itself

const twoDigits = (number) => String(number).padStart(2, '0');
const megabytes = (bytes) => `${(bytes / 1048576).toFixed(0)} MB`;

function timestamp(date = new Date()) {
  return `${date.getFullYear()}${twoDigits(date.getMonth() + 1)}${twoDigits(date.getDate())}_${twoDigits(date.getHours())}${twoDigits(date.getMinutes())}`;
}

function log(message) {
  const line = `${new Date().toLocaleString('en-IN')}  ${message}`;
  console.log(line);
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.appendFileSync(LOG_FILE, `${line}\r\n`);
  } catch {
    // the log file is optional
  }
}

// its own connection without a time limit: a backup of a few GB takes minutes
function connect() {
  const { name, user, password, host, port, encrypt, instanceName } = env.database;
  return new Sequelize(name, user, password, {
    host,
    port: instanceName ? undefined : port,
    dialect: 'mssql',
    logging: false,
    dialectOptions: { options: { encrypt, trustServerCertificate: true, instanceName, requestTimeout: 0 } },
  });
}

const sqlText = (text) => "N'" + String(text).replace(/'/g, "''") + "'";

function removeOldBackups(dir) {
  const backups = fs.readdirSync(dir).filter((name) => BACKUP_FILE_NAME.test(name)).sort().reverse();
  for (const name of backups.slice(BACKUPS_TO_KEEP)) {
    const file = path.join(dir, name);
    try {
      fs.unlinkSync(file);
      log(`Removed old backup ${file}`);
    } catch (error) {
      log(`Could not remove ${name}: ${error.message}`);
    }
  }
}

async function compress(backupFile) {
  const archiveFile = `${backupFile}.gz`;
  await pipeline(fs.createReadStream(backupFile), zlib.createGzip({ level: 6 }), fs.createWriteStream(archiveFile));
  fs.unlinkSync(backupFile);
  return archiveFile;
}

function copyToSecondFolder(file) {
  if (!COPY_DIR) return;
  try {
    fs.mkdirSync(COPY_DIR, { recursive: true });
    const copy = path.join(COPY_DIR, path.basename(file));
    fs.copyFileSync(file, copy);
    log(`Copied to ${copy}`);
    removeOldBackups(COPY_DIR);
  } catch (error) {
    log(`COPY FAILED to ${COPY_DIR}: ${error.message}`);
    process.exitCode = 2;
  }
}

async function backupDatabase() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const sequelize = connect();
  try {
    const [server] = await sequelize.query(
      "SELECT DB_NAME() AS dbName, CAST(SERVERPROPERTY('EngineEdition') AS INT) AS engineEdition",
      { type: QueryTypes.SELECT },
    );
    const backupFile = path.join(BACKUP_DIR, `edi_db_${timestamp()}.bak`);
    const compression = server.engineEdition === EXPRESS_ENGINE_EDITION ? '' : ', COMPRESSION';
    log(`Backup started: ${server.dbName} -> ${backupFile}`);
    const startedAt = Date.now();

    await sequelize.query(
      `BACKUP DATABASE [${server.dbName.replace(/]/g, ']]')}] TO DISK = ${sqlText(backupFile)} WITH INIT, CHECKSUM${compression}, NAME = ${sqlText('EagleView daily backup')}`,
    );
    // CHECKSUM above already checks every page while writing; the full read-back check needs the server role
    // dbcreator, which the app login does not have - then it is skipped
    let check = 'read-back check ok';
    try {
      await sequelize.query(`RESTORE VERIFYONLY FROM DISK = ${sqlText(backupFile)} WITH CHECKSUM`);
    } catch (error) {
      const inner = error.original?.errors || error.parent?.errors || [];
      if (!inner.some((item) => /permission denied/i.test(item.message))) throw error;
      check = 'page checksums ok, read-back check skipped (login has no dbcreator role)';
    }

    let finalFile = backupFile;
    if (!compression && fs.existsSync(backupFile)) finalFile = await compress(backupFile);
    const size = fs.existsSync(finalFile) ? megabytes(fs.statSync(finalFile).size) : 'size unknown';
    log(`Backup OK in ${Math.round((Date.now() - startedAt) / 1000)} s: ${finalFile} (${size}, ${check})`);
    if (fs.existsSync(BACKUP_DIR)) removeOldBackups(BACKUP_DIR);
    copyToSecondFolder(finalFile);
  } finally {
    await sequelize.close();
  }
}

backupDatabase().catch((error) => {
  const inner = error.original?.errors || error.parent?.errors;
  const message = (inner && inner.map((item) => item.message).join(' | ')) || error.original?.message || error.message;
  const hint = /Operating system error 5|Access is denied/i.test(message)
    ? ` - give the SQL Server account (NT Service\\MSSQLSERVER) "Modify" rights on ${BACKUP_DIR}`
    : '';
  log(`BACKUP FAILED: ${message}${hint}`);
  process.exit(1);
});
