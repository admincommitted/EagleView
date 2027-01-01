// Works out what scripts/mastersUpdate.js has to change: the rows of the masters on one side, the lists of
// scripts/data/mastersUpdate.json on the other. No database here, so tests can run it on plain rows.
//
// A plan is a list of sections; a section has groups; a group has changes. A change with an id updates that row, one
// without an id adds a row. `before` keeps the old values for the log. The tables of the trade agreements are one change
// each: all old lines out, all new lines in (tradeAgreementPlan.js).
import { tradeAgreementGroups } from './tradeAgreementPlan.js';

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

/** The rows to switch off when only the best one (highest worth, then the oldest) is to stay. */
const keepOne = (rows, worthOf) =>
  [...rows].sort((a, b) => worthOf(b) - worthOf(a) || Number(a.id) - Number(b.id)).slice(1);

/* ---------------------------------------------------------------- anti-dumping duty */

const RSP_NOTIFICATION = '049/2008';
const ADD_TABLE = 'AddDutyRates';
const ADD_COLUMNS = ['serialNo', 'cthSlNo', 'cth', 'originCountry', 'exportCountry', 'amount', 'uqc', 'memorandum'];
const addKey = (row) =>
  ADD_COLUMNS.slice(0, 5)
    .map((name) => text(row[name]))
    .join('~');
// a duty that is a share of the CIF value is written "17%" in the data, where the other rows have their amount
const percentOf = (amount) => (/^\d+(\.\d+)?%$/.test(text(amount)) ? parseFloat(text(amount)) : null);

