// Are the customs masters of the connected database up to date?
//
// The duty masters - exemption notifications, IGST, anti-dumping and countervailing duty, tariff values, drawback,
// export policy - were loaded from iCAFFE and Logi-Sys in November 2026, and nothing brings them up to date by
// itself: only the exchange rates come from ICEGATE on their own, and the mail watcher only sends the new
// notifications by mail. This script looks at the entries that changed on the CBIC, ICEGATE and DGFT websites
// lately and says for each one whether the master has the change:
//   ok           the master has it
//   BEHIND       the master is older than the websites - the line says what is different
//   note         something to know about, nothing to compare
//   not checked  the table is not in this database, or the read failed
//
// The websites were read on 13-Dec-2026 (WEBSITES_READ_ON); every value expected below names the notification it
// comes from. A notification issued after that day is not known here - tariff values, for one, change about twice a
// month - so "ok" means "as on that day".
//
// NOTHING is written: only reads are sent, and every statement that is not a read is stopped here before it goes to
// the server.
//
//   cd node-backend
//   node tests/liveMasterCheck.mjs               as on today
//   node tests/liveMasterCheck.mjs 2027-01-05    as if it were that day: shows what has run out by then
//
// The result is printed and kept in logs/live-master-check.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QueryTypes } from 'sequelize';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = new URL('../src/', import.meta.url);
const load = (file) => import(new URL(file, SRC).href);

// ---- what the websites said ----
// Notification numbers are written the way the masters keep them: three digits, a slash, the year.
const WEBSITES_READ_ON = '2026-12-13';

// 45/2025-Customs, the general exemption notification. The masters call serial number 41 of its Table I "I41" and
// serial number 36 of its Table II "II36". The rates are basic customs duty in per cent; 0 stands for Nil.
const EXEMPTION_45_2025 = {
  notifNo: '045/2025',
  edibleOils: {
    from: '31/2026-Customs, in force 24-Sep-2026',
    rates: [
      ['I41', 5],
      ['I42', 27.5],
      ['I46', 5],
      ['I47', 27.5],
      ['I49', 0],
      ['I50', 22.5],
    ],
  },
  omitted: { serial: 'I198', from: '34/2026-Customs, in force 1-Nov-2026' },
  heading: { serial: 'II36', tariffHead: '8906', from: '34/2026-Customs, in force 1-Nov-2026' },
};

// exemption notifications issued after the masters were loaded
const NEW_EXEMPTIONS = [
  {
    notifNo: '037/2026',
    about: '37/2026-Customs of 20-Nov-2026: cut and polished diamonds under the Diamond Imprest Authorisation scheme',
  },
];

// exemptions with a last day. The masters keep no end date, so these stay active until somebody switches them off.
const EXEMPTIONS_WITH_AN_END = [
  { notifNo: '019/2026', until: '2026-12-31', about: 'raw cotton (5201)', from: '35/2026-Customs of 30-Oct-2026' },
  {
    notifNo: '030/2026',
    until: '2027-03-31',
    about: 'raw sugar under the tariff rate quota',
    from: '39/2026-Customs of 10-Dec-2026',
  },
];

// 09/2025-Integrated Tax (Rate), the IGST rate schedule
const IGST_RATES = {
  notifNo: '009/2025',
  tariffHead: '4012',
  rate: 5,
  about: 'retreaded tractor tyres (4012): 5%, new S.No. 272A of Schedule I',
  from: '02/2026-Integrated Tax (Rate), in force 1-Nov-2026',
};

const ANTI_DUMPING = {
  rescinded: [
    { notifNo: '012/2025', about: 'titanium dioxide from China', from: '25/2026-Customs (ADD) of 24-Oct-2026' },
  ],
  amounts: [{ notifNo: '009/2025', was: 2998, now: 5004, from: '30/2026-Customs (ADD) of 30-Nov-2026' }],
  added: [
    { notifNo: '031/2026', about: '31/2026-Customs (ADD) of 1-Dec-2026: flat rolled aluminium products from China' },
    {
      notifNo: '034/2026',
      about: '34/2026-Customs (ADD) of 11-Dec-2026: aluminium foil from China, Malaysia, Indonesia and Thailand',
    },
  ],
  // a duty lasts five years, and one more at most while its review is pending; after that it is imposed again
  // under a new number
  yearsItCanLast: 6,
};

