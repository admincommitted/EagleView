// Works out what scripts/mastersUpdate.js has to change: the rows of the masters on one side, the lists of
// scripts/data/mastersUpdate.json on the other. No database here, so tests can run it on plain rows.
//
// A plan is a list of sections; a section has groups; a group has changes. A change with an id updates that row, one
// without an id adds a row. `before` keeps the old values for the log.

// a date column can come back as a Date (MS SQL) or as text
const text = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim());
const number = (value) => Number(value ?? 0) || 0;
const words = (list) => text(list).split(/\s+/).filter(Boolean);
const isOn = (row) => row.isActive === true || Number(row.isActive) === 1;
const sameValue = (now, wanted) =>
  typeof wanted === 'number' ? Math.abs(number(now) - wanted) < 0.00005 : text(now) === text(wanted);

/** The change that gives a row the wanted values, or null when it has them already. */
function changeOf(table, row, wanted, label) {
  const differing = Object.entries(wanted).filter(([name, value]) => !sameValue(row[name], value));
  if (!differing.length) return null;
  const before = Object.fromEntries(differing.map(([name]) => [name, row[name] ?? null]));
  const shown = differing
    .map(([name, value]) => `${name} ${text(before[name]) || 'blank'} -> ${text(value) || 'blank'}`)
    .join(', ');
  return { table, id: row.id, values: Object.fromEntries(differing), before, label: `${label}: ${shown}` };
}

const added = (table, values, label) => ({ table, values, label });

function sectionOf(title, rows, groups) {
  if (rows.some((list) => !list)) return { title, skipped: 'the table is not in this database', groups: [] };
  const made = groups().map(([groupTitle, changes]) => ({ title: groupTitle, changes: changes.filter(Boolean) }));
  return { title, groups: made.filter((group) => group.changes.length) };
}

const groupBy = (rows, keyOf) => {
  const groups = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return groups;
};

/* ---------------------------------------------------------------- anti-dumping duty */

const ADD_TABLE = 'AddDutyRates';
const ADD_COLUMNS = ['serialNo', 'cthSlNo', 'cth', 'originCountry', 'exportCountry', 'amount', 'uqc', 'memorandum'];
const addKey = (row) =>
  ADD_COLUMNS.slice(0, 5)
    .map((name) => text(row[name]))
    .join('~');

function antiDumpingGroups(rows, data) {
  const byNotification = groupBy(rows, (row) => text(row.notifNo));
  const label = (row) => `${row.notifNo} S.No. ${text(row.serialNo)}/${text(row.cthSlNo)} CTH ${row.cth}`;

  const missing = [];
  for (const notification of data.add) {
    const have = new Set((byNotification.get(notification.notifNo) || []).map(addKey));
    for (const line of notification.rows) {
      const row = Object.fromEntries(ADD_COLUMNS.map((name, index) => [name, line[index] === '' ? null : line[index]]));
      if (have.has(addKey(row))) continue;
      const values = {
        notifNo: notification.notifNo,
        notifDate: notification.notifDate,
        ...row,
        flag: 'S',
        rate: 0,
        currency: 'USD',
        factor: 1,
        isActive: 1,
      };
      missing.push(
        added(ADD_TABLE, values, `${label(values)}: ${values.amount ? `${values.amount} USD/${values.uqc}` : 'nil'}`),
      );
    }
  }

  const ended = new Map(data.switchOff.map(([notifNo, why]) => [notifNo, why]));
  const keptUndated = new Set(Object.keys(data.dates));
  const dates = [];
  const amounts = [];
  const switchedOff = [];
  const flags = [];
  for (const row of rows.filter(isOn)) {
    const notifNo = text(row.notifNo);
    // a row with no date comes from a notification iCAFFE has since emptied; before 2021 its five years are over
    const oldUndated =
      !text(row.notifDate) && !keptUndated.has(notifNo) && Number(notifNo.slice(-4)) <= data.undatedOverUpTo;
    if (ended.has(notifNo) || oldUndated) {
      const why = ended.get(notifNo) || 'over five years old, no longer in iCAFFE';
      switchedOff.push(changeOf(ADD_TABLE, row, { isActive: 0 }, `${label(row)} (${why})`));
      continue;
    }
    const amount = data.amounts.find(
      ([changedNotif, serialNo, cthSlNo, from]) =>
        changedNotif === notifNo &&
        (!serialNo || serialNo === text(row.serialNo)) &&
        (!cthSlNo || cthSlNo === text(row.cthSlNo)) &&
        sameValue(row.amount, from),
    );
    if (amount) amounts.push(changeOf(ADD_TABLE, row, { amount: amount[4] }, label(row)));
    const given = data.dates[notifNo];
    if (given) dates.push(changeOf(ADD_TABLE, row, given, label(row)));
    // an amount per unit with no percentage is a specific duty, whatever letter the notification was loaded with
    if (text(row.flag).toUpperCase() !== 'S' && !number(row.rate) && number(row.amount))
      flags.push(changeOf(ADD_TABLE, row, { flag: 'S' }, label(row)));
  }
  return [
    ['lines of new notifications to add', missing],
    ['lines with the old amount', amounts],
    ['lines shown as "0%" though the duty is an amount per unit', flags],
    ['lines without the right date / extended date', dates],
    ['lines of ended or replaced notifications to switch off', switchedOff],
  ];
}

