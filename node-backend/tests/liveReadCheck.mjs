// A read-only look at how the Custom Import / Export code behaves on the database EagleView is really connected to.
//
// What it does with the newest jobs of each side:
//   - makes the Shipping Bill / Bill of Entry JSON from the saved job (real masters, real data) and runs the checks;
//   - runs the "is this shipment already on another job?" search, which should find the job it was given;
//   - walks Item Modify (the save of one changed item) right up to the moment it would write;
//   - looks at the order the database hands the invoices and items back in.
//
// NOTHING is written. Every statement that is not a plain read is stopped here, before it is sent to the server,
// and the script refuses to go on if that stop does not work.
//
//   cd node-backend
//   node tests/liveReadCheck.mjs          (40 newest jobs of each side; "node tests/liveReadCheck.mjs 100" for more)
//
// The result is printed and kept in logs/live-read-check.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = new URL('../src/', import.meta.url);
const FRONTEND = new URL('../../frontend/src/', import.meta.url);
const load = (file) => import(new URL(file, SRC).href);

const JOBS_PER_SIDE = Math.min(Math.max(parseInt(process.argv[2], 10) || 40, 1), 500);
const DUPLICATE_TRIES = 6;
const ITEM_MODIFY_TRIES = 10;
const SHOWN_MESSAGES = 15;

const report = { startedAt: new Date().toISOString(), jobsPerSide: JOBS_PER_SIDE, stoppedWrites: [] };
const clone = (value) => JSON.parse(JSON.stringify(value));
const short = (text, length = 160) =>
  String(text === undefined || text === null ? '' : text)
    .replace(/\s+/g, ' ')
    .slice(0, length);

// ---- nothing but reads ----
const READ_START =
  /^\s*(SELECT\b|WITH\b|BEGIN\s+(DEFERRED\s+)?TRANSACTION|COMMIT(\s+TRANSACTION)?\s*;?\s*$|ROLLBACK(\s+TRANSACTION)?\s*;?\s*$|PRAGMA\s+table_info)/i;
const WRITE_WORD =
  /\b(INSERT|UPDATE|DELETE|MERGE|ALTER|CREATE|DROP|TRUNCATE|EXEC|EXECUTE|INTO|GRANT|DENY|REVOKE|BACKUP|RESTORE|DBCC|SHUTDOWN|KILL|WAITFOR)\b/i;
// what is typed between quotes or brackets is a value or a name, not a command
const commandsOnly = (sql) =>
  sql
    .replace(/N?'(?:[^']|'')*'/g, "''")
    .replace(/\[[^\]]*\]/g, '[]')
    .replace(/"[^"]*"/g, '""');

function allowOnlyReads(sequelize) {
  const send = sequelize.query;
  sequelize.query = function readsOnly(sql, options) {
    const text = String(typeof sql === 'string' ? sql : (sql && sql.query) || '');
    const commands = commandsOnly(text);
    if (!READ_START.test(commands) || WRITE_WORD.test(commands)) {
      const error = new Error(`read-only check: stopped "${short(text, 100)}"`);
      error.stoppedWrite = true;
      report.stoppedWrites.push(short(text, 100));
      return Promise.reject(error);
    }
    return send.call(this, sql, options);
  };
}

async function writesAreStopped(sequelize, ImportJob) {
  const stopped = async (attempt) => {
    try {
      await attempt();
      return false;
    } catch (error) {
      return error.stoppedWrite === true;
    }
  };
  // neither would change a row even if it got through: the table does not exist, and no job has id -1
  const rawStopped = await stopped(() =>
    sequelize.query('UPDATE ReadOnlyCheck_NoSuchTable SET nothing = 1 WHERE 1 = 0'),
  );
  const modelStopped = await stopped(() => ImportJob.update({ jobNo: 'READ-ONLY-CHECK' }, { where: { id: -1 } }));
  report.stoppedWrites.length = 0;
  return rawStopped && modelStopped;
}

// ---- small helpers for the report ----
// "Item 3: RITC 85177990 ..." and "Item 7: RITC 84749000 ..." are the same finding: numbers and quoted values out
const kindOf = (message) =>
  short(message, 200)
    .replace(/"[^"]*"/g, '"…"')
    .replace(/\d+(\.\d+)?/g, '#');