// the countervailing duty notifications of 2026 that carry rates of their own
const COUNTERVAILING = ['002/2026', '004/2026'];

// 36/2001-Customs (N.T.) as replaced by 99/2026-Customs (N.T.), in force 1-Dec-2026. US dollars. A row of the master
// is the row of a line here when its description, letters only, starts with one of the keys.
const TARIFF_VALUES = {
  from: '99/2026-Customs (N.T.), in force 1-Dec-2026',
  goods: [
    { name: 'Crude Palm Oil', keys: ['crudepalmoil'], value: 1119, per: 'tonne' },
    { name: 'RBD Palm Oil', keys: ['rbdpalmoil'], value: 1130, per: 'tonne' },
    { name: 'Others - Palm Oil', keys: ['otherspalmoil', 'otherpalmoil'], value: 1125, per: 'tonne' },
    { name: 'Crude Palmolein', keys: ['crudepalmolein'], value: 1132, per: 'tonne' },
    { name: 'RBD Palmolein', keys: ['rbdpalmolein'], value: 1135, per: 'tonne' },
    { name: 'Others - Palmolein', keys: ['otherspalmolein', 'otherpalmolein'], value: 1134, per: 'tonne' },
    { name: 'Crude Soyabean Oil', keys: ['crudesoyabean', 'crudesoybean'], value: 1265, per: 'tonne' },
    { name: 'Brass Scrap (all grades)', keys: ['brassscrap'], value: 7570, per: 'tonne' },
    { name: 'Gold', keys: ['gold'], value: 1169, per: '10 grams' },
    { name: 'Silver', keys: ['silver'], value: 1442, per: 'kilogram' },
    { name: 'Areca nuts', keys: ['arecanut'], value: 10433, per: 'tonne' },
  ],
  // goods that have left the tables
  gone: [{ name: 'Poppy seeds', keys: ['poppy'] }],
};

// 85/2026-Customs (N.T.) of 15-Oct-2026, the newest change of the drawback schedule (77/2023-Customs (N.T.)).
// Rupees for a unit of net gold or silver content.
const DRAWBACK = {
  from: '85/2026-Customs (N.T.) of 15-Oct-2026',
  items: [
    ['711301', 1794.11, 'jewellery of gold'],
    ['711302', 26859.02, 'jewellery of silver'],
    ['711401', 26859.02, 'articles of silver'],
  ],
};

const EXPORT_POLICY = [
  {
    tariffItem: '85491400',
    policy: 'PROHIBITED',
    about: 'lithium-ion battery black mass',
    from: 'DGFT Notification 49/2026-27, in force 2-Nov-2026',
  },
  {
    tariffItem: '38210000',
    policy: 'FREE',
    about: 'prepared culture media',
    from: 'DGFT Notification 44/2026-27 of 12-Oct-2026: free, with conditions',
  },
];

// RoDTEP (DGFT Notification 41/2026-27) and RoSCTL (Ministry of Textiles, 1-Oct-2026) were both continued at the
// rates they had, and only up to this day
const EXPORT_SCHEMES_NOTIFIED_UNTIL = '2026-12-31';

// ICEGATE issues exchange rates about twice a month; the backend fetches them by itself
const EXCHANGE_RATES = { number: '34/2026', inForce: '2026-12-04', oldAfterDays: 25 };

// the mail watcher looks at the websites every hour
const WATCHER_QUIET_AFTER_HOURS = 48;

const SIZE_OF = [
  'DutyNotifHeaders',
  'DutyNotifDetails',
  'AddDutyRates',
  'CvdDutyRates',
  'TariffValueRates',
  'ExportCessRates',
  'RspAbatements',
  'Drawbacks',
  'Rodteps',
  'Rosctls',
  'ExportPolicies',
  'CurrencyRateHistories',
];

// ---- small helpers ----
const short = (text, length = 160) =>
  String(text === undefined || text === null ? '' : text)
    .replace(/\s+/g, ' ')
    .slice(0, length);
