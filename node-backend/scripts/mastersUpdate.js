// Brings the customs masters up to date with what CBIC, DGFT and iCAFFE have (scripts/data/mastersUpdate.json).
//
//   node scripts/mastersUpdate.js           what is old, missing or wrong in the masters - reads only
//   node scripts/mastersUpdate.js --apply   shows the same list, asks for YES, and makes the changes
//
// What it looks at: anti-dumping and countervailing duty, drawback, RoDTEP, the unit of each tariff line, tariff
// values, two IGST lines, the serials missing in three customs exemption notifications, drawback codes / airlines
// that are there twice, the notifications, serials and RSP details iCAFFE has and the masters do not
// (scripts/data/notificationLines.json), the rates of the trade agreements (scripts/data/tradeAgreementRates.json), and
// the tariff codes that have left the customs tariff (marked old: kept for old jobs, not offered on new ones).
// A line that has ended is never deleted: it is marked "not active", so old jobs keep what they have. Two kinds of rows
// are taken out. One is the extra copy of a notification line that was loaded two or three times: the copy that says the
// most stays, copies that disagree are all left, and every removed row is kept whole in the log. The other is the old
// table of a trade agreement when a new one takes its place: its lines are first written to
// node-backend\logs\trade-agreement-lines-before-<time>.json, and nothing is changed if that file cannot be made.
// All changes go in together - if one is refused, none is kept. Running it again is safe: it only does what is still left to do.
// The database is the one of node-backend\.env (DB_NAME) - take a backup first (BACKUP_EDI_DB.bat).
// The full list, with the old value of every changed row, is kept in node-backend\logs\masters-update-<time>.json.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { QueryTypes } from 'sequelize';
import { BACKEND_ROOT, env } from '../src/config/env.js';
import { sequelize } from '../src/config/database.js';
import TariffHeader from '../src/models/TariffHeader.js';
import { ensureColumns } from '../src/utils/db/ensureColumns.js';
import { planAll } from './mastersUpdatePlan.js';

const DATA_FILE = path.join(BACKEND_ROOT, 'scripts', 'data', 'mastersUpdate.json');
const NOTIFICATIONS_FILE = path.join(BACKEND_ROOT, 'scripts', 'data', 'notificationLines.json');
const AGREEMENTS_FILE = path.join(BACKEND_ROOT, 'scripts', 'data', 'tradeAgreementRates.json');
const database = `${(env.database && env.database.name) || 'the database'} on ${(env.database && env.database.host) || 'this server'}`;
const IDS_PER_STATEMENT = 500;
const ROWS_PER_INSERT = 400; // SQL Server takes at most 1,000 rows in one INSERT
const SAMPLES_SHOWN = 6;

const say = (line = '') => console.log(line);
const select = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

/**
 * The tariff lines with their "old code" mark. A database from before the mark has no such column yet: every line
 * then counts as not marked, and nothing is added to the table while this only reads.
 */
async function readTariffLines(read) {
  try {
    return await read('SELECT id, hsnCode, uqc, isActive FROM TariffHeaders');
  } catch (error) {
    if (!/invalid column name|no such column/i.test(`${error.message} ${error.original?.message || ''}`)) throw error;
    return read('SELECT id, hsnCode, uqc, NULL AS isActive FROM TariffHeaders');
  }
}

