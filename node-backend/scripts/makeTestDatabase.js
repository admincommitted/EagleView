// Makes a test copy of the EagleView database on the same SQL Server, so new tables and columns can be tried there
// before they reach the live database.
//
//   node scripts/makeTestDatabase.js              -> copies the database of node-backend\.env (DB_NAME) to EagleView_Test
//   node scripts/makeTestDatabase.js MyTestName   -> another name for the copy (letters, digits and _ only)
//
// How: SQL Server writes a COPY_ONLY backup of the live database (users can keep working, and the daily backup chain is
// not disturbed) and restores it under the new name. The live database is only read. Nothing is dropped or replaced:
// when a database with the test name is already there, the script says so and stops.
// The result is also written to node-backend\logs\make-test-db.json.
import fs from 'node:fs';
import path from 'node:path';
import { Sequelize, QueryTypes } from 'sequelize';
import { BACKEND_ROOT, env } from '../src/config/env.js';

const DEFAULT_TEST_NAME = 'EagleView_Test';
const EXPRESS_ENGINE_EDITION = 4; // SQL Server Express cannot compress a backup
// room the disk must have: the backup file and the restored copy, each about as big as the live database
const COPIES_OF_SPACE_NEEDED = 2.2;
const LOG_FILE = path.join(BACKEND_ROOT, 'logs', 'make-test-db.json');

const megabytes = (bytes) => `${Math.round(bytes / 1048576).toLocaleString('en-IN')} MB`;
const bracketed = (name) => '[' + String(name).replace(/]/g, ']]') + ']';
const quoted = (text) => "N'" + String(text).replace(/'/g, "''") + "'";
const joinPath = (folder, file) => String(folder).replace(/[\\/]+$/, '') + '\\' + file;
const folderOf = (file) => String(file).replace(/[\\/][^\\/]*$/, '');

/** The name of the copy: the first argument or EagleView_Test; never the live name. */
export function testNameOf(argument, liveName) {
  const name = String(argument || DEFAULT_TEST_NAME).trim();
  if (!/^[A-Za-z][A-Za-z0-9_]{2,60}$/.test(name))
    throw new Error('The test database name can have letters, digits and _ only');
  if (name.toLowerCase() === String(liveName || '').toLowerCase())
    throw new Error('The test database cannot have the name of the live one');
  return name;
}

/** Where each file of the copy goes: the server's own data and log folders, named after the copy. */
export function filesOfCopy(sourceFiles, testName, dataFolder, logFolder) {
  let dataFiles = 0;
  let logFiles = 0;
  return sourceFiles.map((file) => {
    const isLog = file.type_desc === 'LOG';
    const number = isLog ? (logFiles += 1) : (dataFiles += 1);
    const suffix = number > 1 ? '_' + number : '';
    const fileName = isLog ? `${testName}_log${suffix}.ldf` : `${testName}${suffix}.${number > 1 ? 'ndf' : 'mdf'}`;
    return { logicalName: file.name, target: joinPath(isLog ? logFolder : dataFolder, fileName) };
  });
}

export const backupSql = (liveName, backupFile, canCompress) =>
  `BACKUP DATABASE ${bracketed(liveName)} TO DISK = ${quoted(backupFile)} WITH COPY_ONLY, INIT, CHECKSUM${canCompress ? ', COMPRESSION' : ''}`;

export const restoreSql = (testName, backupFile, files) =>
  `RESTORE DATABASE ${bracketed(testName)} FROM DISK = ${quoted(backupFile)} WITH ${files
    .map((file) => `MOVE ${quoted(file.logicalName)} TO ${quoted(file.target)}`)
    .join(', ')}, CHECKSUM, RECOVERY`;

// its own connection, on the server's master database and without a time limit: a copy of a few GB takes minutes
function connect() {
  const { user, password, host, port, encrypt, instanceName } = env.database;
  return new Sequelize('master', user, password, {
    host,
    port: instanceName ? undefined : port,
    dialect: 'mssql',
    logging: false,
    dialectOptions: { options: { encrypt, trustServerCertificate: true, instanceName, requestTimeout: 0 } },
    pool: { max: 1, min: 0, acquire: 60000, idle: 10000 },
  });
}

function writeLog(result) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.writeFileSync(LOG_FILE, JSON.stringify(result, null, 2));
  } catch {
    // the log file is optional
  }
}