const two = (value) => String(value).padStart(2, '0');
const isoDay = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;
// the day of a stamp, whether the server gave a date or the text Sequelize writes
const dayOf = (value) => {
  if (!value) return '';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : isoDay(value);
  const day = ISO_DAY.exec(String(value));
  return day ? day[0] : '';
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// 2026-12-04 -> 04-Dec-2026
const showDay = (day) => {
  const [year, month, date] = String(day || '').split('-');
  return MONTHS[Number(month) - 1] ? `${date}-${MONTHS[Number(month) - 1]}-${year}` : '?';
};
const daysBetween = (fromDay, toDay) =>
  Math.round((Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`)) / 86400000);
const numberOf = (value) => (value === null || value === undefined || value === '' ? null : Number(value));
const lettersOf = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
const marks = (count) => Array.from({ length: count }, () => '?').join(', ');
const unique = (values) => [...new Set(values)];
const many = (count, one, more = `${one}s`) => `${count} ${count === 1 ? one : more}`;

// ---- the day it is looked at ----
const asIfDay = process.argv[2];
if (asIfDay !== undefined && !(/^\d{4}-\d{2}-\d{2}$/.test(asIfDay) && !Number.isNaN(Date.parse(asIfDay)))) {
  console.log('The day must be written as YYYY-MM-DD, for example 2027-01-05.');
  process.exit(1);
}
const today = asIfDay || isoDay(new Date());

const report = {
  startedAt: new Date().toISOString(),
  websitesReadOn: WEBSITES_READ_ON,
  lookedAtAsOn: today,
  stoppedWrites: [],
  lines: [],
};

// ---- nothing but reads ----
const READ_START = /^\s*(SELECT|WITH)\b/i;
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

async function writesAreStopped(sequelize) {
  let stopped = false;
  try {
    // it would not change a row even if it got through: the table does not exist
    await sequelize.query('UPDATE ReadOnlyCheck_NoSuchTable SET nothing = 1 WHERE 1 = 0');
  } catch (error) {
    stopped = error.stoppedWrite === true;
  }
  report.stoppedWrites.length = 0;
  return stopped;
}

// ---- start ----
console.log('EagleView customs master check - nothing is written to the database.');
console.log(
  `The masters are compared with the CBIC, ICEGATE and DGFT websites as they were on ${showDay(WEBSITES_READ_ON)}` +
    (asIfDay ? `, as if today were ${showDay(today)}.` : '.'),
);
const { sequelize } = await load('config/database.js');
allowOnlyReads(sequelize);
if (!(await writesAreStopped(sequelize))) {
  console.log('The write stop did not work - nothing was run. Tell this to whoever gave you the script.');
  process.exit(2);
}

try {
  await sequelize.authenticate();
} catch (error) {
  console.log('Cannot connect to the database:', short(error.message, 200));
  process.exit(1);
}

const read = (sql, replacements = []) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });

const ok = (text) => ({ state: 'ok', text });
const behind = (text) => ({ state: 'behind', text });
const note = (text) => ({ state: 'note', text });
const tableIsMissing = (message) => /Invalid object name|no such table/i.test(message);

// one line of the result; a read that fails costs that line only
let section = '';
async function look(label, work) {
  let found;
  try {
    found = await work();
  } catch (error) {
    const message = String(error.original?.message || error.message || error);
    found = {
      state: 'notChecked',
      text: tableIsMissing(message) ? 'the table is not in this database' : `the read failed: ${short(message, 200)}`,
    };
  }
  report.lines.push({ section, label, ...found });
}

// the rows of one notification in the exemption / IGST master
const notificationRows = (type, notifNo, condition, values) =>
  read(
    `SELECT d.serialNo, d.tariffHead, d.dutyRate FROM DutyNotifDetails d JOIN DutyNotifHeaders h ON h.id = d.headerId
      WHERE h.[type] = ? AND h.notifNo = ? AND ${condition}`,
    [type, notifNo, ...values],
  );
const activeNotifications = async (type, notifNo) => {
  const [row] = await read(
    'SELECT COUNT(*) AS n FROM DutyNotifHeaders WHERE [type] = ? AND notifNo = ? AND isActive = 1',
    [type, notifNo],
  );
  return Number(row.n);
};

// ---- how much there is ----
section = 'What the masters hold';
for (const table of SIZE_OF) {
  await look(table, async () => {
    const [row] = await read(`SELECT COUNT(*) AS n, MAX(updatedAt) AS newest FROM ${table}`);
    const newest = dayOf(row.newest);
    return note(`${many(Number(row.n), 'row')}${newest ? `, last changed ${showDay(newest)}` : ''}`);
  });
}
await look('notifications by kind', async () => {
  const rows = await read('SELECT [type] AS kind, COUNT(*) AS n FROM DutyNotifHeaders GROUP BY [type]');
  return note(
    rows
      .sort((a, b) => Number(b.n) - Number(a.n))
      .map((row) => `${row.kind} ${row.n}`)
      .join(', ') || 'none',
  );
});

// ---- exemption notifications ----
section = 'Customs exemption notifications';
{
  const { notifNo, edibleOils, omitted, heading } = EXEMPTION_45_2025;
  const serials = edibleOils.rates.map(([serial]) => serial);
  let oilRows = null;
  let oilFailure = null;
  try {
    oilRows = await notificationRows('CUSTOM', notifNo, `d.serialNo IN (${marks(serials.length)})`, serials);
  } catch (error) {
    oilFailure = error;
  }
  for (const [serial, rate] of edibleOils.rates) {
    await look(`45/2025 S.No. ${serial.slice(1)} of Table I`, async () => {
      if (oilFailure) throw oilFailure;
      const rows = oilRows.filter((row) => row.serialNo === serial);
      const wanted = rate ? `${rate}%` : 'Nil';
      if (!rows.length) return behind(`not in the master; it is ${wanted} (${edibleOils.from})`);
      const rates = unique(rows.map((row) => numberOf(row.dutyRate) || 0));
      const heads = unique(rows.map((row) => row.tariffHead).filter(Boolean)).join(', ');
      return rates.length === 1 && rates[0] === rate
        ? ok(`${wanted}${heads ? ` on ${heads}` : ''}`)
        : behind(
            `the master has ${rates.map((value) => `${value}%`).join(' and ')}, it is ${wanted} (${edibleOils.from})`,
          );
    });
  }
  await look(`45/2025 S.No. ${omitted.serial.slice(1)} of Table I`, async () => {
    const rows = await notificationRows('CUSTOM', notifNo, 'd.serialNo = ?', [omitted.serial]);
    return rows.length
      ? behind(`still in the master (${many(rows.length, 'row')}); it was taken out by ${omitted.from}`)
      : ok(`not in the master - it was taken out by ${omitted.from}`);
  });
  await look(`45/2025 S.No. ${heading.serial.slice(2)} of Table II`, async () => {
    const rows = await notificationRows('CUSTOM', notifNo, 'd.serialNo = ?', [heading.serial]);
    if (!rows.length) return behind(`not in the master; its heading is ${heading.tariffHead} (${heading.from})`);
    const heads = unique(rows.map((row) => String(row.tariffHead || '').trim()));
    return heads.length === 1 && heads[0] === heading.tariffHead
      ? ok(`heading ${heading.tariffHead}`)
      : behind(
          `the master has heading ${heads.join(', ') || '(empty)'}, it is ${heading.tariffHead} (${heading.from})`,
        );
  });
}
for (const { notifNo, about } of NEW_EXEMPTIONS) {
  await look(`${notifNo} (new)`, async () =>
    (await activeNotifications('CUSTOM', notifNo))
      ? ok(`in the master - ${about}`)
      : behind(`not in the master - ${about}`),
  );
}
for (const { notifNo, until, about, from } of EXEMPTIONS_WITH_AN_END) {
  await look(`${notifNo} (has a last day)`, async () => {
    if (!(await activeNotifications('CUSTOM', notifNo))) return note(`${about}: not active in the master`);
    return today > until
      ? behind(`${about}: ended on ${showDay(until)} (${from}) and is still active in the master`)
      : note(`${about}: ends on ${showDay(until)} (${from}); the master keeps no end date, so it stays on after that`);
  });
}

// ---- IGST ----
section = 'IGST';
await look('09/2025-IT(Rate), retreaded tractor tyres', async () => {
  const { notifNo, tariffHead, rate, about, from } = IGST_RATES;
  const rows = await notificationRows('IGST', notifNo, 'd.tariffHead LIKE ?', [`${tariffHead}%`]);
  if (rows.some((row) => numberOf(row.dutyRate) === rate)) return ok(about);
  const rates = unique(rows.map((row) => `${numberOf(row.dutyRate) || 0}%`)).join(' and ');
  return behind(`${about} (${from}); the master has ${tariffHead} at ${rates || 'no rate'} only`);
});

// ---- anti-dumping duty ----
section = 'Anti-dumping duty';
for (const { notifNo, about, from } of ANTI_DUMPING.rescinded) {
  await look(`${notifNo} (rescinded)`, async () => {
    const [row] = await read('SELECT COUNT(*) AS n FROM AddDutyRates WHERE notifNo = ? AND isActive = 1', [notifNo]);
    return Number(row.n)
      ? behind(`${about}: rescinded by ${from}, ${many(Number(row.n), 'row')} still active in the master`)
      : ok(`${about}: no active row - rescinded by ${from}`);
  });
}
for (const { notifNo, was, now, from } of ANTI_DUMPING.amounts) {
  await look(`${notifNo} (amount changed)`, async () => {
    const rows = await read(
      'SELECT amount, COUNT(*) AS n FROM AddDutyRates WHERE notifNo = ? AND isActive = 1 GROUP BY amount',
      [notifNo],
    );
    const rowsAt = (amount) =>
      rows.filter((row) => numberOf(row.amount) === amount).reduce((sum, row) => sum + Number(row.n), 0);
    if (rowsAt(was)) return behind(`${many(rowsAt(was), 'row')} still at ${was}; it is ${now} now (${from})`);
    return rowsAt(now) ? ok(`${now} (${from})`) : note(`no active row at ${was} or ${now}`);
  });
}
for (const { notifNo, about } of ANTI_DUMPING.added) {
  await look(`${notifNo} (new)`, async () => {
    const [row] = await read('SELECT COUNT(*) AS n FROM AddDutyRates WHERE notifNo = ? AND isActive = 1', [notifNo]);
    return Number(row.n) ? ok(`in the master - ${about}`) : behind(`not in the master - ${about}`);
  });
}
await look('notifications that have run out', async () => {
  const rows = await read('SELECT notifNo, COUNT(*) AS n FROM AddDutyRates WHERE isActive = 1 GROUP BY notifNo');
  const lastYearThatHasEnded = Number(today.slice(0, 4)) - ANTI_DUMPING.yearsItCanLast - 1;
  const ended = rows.filter((row) => {
    const year = Number(String(row.notifNo || '').split('/')[1]);
    return year > 1990 && year <= lastYearThatHasEnded;
  });
  if (!ended.length) return ok(`none of ${lastYearThatHasEnded} or earlier is active`);
  const rowCount = ended.reduce((sum, row) => sum + Number(row.n), 0);
  return behind(
    `${many(ended.length, 'notification')} of ${lastYearThatHasEnded} or earlier still active ` +
      `(${many(rowCount, 'row')}). ` +
      'A duty lasts five years, a year more at most while it is reviewed, and is then imposed again under a new ' +
      'number - the item screen still offers these',
  );
});
await look('rows with an end date', async () => {
  const [row] = await read("SELECT COUNT(*) AS n FROM AddDutyRates WHERE endDate IS NOT NULL AND endDate <> ''");
  return note(
    Number(row.n)
      ? `${many(Number(row.n), 'row')}`
      : 'none - the master cannot tell by itself when a duty ends; an ended one has to be switched off',
  );
});

// ---- countervailing duty ----
section = 'Countervailing duty';
await look('notifications of 2026', async () => {
  const rows = await read(
    `SELECT notifNo, COUNT(*) AS n FROM CvdDutyRates WHERE isActive = 1 AND notifNo IN (${marks(COUNTERVAILING.length)})
      GROUP BY notifNo`,
    COUNTERVAILING,
  );
  const there = rows.map((row) => row.notifNo);
  const missing = COUNTERVAILING.filter((notifNo) => !there.includes(notifNo));
  return missing.length
    ? behind(`not in the master: ${missing.join(', ')}`)
    : ok(`${COUNTERVAILING.join(' and ')} are there`);
});

// ---- tariff values ----
section = 'Tariff values';
{
  let valueRows = null;
  let valueFailure = null;
  try {
    valueRows = await read('SELECT description, tariffValue, notifNo FROM TariffValueRates WHERE isActive = 1');
  } catch (error) {
    valueFailure = error;
  }
  const rowsOf = (keys) => valueRows.filter((row) => keys.some((key) => lettersOf(row.description).startsWith(key)));
  for (const { name, keys, value, per } of TARIFF_VALUES.goods) {
    await look(name, async () => {
      if (valueFailure) throw valueFailure;
      const values = unique(rowsOf(keys).map((row) => numberOf(row.tariffValue)));
      const wanted = `${value} US $ per ${per}`;
      if (!values.length) return behind(`no active row; it is ${wanted} (${TARIFF_VALUES.from})`);
      return values.length === 1 && values[0] === value
        ? ok(wanted)
        : behind(`the master has ${values.join(' and ')}, it is ${wanted} (${TARIFF_VALUES.from})`);
    });
  }
  for (const { name, keys } of TARIFF_VALUES.gone) {
    await look(name, async () => {
      if (valueFailure) throw valueFailure;
      const rows = rowsOf(keys);
      return rows.length
        ? behind(
            `${many(rows.length, 'active row')} (${rows.map((row) => numberOf(row.tariffValue)).join(', ')}); ` +
              `it is no longer in the tables of ${TARIFF_VALUES.from}`,
          )
        : ok('not active - it is no longer in the tables');
    });
  }
}

// ---- drawback ----
section = 'Drawback schedule';
for (const [tariffItem, amount, about] of DRAWBACK.items) {
  await look(`${tariffItem} ${about}`, async () => {
    const rows = await read('SELECT drawbackRateSpec FROM Drawbacks WHERE schemeCode LIKE ? AND isActive = 1', [
      `${tariffItem}%`,
    ]);
    const amounts = unique(rows.map((row) => numberOf(row.drawbackRateSpec)).filter((value) => value));
    if (!amounts.length) return behind(`no amount in the master; it is Rs ${amount} (${DRAWBACK.from})`);
    return amounts.length === 1 && amounts[0] === amount
      ? ok(`Rs ${amount} (${DRAWBACK.from})`)
      : behind(`the master has Rs ${amounts.join(' and ')}, it is Rs ${amount} (${DRAWBACK.from})`);
  });
}

// ---- RoDTEP and RoSCTL ----
section = 'RoDTEP and RoSCTL';
for (const [table, scheme] of [
  ['Rodteps', 'RoDTEP'],
  ['Rosctls', 'RoSCTL'],
]) {
  await look(scheme, async () => {
    const [row] = await read(
      `SELECT COUNT(*) AS n, SUM(CASE WHEN isActive = 1 THEN 1 ELSE 0 END) AS active, MAX(updatedAt) AS newest
        FROM ${table}`,
    );
    const size =
      `${Number(row.active) || 0} of ${many(Number(row.n), 'row')} active, ` +
      `last changed ${showDay(dayOf(row.newest))}`;
    return today > EXPORT_SCHEMES_NOTIFIED_UNTIL
      ? note(
          `${size}. The scheme was notified up to ${showDay(EXPORT_SCHEMES_NOTIFIED_UNTIL)} only - see what came after`,
        )
      : note(`${size}. Rates unchanged since; the scheme is notified up to ${showDay(EXPORT_SCHEMES_NOTIFIED_UNTIL)}`);
  });
}

// ---- export policy ----
section = 'Export policy (DGFT)';
for (const { tariffItem, policy, about, from } of EXPORT_POLICY) {
  await look(`${tariffItem} ${about}`, async () => {
    const rows = await read('SELECT dgftPolicy FROM ExportPolicies WHERE tariffItem = ? AND isActive = 1', [
      tariffItem,
    ]);
    const policies = unique(
      rows.map((row) =>
        String(row.dgftPolicy || '')
          .trim()
          .toUpperCase(),
      ),
    );
    if (!policies.length) return behind(`no row in the master; it is ${policy} (${from})`);
    return policies.length === 1 && policies[0] === policy
      ? ok(policy)
      : behind(`the master says ${policies.join(' and ')}, it is ${policy} (${from})`);
  });
}

// ---- exchange rates ----
section = 'Exchange rates';
await look('newest rates', async () => {
  const rows = await read(
    'SELECT notificationNo, MAX(effectiveDate) AS inForce FROM CurrencyRateHistories GROUP BY notificationNo',
  );
  const [newest] = rows
    .map((row) => ({ number: String(row.notificationNo || ''), inForce: dayOf(row.inForce) }))
    .filter((row) => row.inForce)
    .sort((a, b) => b.inForce.localeCompare(a.inForce));
  if (!newest) return behind('no exchange rates in the history');
  const have = `${newest.number}, in force ${showDay(newest.inForce)}`;
  if (newest.inForce < EXCHANGE_RATES.inForce)
    return behind(
      `the master has ${have}; ICEGATE has ${EXCHANGE_RATES.number}, in force ${showDay(EXCHANGE_RATES.inForce)}. ` +
        'The backend fetches the rates by itself while it runs',
    );
  const age = daysBetween(newest.inForce, today);
  // looking as if it were another day says nothing about how old the rates will be then
  if (!asIfDay && age > EXCHANGE_RATES.oldAfterDays)
    return behind(`${have} - ${age} days old; new rates come about twice a month. Is the backend running?`);
  return ok(have);
});

// ---- the mail watcher ----
section = 'Mail watcher (Settings > Email > Customs and trade updates)';
await look('last look at the websites', async () => {
  const rows = await read(`SELECT [key] AS name, value FROM AppSettings WHERE [key] IN (${marks(2)})`, [
    'CBIC_WATCH_ON',
    'CBIC_WATCH_LAST',
  ]);
  const valueOf = (name) => (rows.find((row) => row.name === name) || {}).value;
  if (String(valueOf('CBIC_WATCH_ON') || '').trim() !== '1') return note('switched off');
  let last = {};
  try {
    last = JSON.parse(valueOf('CBIC_WATCH_LAST') || '{}') || {};
  } catch {
    last = {};
  }
  const lastTime = Date.parse(last.at || '');
  if (Number.isNaN(lastTime)) return behind('switched on, but it has not looked yet');
  const saw = `${showDay(isoDay(new Date(lastTime)))}${last.newest ? `, newest seen ${last.newest}` : ''}`;
  const hours = (Date.now() - lastTime) / 3600000;
  return !asIfDay && hours > WATCHER_QUIET_AFTER_HOURS
    ? behind(`last looked on ${saw} - it looks every hour while the backend runs`)
    : ok(`looked on ${saw}. It only sends mail; it does not change the masters`);
});

report.finishedAt = new Date().toISOString();
const count = (state) => report.lines.filter((line) => line.state === state).length;
report.counts = { ok: count('ok'), behind: count('behind'), note: count('note'), notChecked: count('notChecked') };
const logFolder = path.join(HERE, '..', 'logs');
fs.mkdirSync(logFolder, { recursive: true });
const reportFile = path.join(logFolder, 'live-master-check.json');
fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

// ---- what it says ----
const MARK = { ok: 'ok', behind: 'BEHIND', note: 'note', notChecked: 'not checked' };
let printedSection = '';
for (const line of report.lines) {
  if (line.section !== printedSection) {
    console.log(`\n${line.section}`);
    printedSection = line.section;
  }
  console.log(`  ${line.label.padEnd(44)} ${MARK[line.state].padEnd(12)} ${line.text}`);
}
const { counts } = report;
console.log(
  `\n${counts.ok} up to date, ${counts.behind} behind, ${counts.notChecked} not checked, ` +
    `${counts.note} for information.`,
);
if (counts.behind)
  console.log(
    'The lines marked BEHIND are older in the master than on the websites. This script changes nothing. ' +
      'Anti-dumping duty, CVD, cess and tariff values are changed in Master > Customs Duty Lists, exemption and ' +
      'IGST notifications in Master > Exemption Notifications.',
  );
console.log(`\nKept in ${reportFile}\nNothing was written to the database.`);

await sequelize.close().catch(() => {});
process.exit(counts.behind || counts.notChecked ? 3 : 0);