function antiDumpingGroups(rows, data) {
  const byNotification = groupBy(rows, (row) => text(row.notifNo));
  const label = (row) => `${row.notifNo} S.No. ${text(row.serialNo)}/${text(row.cthSlNo)} CTH ${row.cth}`;

  const missing = [];
  for (const notification of data.add) {
    const have = new Set((byNotification.get(notification.notifNo) || []).map(addKey));
    for (const line of notification.rows) {
      const row = Object.fromEntries(ADD_COLUMNS.map((name, index) => [name, line[index] === '' ? null : line[index]]));
      if (have.has(addKey(row))) continue;
      // an amount per unit is a specific duty in US dollars; a share of the CIF value is a rate and has no amount
      const percent = percentOf(row.amount);
      const values = {
        notifNo: notification.notifNo,
        notifDate: notification.notifDate,
        ...row,
        ...(percent === null
          ? { flag: 'S', rate: 0, currency: 'USD' }
          : { flag: 'A', rate: percent, amount: 0, uqc: null, currency: null }),
        factor: 1,
        isActive: 1,
      };
      const amountText = values.amount ? `${values.amount} USD/${values.uqc}` : 'nil';
      const duty = percent === null ? amountText : `${percent}% of the CIF value`;
      missing.push(added(ADD_TABLE, values, `${label(values)}: ${duty}`));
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

/* ---------------------------------------------------------------- countervailing duty */

const CVD_TABLE = 'CvdDutyRates';
const cvdKey = (row) => [row.notifNo, row.itemSlNo, row.cth].map(text).join('~');

/**
 * Countervailing duty notifications the Duty Lists do not have. A row of the data is [S.No. in the notification's
 * table, its headings, country of origin, country of export, rate, producer, a note of its own]: every heading gets
 * a line. What the rate is (a share of the CIF value, an amount per unit) and the goods are said once for the
 * notification. A line that is there is never touched.
 */
function countervailingGroups(rows, data) {
  const have = new Set(rows.map(cvdKey));
  const missing = [];
  for (const { notifNo, calcMethod, description, rows: lines } of data.add) {
    for (const [itemSlNo, heads, originCountry, exportCountry, rate, producer, note] of lines) {
      for (const cth of words(heads)) {
        const values = {
          notifNo,
          serialNo: '1',
          itemSlNo,
          suppSlNo: '1',
          cth,
          originCountry: originCountry || null,
          exportCountry: exportCountry || null,
          rate,
          calcMethod,
          description: note ? `${description} - ${note}` : description,
          exporter: '',
          producer,
          source: 'CBIC',
          isActive: 1,
        };
        if (have.has(cvdKey(values))) continue;
        missing.push(
          added(CVD_TABLE, values, `${notifNo} S.No. ${itemSlNo} CTH ${cth} ${producer}: ${rate} (${calcMethod})`),
        );
      }
    }
  }
  return [['lines of notifications to add', missing]];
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
  // A code loaded twice is offered twice on the job. Rows that say exactly the same (after the changes above) keep one:
  // the one with a unit, else the oldest. Rows that differ are left for a person to decide.
  const newRates = new Map(data.change.map(([code, rate, specific, cap]) => [code, [rate, specific, cap]]));
  const ended = new Set(data.switchOff);
  const repeated = [...byCode].flatMap(([code, list]) => {
    if (!code || ended.has(code)) return [];
    const sameRates = groupBy(list.filter(isOn), (row) =>
      (newRates.get(code) || [row.drawbackRate, row.drawbackRateSpec, row.drawbackCap]).map(number).join('~'),
    );
    return [...sameRates.values()].flatMap((rows) =>
      keepOne(rows, (row) => (text(row.uqc) ? 1 : 0)).map((row) => changeOf('Drawbacks', row, { isActive: 0 }, code)),
    );
  });
  return [
    ['codes with an old rate or cap', changed],
    ['codes missing', missing],
    ['codes Customs has split into new ones, to switch off', switchedOff],
    ['codes that are there twice with the same rate, the second to switch off', repeated],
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
  // The unit DGFT's schedule prints for the line (footwear in pairs, refractory bricks in tonnes, two kinds of wood
  // chips in tonnes at Rs 400 a tonne). The RoDTEP tab works out the claim in this unit, so a wrong one gives a wrong
  // estimate. Only the lines of data.units are touched; a line switched off is left as it is.
  const unitOf = new Map(
    Object.entries(data.units || {}).flatMap(([unit, codes]) => words(codes).map((code) => [code, unit])),
  );
  const units = rows
    .filter((row) => isOn(row) && unitOf.has(text(row.tariffItem)))
    .map((row) => changeOf('Rodteps', row, { uqc: unitOf.get(text(row.tariffItem)) }, text(row.tariffItem)));
  return [
    ['tariff items missing', missing],
    ['tariff items with another rate', changed],
    ['tariff items no longer in the schedule, to switch off', switchedOff],
    ['tariff items with a wrong unit', units],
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

/* ---------------------------------------------------------------- codes that have left the tariff */

// an empty mark is an ordinary line: only a line marked old (0 / false) is no longer offered
const stillOffered = (row) => row.isActive === null || row.isActive === undefined || isOn(row);

/**
 * A tariff code that is no longer in the customs tariff is marked old (isActive 0). The line stays, because old jobs
 * carry it, but new jobs are not offered it. The codes are those of data.old and no others: each was looked up one by
 * one and is in neither the import tariff nor the export RITC list (data.source says where and when). A code RoDTEP is
 * still paid on is left alone even when it is in the list, and so is a line already marked.
 */
function oldTariffLineGroups(rows, rodtepRows, data) {
  if (!data) return [];
  const gone = new Set(words(data.old));
  const paid = new Set((rodtepRows || []).filter(isOn).map((row) => text(row.tariffItem)));
  const marked = rows
    .filter((row) => gone.has(text(row.hsnCode)) && !paid.has(text(row.hsnCode)) && stillOffered(row))
    .map((row) => ({
      table: 'TariffHeaders',
      id: row.id,
      values: { isActive: 0 },
      before: { isActive: row.isActive ?? null },
      label: `${text(row.hsnCode)}: marked old`,
    }));
  return [['tariff codes no longer in the customs tariff, to mark as old', marked]];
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

/* ---------------------------------------------------------------- serials of the customs exemption notifications */

const lineKey = (headerId, serialNo, tariffHead) =>
  [headerId, text(serialNo).toUpperCase(), text(tariffHead).replace(/\s/g, '')].join('~');

/** Serials that BEs are filed under and the Notification master does not have; nothing that is there is touched. */
function customSerialGroups(headers, lines, data) {
  const have = new Set(lines.map((line) => lineKey(line.headerId, line.serialNo, line.tariffHead)));
  const missing = data.flatMap(
    ({ notifNo, serialNo, heads, effectiveDate, dutyRate, conditionNo, description, source }) => {
      const header = headers.find((one) => text(one.notifNo) === notifNo);
      if (!header) return [];
      // no heading = "any chapter", as the master keeps it
      return (heads.length ? heads : [null])
        .filter((head) => !have.has(lineKey(header.id, serialNo, head)))
        .map((tariffHead) =>
          added(
            'DutyNotifDetails',
            {
              serialNo,
              tariffHead,
              effectiveDate,
              headerId: header.id,
              dutyRate,
              conditionNo,
              itemDescription: description,
            },
            `${notifNo} S.No. ${serialNo} ${tariffHead ? `CTH ${tariffHead}` : 'any chapter'} ${dutyRate}% ${description} (${source})`,
          ),
        );
    },
  );
  return [['serials missing', missing]];
}

/**
 * Notifications and serials that iCAFFE has and the Notification master does not. The first loading left out every
 * serial that has no tariff heading ("any chapter"), so they could not be picked on a BE. Only missing ones are added.
 */
function notificationLineGroups(headers, lines, data) {
  const headerOf = (type, notifNo) => headers.find((one) => text(one.type) === type && text(one.notifNo) === notifNo);
  const have = new Set(lines.map((line) => lineKey(line.headerId, line.serialNo, line.tariffHead)));
  // A heading that was loaded wrongly for a serial (the notification prints another one) is put right on the line
  // that is there. Where the right heading already has its own line the wrong one is left for a person to look at.
  const corrected = (data.wrongHeads || []).flatMap(([type, notifNo, serialNo, wrong, right]) => {
    const header = headerOf(type, notifNo);
    if (!header || have.has(lineKey(header.id, serialNo, right))) return [];
    const wrongKey = lineKey(header.id, serialNo, wrong);
    const found = lines.filter(
      (line) => line.id && lineKey(line.headerId, line.serialNo, line.tariffHead) === wrongKey,
    );
    if (found.length) have.add(lineKey(header.id, serialNo, right));
    return found.map((line) =>
      changeOf('DutyNotifDetails', line, { tariffHead: right }, `${type} ${notifNo} S.No. ${serialNo}`),
    );
  });
  const newHeaders = [];
  const missing = [];
  const wanted = [
    ...data.notificationLines,
    ...data.antiDumpingHeaders.map(([notifNo, date]) => ({ type: 'ADD', notifNo, date, lines: [] })),
  ];
  for (const { type, notifNo, date, lines: serials } of wanted) {
    const header = headerOf(type, notifNo);
    if (!header)
      newHeaders.push(
        added('DutyNotifHeaders', { type, notifNo, effectiveDate: date, isActive: 1 }, `${type} ${notifNo}`),
      );
    // a fifth entry is the description, where the notification gives the serial to some goods of the heading only
    for (const [serialNo, effectiveDate, dutyRate, heads, description] of serials) {
      for (const tariffHead of heads ? words(heads) : [null]) {
        if (header && have.has(lineKey(header.id, serialNo, tariffHead))) continue;
        const values = {
          serialNo,
          tariffHead,
          effectiveDate,
          headerId: header ? header.id : null,
          dutyRate,
          conditionNo: '',
          itemDescription: description || '',
        };
        const shown = `${type} ${notifNo} S.No. ${serialNo} ${tariffHead ? `CTH ${tariffHead}` : 'any chapter'}`;
        const rateText = dutyRate === null ? 'rate not given' : `${dutyRate}%`;
        missing.push({
          ...added('DutyNotifDetails', values, `${shown} ${rateText}`),
          // the header is made in the same run: its id is looked up when the line is written
          ...(header ? {} : { header: { type, notifNo } }),
        });
      }
    }
  }
  return [
    ['notifications missing', newHeaders],
    ['lines with a wrong tariff heading', corrected],
    ['serials missing', missing],
  ];
}

/* ---------------------------------------------------------------- notification lines that are there twice */

// what a line says besides which serial and heading it is
const LINE_TEXTS = ['itemDescription', 'conditionNo', 'dutyFlag', 'dutyUqc', 'cvdFlag', 'cvdUqc', 'subType'];
// 0 is how the table keeps "none" in these; in dutyRate 0 is a rate of its own (nil duty), so it is not in this list
const LINE_AMOUNTS = ['dutyAmount', 'cvdRate', 'cvdAmount'];
const LINE_SWITCHES = ['isConditional', 'countryFlag'];
const isBlank = (value) => value === null || value === undefined || text(value) === '';

/** What a line says, column by column; null where it says nothing. */
function lineContent(row) {
  const says = { effectiveDate: isBlank(row.effectiveDate) ? null : text(row.effectiveDate).slice(0, 10) };
  says.dutyRate = isBlank(row.dutyRate) ? null : number(row.dutyRate);
  for (const name of LINE_TEXTS) says[name] = isBlank(row[name]) ? null : text(row[name]);
  for (const name of LINE_AMOUNTS) says[name] = number(row[name]) || null;
  for (const name of LINE_SWITCHES) says[name] = row[name] === true || Number(row[name]) === 1 ? true : null;
  return says;
}

/**
 * The same serial and heading of one notification, loaded two or three times. One copy stays: the one that says the
 * most (a rate, a condition ...), the oldest of them. Another copy is taken out only when it says nothing the copy
 * that stays does not say too. Copies that disagree - two different rates, say - are all left as they are, for a
 * person to settle. These are the only rows the masters update ever removes; each is kept whole in the log.
 */
function repeatedLineGroups(rows) {
  const copies = groupBy(rows, (row) =>
    [row.headerId, text(row.serialNo), text(row.tariffHead), text(row.specificSeries)].join('~'),
  );
  const extra = [];
  for (const group of copies.values()) {
    if (group.length < 2) continue;
    const said = new Map(group.map((row) => [row, lineContent(row)]));
    const filled = (row) => Object.values(said.get(row)).filter((value) => value !== null).length;
    const [stays, ...others] = [...group].sort((a, b) => filled(b) - filled(a) || Number(a.id) - Number(b.id));
    const full = said.get(stays);
    for (const row of others) {
      const adds = Object.entries(said.get(row)).some(([name, value]) => value !== null && value !== full[name]);
      if (adds) continue;
      const { headerType, headerNotifNo, copies: _copies, ...before } = row;
      const head = text(row.tariffHead) ? `CTH ${text(row.tariffHead)}` : 'any chapter';
      extra.push({
        table: 'DutyNotifDetails',
        id: row.id,
        remove: true,
        before,
        label: `${text(headerType)} ${text(headerNotifNo)} S.No. ${text(row.serialNo)} ${head}: extra copy (row ${row.id}; row ${stays.id} stays)`,
      });
    }
  }
  return [['extra copies of a line, to take out', extra]];
}

/** RSP lines with the right rate but without the notification and serial the BE asks for. */
function rspGroups(rows, data) {
  const byCode = groupBy(rows, (row) => text(row.cethCode));
  const blank = data.rsp.flatMap(([code, serialNo, rate]) =>
    (byCode.get(code) || [])
      .filter((row) => !text(row.notificationNo) && sameValue(row.abatementRate, rate))
      .map((row) => changeOf('RspAbatements', row, { notificationNo: RSP_NOTIFICATION, serialNo }, code)),
  );
  return [['lines without their notification and serial', blank]];
}

const AIRLINE_DETAILS = [
  'commRate',
  'commType',
  'accountNo',
  'pan',
  'contact',
  'city',
  'state',
  'country',
  'trackingUrl',
];

/** An airline that is there twice (same prefix): the one with fewer details is marked INACTIVE. */
function airlineGroups(rows, data) {
  const isActive = (row) => text(row.status).toUpperCase() !== 'INACTIVE';
  const byPrefix = groupBy(rows.filter(isActive), (row) => text(row.prefix));
  const repeated = data.repeatedPrefixes.flatMap((prefix) =>
    keepOne(byPrefix.get(prefix) || [], (row) => AIRLINE_DETAILS.filter((name) => text(row[name])).length).map((row) =>
      changeOf('Airlines', row, { status: 'INACTIVE' }, `${prefix} ${text(row.name)}`),
    ),
  );
  return [['airlines that are there twice, the second to switch off', repeated]];
}

/** Everything there is to change, section by section. */
export function planAll(masters, data, notifications, agreements) {
  const { antiDumping, drawback, rodtep, tariffHeaders, exportPolicies, tariffValues, igstHeaders, igstLines } =
    masters;
  const { customHeaders, customLines, airlines, allHeaders, allLines, rsp, repeatedLines, countervailing } = masters;
  return [
    sectionOf('Anti-dumping duty', [antiDumping], () => antiDumpingGroups(antiDumping, data.antiDumping)),
    sectionOf('Countervailing duty', [countervailing], () =>
      countervailingGroups(countervailing, data.countervailing || { add: [] }),
    ),
    sectionOf(`Drawback - ${data.drawback.notification}`, [drawback], () => drawbackGroups(drawback, data.drawback)),
    sectionOf(`RoDTEP - ${data.rodtep.source}`, [rodtep], () => rodtepGroups(rodtep, data.rodtep)),
    sectionOf('Tariff lines (import)', [tariffHeaders], () =>
      tariffLineGroups('TariffHeaders', 'hsnCode', tariffHeaders, data),
    ),
    sectionOf('Tariff codes that have left the tariff', [tariffHeaders], () =>
      oldTariffLineGroups(tariffHeaders, rodtep, data.oldTariffLines),
    ),
    sectionOf('Tariff lines (export policy)', [exportPolicies], () =>
      tariffLineGroups('ExportPolicies', 'tariffItem', exportPolicies, data),
    ),
    sectionOf(`Tariff values - ${data.tariffValues.notification}`, [tariffValues], () =>
      tariffValueGroups(tariffValues, data.tariffValues),
    ),
    sectionOf('IGST', [igstHeaders, igstLines], () => igstGroups(igstHeaders, igstLines, data.igst)),
    sectionOf('Customs exemption notifications', [customHeaders, customLines], () =>
      customSerialGroups(customHeaders, customLines, data.customSerials),
    ),
    ...(notifications
      ? [
          sectionOf(`Notification master - ${notifications.source}`, [allHeaders, allLines], () =>
            notificationLineGroups(allHeaders, allLines, notifications),
          ),
          sectionOf('RSP', [rsp], () => rspGroups(rsp, notifications)),
        ]
      : []),
    ...(agreements
      ? [
          sectionOf(
            `Trade agreements - ${agreements.source}`,
            [allHeaders, masters.notifCountries, masters.agreementLines],
            () => tradeAgreementGroups(masters, agreements),
          ),
        ]
      : []),
    // read only by the script: a plan made without these rows (the tests' plain masters) has no such section
    ...(repeatedLines === undefined
      ? []
      : [
          sectionOf('Notification lines that are there more than once', [repeatedLines], () =>
            repeatedLineGroups(repeatedLines),
          ),
        ]),
    sectionOf('Airlines', [airlines], () => airlineGroups(airlines, data.airlines)),
  ];
}