async function makeTestDatabase(server, liveName, testName) {
  const select = (sql, replacements = []) => server.query(sql, { replacements, type: QueryTypes.SELECT });
  const say = (text) => console.log(new Date().toLocaleTimeString('en-IN') + '  ' + text);

  const [found] = await select('SELECT DB_ID(?) liveId, DB_ID(?) testId', [liveName, testName]);
  if (found.liveId === null) throw new Error(`The live database ${liveName} is not on this server`);
  if (found.testId !== null)
    return { status: 'already there', note: `${testName} is already on the server - nothing was changed` };

  const sourceFiles = await select(
    'SELECT name, type_desc, physical_name, CAST(size AS BIGINT) * 8192 bytes FROM sys.master_files WHERE database_id = DB_ID(?) ORDER BY file_id',
    [liveName],
  );
  const liveBytes = sourceFiles.reduce((sum, file) => sum + Number(file.bytes), 0);
  const [folders] = await select(
    "SELECT CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS NVARCHAR(400)) backupFolder, CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS NVARCHAR(400)) dataFolder, CAST(SERVERPROPERTY('InstanceDefaultLogPath') AS NVARCHAR(400)) logFolder, CAST(SERVERPROPERTY('EngineEdition') AS INT) edition",
  );
  const liveDataFile = sourceFiles.find((file) => file.type_desc !== 'LOG').physical_name;
  const dataFolder = folders.dataFolder || folderOf(liveDataFile);
  const logFolder = folders.logFolder || dataFolder;
  const backupFolder = folders.backupFolder || dataFolder;
  const backupFile = joinPath(backupFolder, testName + '_seed.bak');
  const files = filesOfCopy(sourceFiles, testName, dataFolder, logFolder);

  const [disk] = await select(
    'SELECT TOP 1 volume_mount_point drive, available_bytes freeBytes FROM sys.master_files f CROSS APPLY sys.dm_os_volume_stats(f.database_id, f.file_id) WHERE f.database_id = DB_ID(?) ORDER BY f.file_id',
    [liveName],
  ).catch(() => []);
  if (disk && Number(disk.freeBytes) < liveBytes * COPIES_OF_SPACE_NEEDED) {
    throw new Error(
      `Not enough room on ${disk.drive}: ${megabytes(Number(disk.freeBytes))} free, about ${megabytes(liveBytes * COPIES_OF_SPACE_NEEDED)} needed`,
    );
  }

  say(`Copying ${liveName} (${megabytes(liveBytes)}) to ${testName}. The live database is only read.`);
  say('1/3  Backup of the live database: ' + backupFile);
  await server.query(backupSql(liveName, backupFile, folders.edition !== EXPRESS_ENGINE_EDITION));
  say('2/3  Restore as ' + testName);
  await server.query(restoreSql(testName, backupFile, files));
  // a test copy needs no log backups; this keeps its log file small
  await server.query(`ALTER DATABASE ${bracketed(testName)} SET RECOVERY SIMPLE`);
  say('3/3  Check');
  const [[live], [test]] = await Promise.all([
    select(`SELECT COUNT(*) tables FROM ${bracketed(liveName)}.sys.tables`),
    select(`SELECT COUNT(*) tables FROM ${bracketed(testName)}.sys.tables`),
  ]);
  if (live.tables !== test.tables)
    throw new Error(`The copy has ${test.tables} tables, the live database ${live.tables}`);
  return {
    status: 'made',
    tables: test.tables,
    liveSize: megabytes(liveBytes),
    backupFile,
    files: files.map((file) => file.target),
  };
}

async function main() {
  const startedAt = new Date().toISOString();
  const liveName = env.database.name;
  let result;
  let server;
  try {
    const testName = testNameOf(process.argv[2], liveName);
    server = connect();
    await server.authenticate();
    result = {
      ok: true,
      server: env.database.host,
      live: liveName,
      test: testName,
      ...(await makeTestDatabase(server, liveName, testName)),
    };
  } catch (error) {
    const reason = (error.original && error.original.message) || error.message;
    result = { ok: false, server: env.database.host, live: liveName, error: reason };
  } finally {
    if (server) await server.close().catch(() => {});
  }
  result = { ...result, startedAt, finishedAt: new Date().toISOString() };
  writeLog(result);
  console.log('');
  if (!result.ok) console.log('NOT DONE: ' + result.error);
  else if (result.status === 'already there') console.log(result.note);
  else
    console.log(
      `DONE: ${result.test} is ready (${result.tables} tables). Start EagleView on it with START_EDI_TEST.bat.`,
    );
  process.exitCode = result.ok ? 0 : 1;
}

// run only when started as a script (the checks import the helpers above)
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(BACKEND_ROOT, 'scripts', 'makeTestDatabase.js'))
  main();