function tally() {
  const counts = new Map();
  return {
    add(message, jobNo) {
      const kind = kindOf(message);
      const entry = counts.get(kind) || { count: 0, jobs: new Set(), example: short(message, 200) };
      entry.count += 1;
      if (entry.jobs.size < 3) entry.jobs.add(String(jobNo));
      counts.set(kind, entry);
    },
    top(limit = SHOWN_MESSAGES) {
      return [...counts.values()]
        .sort((one, other) => other.count - one.count)
        .slice(0, limit)
        .map((entry) => ({ count: entry.count, jobs: [...entry.jobs], example: entry.example }));
    },
    get size() {
      return counts.size;
    },
  };
}

const rising = (rows) => rows.every((row, index) => index === 0 || Number(rows[index - 1].id) < Number(row.id));
const serialOrder = (rows, invoiceKey, itemKey) =>
  rows.every((row, index) => {
    if (index === 0) return true;
    const before = rows[index - 1];
    const invoiceStep = Number(row[invoiceKey]) - Number(before[invoiceKey]);
    return invoiceStep > 0 || (invoiceStep === 0 && Number(row[itemKey]) >= Number(before[itemKey]));
  });

// every place two files differ, as "model.field" (row numbers left out, so the same field of many rows is one line)
function differingFields(one, other, where = '') {
  if (one === other) return [];
  const isObject = (value) => value !== null && typeof value === 'object';
  if (!isObject(one) || !isObject(other)) {
    return String(one ?? '') === String(other ?? '')
      ? []
      : [{ field: where, was: short(one, 40), now: short(other, 40) }];
  }
  const keys = new Set([...Object.keys(one), ...Object.keys(other)]);
  return [...keys].flatMap((key) =>
    differingFields(one[key], other[key], Array.isArray(one) ? where : where ? `${where}.${key}` : key),
  );
}

async function step(name, work) {
  const started = Date.now();
  try {
    report[name] = await work();
  } catch (error) {
    report[name] = { stepFailed: `${error.name}: ${short(error.message, 300)}` };
  }
  report[name].seconds = Math.round((Date.now() - started) / 100) / 10;
  console.log(
    `  ${name}: done in ${report[name].seconds} s${report[name].stepFailed ? ' - FAILED: ' + report[name].stepFailed : ''}`,
  );
}

// ---- start ----
console.log('EagleView read-only check - nothing is written to the database.\n');
const { sequelize } = await load('config/database.js');
allowOnlyReads(sequelize);
const models = await load('models/index.js');
const { ImportJob, ImportItem, ExportJob, ExportInvoice, Port, Country, Currency, State, IcegateProfile } = models;
if (!(await writesAreStopped(sequelize, ImportJob))) {
  console.log('The write stop did not work - nothing was run. Tell this to whoever gave you the script.');
  process.exit(2);
}
// the exchange-rate history makes sure its table exists before it reads; the table is there, and making it is a write
if (models.CurrencyRateHistory) models.CurrencyRateHistory.sync = async () => models.CurrencyRateHistory;

try {
  await sequelize.authenticate();
} catch (error) {
  console.log('Cannot connect to the database:', short(error.message, 200));
  process.exit(1);
}

const select = (sql) => sequelize.query(sql, { type: 'SELECT' });

await step('server', async () => {
  const [row] = await select(
    "SELECT DB_NAME() AS databaseName, CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(40)) AS version," +
      ' (SELECT compatibility_level FROM sys.databases WHERE name = DB_NAME()) AS compatibilityLevel',
  );
  return row;
});

await step('masters', async () => ({
  ports: await Port.count(),
  countries: Country ? await Country.count() : 'no model',
  currencies: Currency ? await Currency.count() : 'no model',
  states: State ? await State.count() : 'no model',
  icegateProfiles: IcegateProfile ? await IcegateProfile.count() : 'no model',
  importJobs: await ImportJob.count(),
  importItems: await ImportItem.count(),
  exportJobs: await ExportJob.count(),
  exportInvoices: await ExportInvoice.count(),
}));

const { buildBE_CACHI01, buildSB_CACHE01 } = await load('utils/customs/IcegateJsonBuilder.js');
const { validateIcegateJson } = await load('utils/customs/icegateValidate.js');
const jobDuplicates = await load('utils/customs/jobDuplicates.js');

// ---- Export: the Shipping Bill of the saved job ----
const exportJobs = await ExportJob.findAll({
  attributes: ['id', 'jobNo'],
  order: [['id', 'DESC']],
  limit: JOBS_PER_SIDE,
  raw: true,
});
const exportRequests = [];