/** The rows the plan needs, table by table. A table the database does not have yet comes back as null and is left out. */
async function readMasters(notifications, agreements) {
  const read = async (sql, replacements) => {
    try {
      return await select(sql, replacements);
    } catch (error) {
      if (/invalid object name|no such table/i.test(`${error.message} ${error.original?.message || ''}`)) return null;
      throw error;
    }
  };
  return {
    antiDumping: await read('SELECT * FROM AddDutyRates'),
    countervailing: await read('SELECT id, notifNo, itemSlNo, cth FROM CvdDutyRates'),
    allHeaders: await read('SELECT id, type, notifNo, isActive FROM DutyNotifHeaders'),
    notifCountries: await read('SELECT notifNo, countryCode, isActive FROM NotifCountryRows'),
    agreementLines: await read(
      `SELECT d.* FROM DutyNotifDetails d JOIN DutyNotifHeaders h ON h.id = d.headerId
        WHERE h.type = 'CUSTOM' AND h.notifNo IN (?) ORDER BY d.id`,
      [agreements.notifications.map((one) => one.notifNo)],
    ),
    // the master has 200,000+ serial lines: only those of the serials in question are read
    allLines: await read('SELECT id, headerId, serialNo, tariffHead FROM DutyNotifDetails WHERE serialNo IN (?)', [
      [...new Set(notifications.notificationLines.flatMap((one) => one.lines.map(([serialNo]) => serialNo)))],
    ]),
    // every copy of a serial + heading that one notification has more than once (the lines there once are left out;
    // two empty headings count as the same heading)
    repeatedLines: await read(
      `SELECT x.* FROM (
         SELECT d.*, h.type AS headerType, h.notifNo AS headerNotifNo,
                COUNT(*) OVER (PARTITION BY d.headerId, d.serialNo, d.tariffHead, d.specificSeries) AS copies
           FROM DutyNotifDetails d JOIN DutyNotifHeaders h ON h.id = d.headerId
       ) x WHERE x.copies > 1`,
    ),
    rsp: await read('SELECT id, cethCode, notificationNo, serialNo, abatementRate FROM RspAbatements'),
    airlines: await read('SELECT * FROM Airlines'),
    drawback: await read('SELECT * FROM Drawbacks'),
    rodtep: await read('SELECT * FROM Rodteps'),
    tariffHeaders: await readTariffLines(read),
    exportPolicies: await read('SELECT id, tariffItem, uqc FROM ExportPolicies'),
    tariffValues: await read('SELECT * FROM TariffValueRates'),
    igstHeaders: await read("SELECT id, notifNo FROM DutyNotifHeaders WHERE type = 'IGST'"),
    igstLines: await read(
      "SELECT d.id, d.headerId, d.serialNo, d.tariffHead FROM DutyNotifDetails d JOIN DutyNotifHeaders h ON h.id = d.headerId WHERE h.type = 'IGST' AND d.tariffHead IN ('40121990', '12119013')",
    ),
    customHeaders: await read(
      "SELECT id, notifNo FROM DutyNotifHeaders WHERE type = 'CUSTOM' AND notifNo IN ('011/2018', '025/2002', '057/2017')",
    ),
    customLines: await read(
      "SELECT d.id, d.headerId, d.serialNo, d.tariffHead FROM DutyNotifDetails d JOIN DutyNotifHeaders h ON h.id = d.headerId WHERE h.type = 'CUSTOM' AND h.notifNo IN ('011/2018', '025/2002', '057/2017')",
    ),
  };
}

function sayPlan(plan) {
  for (const section of plan) {
    say(`${section.title}`);
    if (section.skipped) say(`  left out: ${section.skipped}`);
    else if (!section.groups.length) say('  up to date');
    for (const group of section.groups) {
      say(`  ${String(group.changes.length).padStart(5)}  ${group.title}`);
      for (const change of group.changes.slice(0, SAMPLES_SHOWN)) say(`           ${change.label}`);
      if (group.changes.length > SAMPLES_SHOWN)
        say(`           ... and ${group.changes.length - SAMPLES_SHOWN} more (all in the log)`);
    }
    say();
  }
}

function askYes(question) {
  return new Promise((resolve) => {
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    let answer = '';
    prompt.question(question, (typed) => {
      answer = typed;
      prompt.close();
    });
    // a window closed without an answer counts as no
    prompt.on('close', () => resolve(answer.trim().toUpperCase() === 'YES'));
  });
}

// the same text the rest of EagleView writes in these columns; it fits a text column and a date-time column alike
const nowText = () => `${new Date().toISOString().replace('T', ' ').replace('Z', '')} +00:00`;