/* ---------------------------------------------------------------- drawback */

function drawbackGroups(rows, data) {
  const byCode = groupBy(rows, (row) => text(row.schemeCode));
  const changed = data.change.flatMap(([code, rate, specific, cap, unit]) =>
    (byCode.get(code) || []).filter(isOn).map((row) => {
      const wanted = { drawbackRate: rate, drawbackRateSpec: specific, drawbackCap: cap, drawbackFlag: '' };
      if (unit && !text(row.uqc)) wanted.uqc = unit;
      return changeOf('Drawbacks', row, wanted, code);
    }),
  );
  const missing = data.add
    .filter(([code]) => !byCode.has(code))
    .map(([code, tariffItem, rate, specific, cap, uqc, description, schemeDescription]) =>
      added(
        'Drawbacks',
        {
          tariffItem,
          description,
          schemeDescription,
          schemeCode: code,
          drawbackRate: rate,
          drawbackRateSpec: specific,
          drawbackCap: cap,
          drawbackFlag: '',
          uqc,
          isActive: 1,
        },
        `${code} ${rate}%${cap ? ` cap Rs. ${cap}` : ''} ${description}`,
      ),
    );
  const switchedOff = data.switchOff.flatMap((code) =>
    (byCode.get(code) || []).filter(isOn).map((row) => changeOf('Drawbacks', row, { isActive: 0 }, code)),
  );
  return [
    ['codes with an old rate or cap', changed],
    ['codes missing', missing],
    ['codes Customs has split into new ones, to switch off', switchedOff],
  ];
}

/* ---------------------------------------------------------------- RoDTEP */

function rodtepGroups(rows, data) {
  const byCode = groupBy(rows, (row) => text(row.tariffItem));
  const missing = [];
  const changed = [];
  for (const [code, uqc, rate, cap, rateAA, capAA, description] of data.add) {
    const wanted = { rate, cap, rateAA, capAA, isActive: 1 };
    const have = byCode.get(code);
    if (have)
      changed.push(
        ...have.slice(0, 1).map((row) => changeOf('Rodteps', { ...row, isActive: isOn(row) ? 1 : 0 }, wanted, code)),
      );
    else
      missing.push(
        added(
          'Rodteps',
          { tariffItem: code, description, uqc, ...wanted },
          `${code} ${rate}% (${rateAA}%) ${description}`,
        ),
      );
  }
  const switchedOff = data.switchOff.flatMap((code) =>
    (byCode.get(code) || []).filter(isOn).map((row) => changeOf('Rodteps', row, { isActive: 0 }, code)),
  );
  return [
    ['tariff items missing', missing],
    ['tariff items with another rate', changed],
    ['tariff items no longer in the schedule, to switch off', switchedOff],
  ];
}

/* ---------------------------------------------------------------- unit and leading zero of a tariff line */