await step('exportOrder', async () => {
  const { exportJobWithChildren } = await load('modules/customs/export-job/exportJobRecord.js');
  const result = { jobsWithSeveralRows: 0, handedBackOutOfOrder: [] };
  for (const { id, jobNo } of exportJobs) {
    const row = await ExportJob.findByPk(id, { include: exportJobWithChildren() });
    if (!row) continue;
    const job = row.toJSON();
    const lists = [
      job.invoices || [],
      ...(job.invoices || []).map((invoice) => invoice.items || []),
      job.containers || [],
    ];
    if (!lists.some((list) => list.length > 1)) continue;
    result.jobsWithSeveralRows += 1;
    if (!lists.every(rising) && result.handedBackOutOfOrder.length < 20)
      result.handedBackOutOfOrder.push(String(jobNo || id));
  }
  return result;
});

await step('exportShippingBill', async () => {
  const { savedSbRequest } = await load('modules/icegate/filing/savedSbRequest.service.js');
  const result = { jobs: exportJobs.length, built: 0, withoutErrors: 0, itemsOutOfSerialOrder: [], couldNotBuild: [] };
  const errors = tally();
  const textCuts = tally();
  for (const { id, jobNo } of exportJobs) {
    try {
      const request = await savedSbRequest(id);
      exportRequests.push({ id, jobNo, request });
      const file = await buildSB_CACHE01(clone(request.exportData), clone(request.items), clone(request.invoices), {});
      const check = validateIcegateJson('SB', file, {
        mode: request.exportData.shipmentMode,
        epzTyped: request.exportData.autoField_11,
        invoices: request.invoices || [],
      });
      result.built += 1;
      if (!check.errors.length) result.withoutErrors += 1;
      for (const message of check.errors)
        (/ would be left out /.test(message) ? textCuts : errors).add(message, jobNo || id);
      const itemRows = (file.master && file.master.itemModel) || [];
      if (!serialOrder(itemRows, 'invoiceSerialNumber', 'itemSerialNumberInvoice'))
        result.itemsOutOfSerialOrder.push(String(jobNo || id));
    } catch (error) {
      if (result.couldNotBuild.length < 20)
        result.couldNotBuild.push({ job: String(jobNo || id), why: `${error.name}: ${short(error.message, 200)}` });
    }
  }
  result.kindsOfError = errors.size;
  result.commonErrors = errors.top();
  result.textTooLong = textCuts.top(8);
  return result;
});

// ---- Import: the Bill of Entry of the saved job ----
const importJobs = await ImportJob.findAll({
  attributes: ['id', 'jobNo'],
  order: [['id', 'DESC']],
  limit: JOBS_PER_SIDE,
  raw: true,
});
const importScreens = [];
const { getImportJob } = await load('modules/customs/import-job/importJob.service.js');
const { mapLoadedImportJob, savedBeRequest } = await load('modules/icegate/filing/savedBeRequest.service.js');

await step('importBillOfEntry', async () => {
  const result = {
    jobs: importJobs.length,
    built: 0,
    withoutErrors: 0,
    itemsOutOfSerialOrder: [],
    couldNotBuild: [],
    filedCopies: 0,
  };
  const errors = tally();
  const filedDifferences = new Map();
  for (const { id, jobNo } of importJobs) {
    try {
      const request = await savedBeRequest(id);
      const options = { beType: request.beType, transportMode: request.transportMode };
      const file = await buildBE_CACHI01(
        clone(request.jobData),
        clone(request.items),
        clone(request.invoices),
        options,
      );
      const check = validateIcegateJson('BE', file, { screen: request.jobData });
      result.built += 1;
      if (!check.errors.length) result.withoutErrors += 1;
      for (const message of check.errors) errors.add(message, jobNo || id);
      const itemRows = (file.master && file.master.itemsModel) || [];
      if (!serialOrder(itemRows, 'invoiceSerialNumber', 'itemSerialNumber'))
        result.itemsOutOfSerialOrder.push(String(jobNo || id));

      // a job that was filed keeps the file as it went to ICEGATE: is the file made today from the saved job the same?
      const saved = await ImportJob.findByPk(id, { attributes: ['id', 'filedJson'] });
      let filed = saved && saved.filedJson;
      if (typeof filed === 'string' && filed.trim()) {
        try {
          filed = JSON.parse(filed);
        } catch {
          filed = null;
        }
      }
      if (filed && typeof filed === 'object' && filed.master) {
        result.filedCopies += 1;
        for (const difference of differingFields(filed.master, clone(file.master), 'master')) {
          const entry = filedDifferences.get(difference.field) || {
            field: difference.field,
            count: 0,
            jobs: new Set(),
            filed: difference.was,
            today: difference.now,
          };
          entry.count += 1;
          if (entry.jobs.size < 3) entry.jobs.add(String(jobNo || id));
          filedDifferences.set(difference.field, entry);
        }
      }
    } catch (error) {
      if (result.couldNotBuild.length < 20)
        result.couldNotBuild.push({ job: String(jobNo || id), why: `${error.name}: ${short(error.message, 200)}` });
    }
  }
  result.kindsOfError = errors.size;
  result.commonErrors = errors.top();
  result.fieldsNotAsFiled = [...filedDifferences.values()]
    .sort((one, other) => other.count - one.count)
    .slice(0, 40)
    .map((entry) => ({ ...entry, jobs: [...entry.jobs] }));
  return result;
});