/** Writes the plan. Rows that get the same new values go in one UPDATE. */
export async function applyPlan(plan) {
  const stamp = nowText();
  const everyChange = plan.flatMap((section) => section.groups.flatMap((group) => group.changes));
  const tables = everyChange.filter((one) => one.newLines);
  const changes = everyChange.filter((one) => !one.newLines);
  if (tables.length) keepOldLines(tables);
  // the "old code" mark is a new column of the tariff lines: a database that has not been started on this version yet
  // gets it now (the column only, nothing else of the table changes)
  if (changes.some((change) => change.table === 'TariffHeaders' && 'isActive' in change.values))
    await ensureColumns(TariffHeader);
  const updates = new Map();
  for (const change of changes.filter((one) => one.id && !one.remove)) {
    const key = JSON.stringify([change.table, change.values]);
    if (!updates.has(key)) updates.set(key, { ...change, ids: [] });
    updates.get(key).ids.push(change.id);
  }
  await sequelize.transaction(async (transaction) => {
    for (const { table, values, ids } of updates.values()) {
      const names = Object.keys(values);
      for (let from = 0; from < ids.length; from += IDS_PER_STATEMENT) {
        await sequelize.query(
          `UPDATE ${table} SET ${names.map((name) => `${name} = ?`).join(', ')}, updatedAt = ? WHERE id IN (?)`,
          { replacements: [...Object.values(values), stamp, ids.slice(from, from + IDS_PER_STATEMENT)], transaction },
        );
      }
    }
    // headers come before their lines in the plan, so a line of a new notification finds its header here
    for (const { table, values, header } of changes.filter((one) => !one.id)) {
      if (header) {
        const [made] = await sequelize.query('SELECT id FROM DutyNotifHeaders WHERE type = ? AND notifNo = ?', {
          replacements: [header.type, header.notifNo],
          type: QueryTypes.SELECT,
          transaction,
        });
        values.headerId = made.id;
      }
      const row = { ...values, createdAt: stamp, updatedAt: stamp };
      await sequelize.query(
        `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row)
          .map(() => '?')
          .join(', ')})`,
        { replacements: Object.values(row), transaction },
      );
    }
    for (const { headerId, oldLines, newLines } of tables) {
      const oldIds = oldLines.map((line) => line.id);
      for (let from = 0; from < oldIds.length; from += IDS_PER_STATEMENT) {
        await sequelize.query('DELETE FROM DutyNotifDetails WHERE id IN (?)', {
          replacements: [oldIds.slice(from, from + IDS_PER_STATEMENT)],
          transaction,
        });
      }
      for (let from = 0; from < newLines.length; from += ROWS_PER_INSERT) {
        const rows = newLines
          .slice(from, from + ROWS_PER_INSERT)
          .map((line) => ({ ...line, headerId, createdAt: stamp, updatedAt: stamp }));
        await sequelize.query(
          `INSERT INTO DutyNotifDetails (${Object.keys(rows[0]).join(', ')}) VALUES ${rows.map(() => '(?)').join(', ')}`,
          { replacements: rows.map((row) => Object.values(row)), transaction },
        );
      }
    }
    // last: the extra copies of a notification line (the plan marks them "remove"; apart from the old tables above nothing else is ever deleted)
    const removed = new Map();
    for (const { table, id } of changes.filter((one) => one.id && one.remove)) {
      if (!removed.has(table)) removed.set(table, []);
      removed.get(table).push(id);
    }
    for (const [table, ids] of removed) {
      for (let from = 0; from < ids.length; from += IDS_PER_STATEMENT) {
        await sequelize.query(`DELETE FROM ${table} WHERE id IN (?)`, {
          replacements: [ids.slice(from, from + IDS_PER_STATEMENT)],
          transaction,
        });
      }
    }
  });
  return everyChange.length;
}

/** The lines a new table takes the place of, kept whole in a file of their own. No file, no change. */
function keepOldLines(tables) {
  const file = path.join(
    BACKEND_ROOT,
    'logs',
    `trade-agreement-lines-before-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(tables.map(({ label, oldLines }) => ({ label, oldLines }))));
  say(`Old lines kept in: ${file}`);
}

// the lines of a whole table are in their own file and in the data: the log only says how many there were
const shortLines = (name, value) => (name === 'oldLines' || name === 'newLines' ? `${value.length} line(s)` : value);

function writeLog(result) {
  const file = path.join(BACKEND_ROOT, 'logs', `masters-update-${result.startedAt.replace(/[:.]/g, '-')}.json`);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(result, shortLines, 1));
    say(`Full list: ${file}`);
  } catch (error) {
    say(`(the list could not be written to ${file}: ${error.message})`);
  }
}

const countOf = (plan) =>
  plan.reduce((sum, section) => sum + section.groups.reduce((all, group) => all + group.changes.length, 0), 0);

async function main() {
  const wantsToApply = process.argv.includes('--apply');
  const result = {
    ok: true,
    startedAt: new Date().toISOString(),
    database,
    mode: wantsToApply ? 'apply' : 'check',
    applied: 0,
  };
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const notifications = JSON.parse(fs.readFileSync(NOTIFICATIONS_FILE, 'utf8'));
    const agreements = JSON.parse(fs.readFileSync(AGREEMENTS_FILE, 'utf8'));
    await sequelize.authenticate();
    say(`Customs masters of ${database}, held against the lists of ${data.asOn}`);
    say();
    const plan = planAll(await readMasters(notifications, agreements), data, notifications, agreements);
    result.plan = plan;
    sayPlan(plan);
    const total = countOf(plan);
    if (!total) say('Nothing to change: the masters are up to date.');
    else if (!wantsToApply)
      say(
        `${total} change(s) to make. Nothing was changed now. To make them: MASTERS_APPLY.bat (take a backup first).`,
      );
    else if (!(await askYes(`Type YES and press Enter to make these ${total} change(s) in ${database}: `))) {
      say('Not done - the masters are as they were.');
      result.note = 'not confirmed';
    } else {
      result.applied = await applyPlan(plan);
      const left = planAll(await readMasters(notifications, agreements), data, notifications, agreements);
      say(`DONE: ${result.applied} change(s) made. Still to do: ${countOf(left)}.`);
      say('Restart the backend, then open the masters again to see them.');
    }
  } catch (error) {
    result.ok = false;
    result.error = (error.original && error.original.message) || error.message;
    say(`NOT DONE: ${result.error}`);
    say('Nothing was changed.');
  } finally {
    await sequelize.close().catch(() => {});
  }
  result.finishedAt = new Date().toISOString();
  writeLog(result);
  process.exitCode = result.ok ? 0 : 1;
}

// run only when started as a script
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(BACKEND_ROOT, 'scripts', 'mastersUpdate.js'))
  main();