function tariffLineGroups(table, codeColumn, rows, data) {
  const unitOf = new Map(
    Object.entries(data.units).flatMap(([unit, codes]) => words(codes).map((code) => [code, unit])),
  );
  const have = new Set(rows.map((row) => text(row[codeColumn])));
  const valid = new Set(words(data.leadingZero));
  const units = [];
  const zeroes = [];
  for (const row of rows) {
    const code = text(row[codeColumn]);
    // 1012100 is 01012100 with its zero lost; where the full code has its own row the short one is left alone
    const full = `0${code}`;
    if (code.length === 7 && valid.has(full) && !have.has(full)) {
      const wanted = { [codeColumn]: full };
      if (unitOf.has(full)) wanted.uqc = unitOf.get(full);
      zeroes.push(changeOf(table, row, wanted, code));
    } else if (unitOf.has(code)) units.push(changeOf(table, row, { uqc: unitOf.get(code) }, code));
  }
  return [
    ['lines with a wrong unit', units],
    ['lines whose code lost its first zero', zeroes],
  ];
}

/* ---------------------------------------------------------------- tariff values, IGST */

function tariffValueGroups(rows, data) {
  const changed = [];
  const missing = [];
  const active = rows.filter(isOn);
  for (const [serialNo, cth, description, tariffValue, uqc] of data.rows) {
    const row = active.find((one) => text(one.cth) === cth && text(one.serialNo) === serialNo);
    // a value entered by hand from a later notification is newer than this list
    if (row && text(row.effectiveDate).slice(0, 10) > data.effectiveDate) continue;
    if (row)
      changed.push(
        changeOf('TariffValueRates', row, { tariffValue, effectiveDate: data.effectiveDate }, `${cth} ${description}`),
      );
    else {
      const values = {
        notifNo: '36/2001',
        serialNo,
        cth,
        description,
        tariffValue,
        currency: 'USD',
        uqc,
        effectiveDate: data.effectiveDate,
        source: 'CBIC',
        isActive: 1,
      };
      missing.push(added('TariffValueRates', values, `${cth} ${description} ${tariffValue}`));
    }
  }
  return [
    [`values older than ${data.notification}`, changed],
    ['values missing', missing],
  ];
}

function igstGroups(headers, lines, data) {
  const missing = data.map(([notifNo, serialNo, tariffHead, effectiveDate, dutyRate, itemDescription, amendedBy]) => {
    const header = headers.find((one) => text(one.notifNo) === notifNo);
    if (
      !header ||
      lines.some(
        (line) =>
          line.headerId === header.id && text(line.serialNo) === serialNo && text(line.tariffHead) === tariffHead,
      )
    )
      return null;
    const values = { serialNo, tariffHead, effectiveDate, headerId: header.id, dutyRate, itemDescription };
    return added(
      'DutyNotifDetails',
      values,
      `${notifNo} S.No. ${serialNo} CTH ${tariffHead} ${dutyRate}% ${itemDescription} (${amendedBy})`,
    );
  });
  return [['serials missing', missing]];
}

/** Everything there is to change, section by section. */
export function planAll(masters, data) {
  const { antiDumping, drawback, rodtep, tariffHeaders, exportPolicies, tariffValues, igstHeaders, igstLines } =
    masters;
  return [
    sectionOf('Anti-dumping duty', [antiDumping], () => antiDumpingGroups(antiDumping, data.antiDumping)),
    sectionOf(`Drawback - ${data.drawback.notification}`, [drawback], () => drawbackGroups(drawback, data.drawback)),
    sectionOf(`RoDTEP - ${data.rodtep.source}`, [rodtep], () => rodtepGroups(rodtep, data.rodtep)),
    sectionOf('Tariff lines (import)', [tariffHeaders], () =>
      tariffLineGroups('TariffHeaders', 'hsnCode', tariffHeaders, data),
    ),
    sectionOf('Tariff lines (export policy)', [exportPolicies], () =>
      tariffLineGroups('ExportPolicies', 'tariffItem', exportPolicies, data),
    ),
    sectionOf(`Tariff values - ${data.tariffValues.notification}`, [tariffValues], () =>
      tariffValueGroups(tariffValues, data.tariffValues),
    ),
    sectionOf('IGST', [igstHeaders, igstLines], () => igstGroups(igstHeaders, igstLines, data.igst)),
  ];
}