// ---- Import: would Save take the job again exactly as it is saved? ----
await step('importSaveAgain', async () => {
  const { validateImportSave } = await load('utils/customs/importJobValidate.js');
  const { itemsUnderInvoices } = await import(
    new URL('components/JobEntry/JobEntryLayoutParts/saveRules.js', FRONTEND).href
  );
  const result = { jobs: 0, accepted: 0, itemsNotPlaced: [] };
  const refusals = tally();
  for (const { id, jobNo } of importJobs) {
    // the screen holds the job as JSON from the server, so the same is made here
    const screen = clone(mapLoadedImportJob(await getImportJob(id)));
    importScreens.push({ id, jobNo, screen });
    const payload = { ...screen.jobData };
    const placement = itemsUnderInvoices(payload.invoices, screen.items, screen.items);
    result.jobs += 1;
    if (placement.error) {
      if (result.itemsNotPlaced.length < 10)
        result.itemsNotPlaced.push({ job: String(jobNo || id), why: short(placement.error.message, 160) });
      continue;
    }
    payload.invoices = placement.invoices;
    const check = validateImportSave(payload);
    if (!check.errors.length) result.accepted += 1;
    for (const message of check.errors) refusals.add(message, jobNo || id);
  }
  result.kindsOfRefusal = refusals.size;
  result.commonRefusals = refusals.top();
  return result;
});

// ---- "already on another job?" must find the job it is asked about ----
const realKey = (value) => {
  const text = String(value === undefined || value === null ? '' : value)
    .replace(/\s+/g, '')
    .toUpperCase();
  return text && !['NA', 'N/A', 'NIL', 'NONE', '0', 'DRAFT'].includes(text) && !text.endsWith('-INV') ? text : '';
};

async function duplicateSearch(side, candidates) {
  const result = { tried: 0, foundItself: 0, notFound: [], failed: [], madeUpInvoiceMatches: null };
  for (const { id, jobNo, payload } of candidates) {
    if (result.tried >= DUPLICATE_TRIES) break;
    result.tried += 1;
    try {
      const matches = await jobDuplicates.check(side, payload);
      if (matches.some((match) => String(match.jobId) === String(id))) result.foundItself += 1;
      else result.notFound.push({ job: String(jobNo || id), matches: matches.length });
    } catch (error) {
      result.failed.push({ job: String(jobNo || id), why: `${error.name}: ${short(error.message, 300)}` });
    }
  }
  try {
    const madeUp =
      side === 'IMPORT'
        ? { autoField_5: 'ZZZZZ0000Z', hawbNo: 'ZZ-NO-SUCH-HAWB-0000' }
        : { shipperIec: 'ZZZZZ0000Z', hawbNo: 'ZZ-NO-SUCH-HAWB-0000' };
    result.madeUpInvoiceMatches = (
      await jobDuplicates.check(side, { ...madeUp, invoices: [{ invNo: 'ZZ/NO/SUCH/INVOICE/0000' }] })
    ).length;
  } catch (error) {
    result.failed.push({ job: 'made-up invoice', why: `${error.name}: ${short(error.message, 300)}` });
  }
  return result;
}

const liveJob = (job) =>
  !/^AMD\//i.test(String(job.jobNo || '')) &&
  !['VOID', 'CANCELLED', 'CANCEL'].includes(String(job.status || '').toUpperCase()) &&
  !job.isVoid;

await step('importDuplicateSearch', async () => {
  const candidates = importScreens
    .filter(({ screen }) => liveJob(screen.jobData))
    .map(({ id, jobNo, screen }) => {
      const job = screen.jobData;
      const invoices = (job.invoices || [])
        .map((invoice) => ({ invNo: invoice.invNo || invoice.invoiceNo }))
        .filter((invoice) => realKey(invoice.invNo));
      const iec = job.autoField_5 || job.iecCode;
      return {
        id,
        jobNo,
        usable: realKey(iec) && invoices.length,
        payload: { autoField_5: iec, invoices, hawbNo: job.hawbNo, mawbNo: job.mawbNo, _igmRows: job._igmRows },
      };
    })
    .filter((candidate) => candidate.usable);
  return duplicateSearch('IMPORT', candidates);
});

