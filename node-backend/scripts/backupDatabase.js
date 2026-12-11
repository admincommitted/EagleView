// Daily backup of the EagleView MS SQL database while the backend keeps running.
// SQL Server writes a full backup (.bak) itself - a consistent copy even while users work - checks it
// (RESTORE VERIFYONLY ... WITH CHECKSUM), the copy is compressed and only the newest backups are kept.
//
//   node scripts/backupDatabase.js           -> EDI_AUTOMATION_BACKUPS\db next to the project folder
//   set EDI_BACKUP_DIR=E:\Backups\EDI        -> another folder (another disk / NAS is better than the same disk)
//   set EDI_BACKUP_COPY_DIR=G:\My Drive\EDI_DB -> also copy each backup there (e.g. a Google Drive folder)
//   set EDI_BACKUP_KEEP=7                    -> how many backups to keep in each folder (default 7)
//   set EDI_UPLOADS_BACKUP_DIR=E:\Backups\EDI_uploads -> also copy the uploaded files (node-backend\uploads: e-Sanchit
//       PDFs, KYC papers, LEO copies, bills ...) there. They are NOT in the database, so without this they have no
//       backup at all. Only new and changed files are copied each time; a file deleted in EagleView stays in the copy.
//       Put it on ANOTHER disk / NAS / a Google Drive folder. These settings can also stand in node-backend\.env.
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
import { BACKEND_ROOT, UPLOADS_DIR, env } from '../src/config/env.js';

const BACKUP_DIR = path.resolve(process.env.EDI_BACKUP_DIR || path.join(BACKEND_ROOT, '..', '..', 'EDI_AUTOMATION_BACKUPS', 'db'));
const COPY_DIR = process.env.EDI_BACKUP_COPY_DIR || '';
const UPLOADS_BACKUP_DIR = process.env.EDI_UPLOADS_BACKUP_DIR || '';
// free space that must remain on the disk of the uploads copy after copying
const SPACE_TO_LEAVE_BYTES = 2 * 1024 * 1024 * 1024;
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

/** Every file under dir as { relative, size, mtimeMs }; a folder that cannot be read is logged and skipped. */
function filesUnder(dir, relative = '', found = []) {
  let entries = [];
  try {
    entries = fs.readdirSync(path.join(dir, relative), { withFileTypes: true });
  } catch (error) {
    log(`Uploads copy: could not read ${path.join(dir, relative)}: ${error.message}`);
    return found;
  }
  for (const entry of entries) {
    const entryPath = path.join(relative, entry.name);
    if (entry.isDirectory()) filesUnder(dir, entryPath, found);
    else if (entry.isFile()) {
      try {
        const stat = fs.statSync(path.join(dir, entryPath));
        found.push({ relative: entryPath, size: stat.size, mtimeMs: stat.mtimeMs });
      } catch {
        // removed while listing
      }
    }
  }
  return found;
}

function needsCopy(file, target) {
  try {
    const copy = fs.statSync(target);
    // 2 s: FAT / network drives keep times less exactly
    return copy.size !== file.size || Math.abs(copy.mtimeMs - file.mtimeMs) > 2000;
  } catch {
    return true;
  }
}

/**
 * The uploaded files (not in the database) copied to EDI_UPLOADS_BACKUP_DIR: new and changed files only, nothing is
 * deleted from the copy (a file deleted in EagleView stays there; a changed one is replaced). Its own result, apart from the
 * database backup: a failure here sets exit code 2 and is logged, the database backup above stays valid.
 */
function backupUploads() {
  if (!UPLOADS_BACKUP_DIR) {
    log('UPLOADS NOT BACKED UP: set EDI_UPLOADS_BACKUP_DIR (a folder on another disk) - see the top of scripts/backupDatabase.js');
    return;
  }
  const targetRoot = path.resolve(UPLOADS_BACKUP_DIR);
  const sourceRoot = path.resolve(UPLOADS_DIR);
  if (targetRoot === sourceRoot || targetRoot.startsWith(sourceRoot + path.sep)) {
    log(`UPLOADS COPY FAILED: ${targetRoot} is inside the uploads folder itself - choose another folder`);
    process.exitCode = 2;
    return;
  }
  try {
    if (!fs.existsSync(sourceRoot)) {
      log(`Uploads copy: no uploads folder at ${sourceRoot}`);
      return;
    }
    fs.mkdirSync(targetRoot, { recursive: true });
    const toCopy = filesUnder(sourceRoot).filter((file) => needsCopy(file, path.join(targetRoot, file.relative)));
    const bytes = toCopy.reduce((sum, file) => sum + file.size, 0);
    const disk = fs.statfsSync(targetRoot);
    const freeBytes = Number(disk.bavail) * Number(disk.bsize);
    if (bytes + SPACE_TO_LEAVE_BYTES > freeBytes) {
      log(`UPLOADS COPY FAILED: ${megabytes(bytes)} to copy, only ${megabytes(freeBytes)} free on ${targetRoot}`);
      process.exitCode = 2;
      return;
    }
    let failed = 0;
    for (const file of toCopy) {
      const target = path.join(targetRoot, file.relative);
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(sourceRoot, file.relative), target);
        fs.utimesSync(target, new Date(), new Date(file.mtimeMs));
      } catch (error) {
        failed += 1;
        if (failed <= 5) log(`Uploads copy: ${file.relative}: ${error.message}`);
      }
    }
    log(`Uploads copy ${failed ? 'DONE WITH ERRORS' : 'OK'}: ${toCopy.length - failed} file(s), ${megabytes(bytes)} -> ${targetRoot}${failed ? `, ${failed} NOT copied` : ''}`);
    if (failed) process.exitCode = 2;
  } catch (error) {
    log(`UPLOADS COPY FAILED: ${error.message}`);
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

backupDatabase()
  .then(backupUploads)
  .catch((error) => {
    const inner = error.original?.errors || error.parent?.errors;
    const message = (inner && inner.map((item) => item.message).join(' | ')) || error.original?.message || error.message;
    let hint = '';
    if (/Operating system error 5|Access is denied/i.test(message)) {
      hint = ` - give the SQL Server account (NT Service\\MSSQLSERVER) "Modify" rights on ${BACKUP_DIR}`;
    } else if (/Operating system error 3|cannot find the path/i.test(message)) {
      // SQL Server writes the backup file itself, on ITS computer: a folder of this PC does not exist there
      const server = env.database.host;
      hint =
        ` - SQL Server (${server}) writes the backup on the computer where IT runs, and this folder is not there.` +
        ` If SQL Server is on another computer: share a folder on that computer (e.g. \\\\${server}\\EagleViewBackups),` +
        ' give the SQL Server account "Modify" rights on it, and put EDI_BACKUP_DIR=<that shared folder> in node-backend\\.env.' +
        ' Or run this backup on that computer.';
    }
    log(`BACKUP FAILED: ${message}${hint}`);
    // the uploaded files are still copied when the database backup failed
    backupUploads();
    process.exit(1);
  });
