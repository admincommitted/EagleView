// The UQC master (Masters > UQC, table Uqcs) held against the unit codes Customs and GST take
// (src/utils/customs/uqcLists.js).
//
//   node scripts/uqcMaster.js          what the master has, what it lacks, what it has beyond the lists - reads only
//   node scripts/uqcMaster.js add      shows the codes the master lacks, asks, and adds them
//
// Adding only adds: no row that is already there is changed, switched on or off, or removed. The database is the one
// of node-backend\.env (DB_NAME). The result is printed and kept in node-backend\logs\uqc-master.json.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { QueryTypes } from 'sequelize';
import { BACKEND_ROOT, env } from '../src/config/env.js';
import { sequelize } from '../src/config/database.js';
import Uqc from '../src/models/Uqc.js';
import { uqcMasterReport } from '../src/utils/customs/uqcLists.js';

const LOG_FILE = path.join(BACKEND_ROOT, 'logs', 'uqc-master.json');
const database = `${(env.database && env.database.name) || 'the database'} on ${(env.database && env.database.host) || 'this server'}`;

const readMaster = () =>
  sequelize.query('SELECT id, uqcCode, description, isActive FROM Uqcs ORDER BY uqcCode', { type: QueryTypes.SELECT });

const say = (line = '') => console.log(line);
const sayUnits = (units) => units.forEach((unit) => say(`    ${unit.code.padEnd(4)} ${unit.description}`));

function sayReport(report) {
  say(`UQC master of ${database}`);
  say(`  ${report.total} unit codes, ${report.inUse} in use`);
  say('');
  if (!report.missingCustoms.length) say('  Customs (the 36 units of a Bill of Entry / Shipping Bill): all there');
  else {
    say(
      `  Customs (the 36 units of a Bill of Entry / Shipping Bill): ${report.missingCustoms.length} not in the master`,
    );
    sayUnits(report.missingCustoms);
  }
  if (!report.missingGst.length) say('  GST (e-invoice / e-way bill / GSTR-1 units): all there');
  else {
    say(`  GST (e-invoice / e-way bill / GSTR-1 units): ${report.missingGst.length} not in the master`);
    sayUnits(report.missingGst);
  }
  if (report.switchedOff.length)
    say(`  In a list but switched off in the master (left as they are): ${report.switchedOff.join(', ')}`);
  if (report.repeated.length) say(`  More than once in the master: ${report.repeated.join(', ')}`);
  if (report.notInLists.length) {
    say(`  In the master but in neither list (left as they are): ${report.notInLists.length}`);
    say('    ' + report.notInLists.map((unit) => `${unit.code} ${unit.description}`).join(' | '));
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

/** Adds the rows in one go: all of them or, when one is refused, none. */
export async function addUnits(units) {
  await sequelize.transaction(async (transaction) => {
    for (const unit of units)
      await Uqc.create({ uqcCode: unit.code, description: unit.description, isActive: true }, { transaction });
  });
}

function writeLog(result) {
  try {
    fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true });
    fs.writeFileSync(LOG_FILE, JSON.stringify(result, null, 2));
  } catch (error) {
    say('(the result could not be written to ' + LOG_FILE + ': ' + error.message + ')');
  }
}

async function main() {
  const wantsToAdd = String(process.argv[2] || '').toLowerCase() === 'add';
  const result = {
    ok: true,
    startedAt: new Date().toISOString(),
    database,
    mode: wantsToAdd ? 'add' : 'check',
    added: [],
  };
  try {
    await sequelize.authenticate();
    const before = uqcMasterReport(await readMaster());
    result.before = before;
    sayReport(before);
    say('');
    if (!before.toAdd.length) {
      say('Nothing to add: the master has every unit of both lists.');
    } else if (!wantsToAdd) {
      say(`Nothing was changed. To add the ${before.toAdd.length} code(s) above: UQC_MASTER_ADD.bat`);
    } else {
      say(
        `These ${before.toAdd.length} code(s) will be added to ${database}. No row that is there is changed or removed:`,
      );
      sayUnits(before.toAdd);
      if (!(await askYes('Type YES and press Enter to add them (anything else leaves the master as it is): '))) {
        say('Not added - the master is as it was.');
        result.note = 'not confirmed';
      } else {
        await addUnits(before.toAdd);
        const after = uqcMasterReport(await readMaster());
        result.after = after;
        result.added = before.toAdd.filter((unit) => !after.toAdd.some((left) => left.code === unit.code));
        say(
          `ADDED ${result.added.length} unit code(s): ${result.added.map((unit) => unit.code).join(', ')}. The master now has ${after.total}.`,
        );
        if (after.toAdd.length) say(`Still not there: ${after.toAdd.map((unit) => unit.code).join(', ')}`);
        say('Open Masters > UQC again to see them (a screen that is open keeps its list for two minutes).');
      }
    }
  } catch (error) {
    result.ok = false;
    result.error = (error.original && error.original.message) || error.message;
    say('NOT DONE: ' + result.error);
  } finally {
    await sequelize.close().catch(() => {});
  }
  result.finishedAt = new Date().toISOString();
  writeLog(result);
  process.exitCode = result.ok ? 0 : 1;
}

// run only when started as a script
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(BACKEND_ROOT, 'scripts', 'uqcMaster.js')) main();