await step('exportDuplicateSearch', async () => {
  const candidates = exportRequests
    .filter(({ request }) => liveJob(request.exportData))
    .map(({ id, jobNo, request }) => {
      const job = request.exportData;
      const invoices = (request.invoices || [])
        .map((invoice) => ({ no: invoice.no || invoice.invoiceNo || invoice.invNo }))
        .filter((invoice) => realKey(invoice.no));
      const iec = job.shipperIec || job.iec;
      return {
        id,
        jobNo,
        usable: realKey(iec) && invoices.length,
        payload: { shipperIec: iec, invoices, hawbNo: job.hawbNo, mawbNo: job.mawbNo },
      };
    })
    .filter((candidate) => candidate.usable);
  return duplicateSearch('EXPORT', candidates);
});

// ---- Item Modify: everything up to the write ----
await step('importItemModify', async () => {
  const { patchImportItems } = await load('modules/customs/import-job/importJobItemsPatch.service.js');
  const result = { tried: 0, reachedTheWrite: 0, fullSaveInstead: [], refused: [], failed: [] };
  for (const { id, jobNo, screen } of importScreens) {
    if (result.tried >= ITEM_MODIFY_TRIES) break;
    if (!screen.items.length || !screen.jobData.updatedAt) continue;
    result.tried += 1;
    const job = String(jobNo || id);
    const change = {
      _loadedAt: screen.jobData.updatedAt,
      itemTotal: screen.jobData.itemTotal,
      items: [clone(screen.items[0])],
    };
    try {
      const answer = await patchImportItems(id, change, { username: 'read-only-check' });
      // it can only come back with an answer when it chose the full save: the write itself is stopped above
      if (answer && answer.fallback) result.fullSaveInstead.push({ job, why: short(answer.error, 120) });
      else result.failed.push({ job, why: 'answered without writing: ' + short(JSON.stringify(answer), 160) });
    } catch (error) {
      if (error.stoppedWrite) result.reachedTheWrite += 1;
      else if (error.statusCode && error.statusCode < 500) result.refused.push({ job, why: short(error.message, 200) });
      else result.failed.push({ job, why: `${error.name}: ${short(error.message, 300)}` });
    }
  }
  return result;
});

// the writes Item Modify would have made are the only ones expected; anything else is listed as it is
report.stoppedWrites = [...new Set(report.stoppedWrites)].slice(0, 30);
report.finishedAt = new Date().toISOString();

const logFolder = path.join(HERE, '..', 'logs');
fs.mkdirSync(logFolder, { recursive: true });
const reportFile = path.join(logFolder, 'live-read-check.json');
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

const line = (label, value) => console.log(`  ${label.padEnd(46)} ${value}`);
console.log('\nResult');
const sb = report.exportShippingBill || {};
const be = report.importBillOfEntry || {};
const order = report.exportOrder || {};
const modify = report.importItemModify || {};
const again = report.importSaveAgain || {};
line(
  'Export jobs - Shipping Bill made',
  `${sb.built ?? '?'} of ${sb.jobs ?? '?'} (no errors in ${sb.withoutErrors ?? '?'})`,
);
line('Export jobs - could not be made', (sb.couldNotBuild || []).length);
line(
  'Export jobs - rows handed back out of order',
  `${(order.handedBackOutOfOrder || []).length} of ${order.jobsWithSeveralRows ?? '?'}`,
);
line(
  'Import jobs - Bill of Entry made',
  `${be.built ?? '?'} of ${be.jobs ?? '?'} (no errors in ${be.withoutErrors ?? '?'})`,
);
line('Import jobs - could not be made', (be.couldNotBuild || []).length);
line('Import jobs - Save would take them again', `${again.accepted ?? '?'} of ${again.jobs ?? '?'}`);
for (const side of ['importDuplicateSearch', 'exportDuplicateSearch']) {
  const search = report[side] || {};
  line(
    `${side === 'importDuplicateSearch' ? 'Import' : 'Export'} - duplicate search found the job`,
    `${search.foundItself ?? '?'} of ${search.tried ?? '?'}${(search.failed || []).length ? ' - FAILED ' + search.failed.length : ''}`,
  );
}
line(
  'Import - Item Modify reached the write',
  `${modify.reachedTheWrite ?? '?'} of ${modify.tried ?? '?'}${(modify.failed || []).length ? ' - FAILED ' + modify.failed.length : ''}`,
);
console.log(`\nKept in ${reportFile}\nNothing was written to the database.`);

await sequelize.close().catch(() => {});
process.exit(0);
