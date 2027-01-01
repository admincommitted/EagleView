// The rates of the trade agreements (Australia, New Zealand, United Kingdom, Iceland, Norway, Switzerland).
//
// Every 1 January the next tranche comes as a notification that puts a whole new table in place of the old one, and the
// serial numbers move with it: in 2027 the Australian table went from 8,638 to 8,693 serials. Correcting only the rates
// would leave right rates on wrong serials, so the lines of such a table go out together and the new ones come in.
// The lists are in scripts/data/tradeAgreementRates.json. No database here, so tests can run it on plain rows.
//
// One entry of a table is one serial, in the order of the notification:
//   "03011900|4.3"                         tariff item(s) | BCD
//   "31021010|0;1.67"                      tariff item(s) | BCD;AIDC;Health Cess (what is not written is nil)
//   "51112010|7.14 H 46.4 SQM"             7.14% or Rs 46.4 per SQM, whichever is higher (L = whichever is lower)
//   "27160000|S 286 KWH"                   an amount per unit only
//   "55132300|? 12% or Rs 75/KGS or ..."   more than one line of the master can hold: kept in words, without a rate
//   "07041000|4.3|Broccoli"                a third part says which goods, where it is not all of them

const text = (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? '').trim());
const words = (list) =>
  text(list)
    .split(/[\s,]+/)
    .filter(Boolean);
const isOn = (row) => row.isActive === true || Number(row.isActive) === 1;
const sameRate = (one, other) => (one === null || other === null ? one === other : Math.abs(one - other) < 0.005);
const numberOrNull = (value) => (value === null || value === undefined || value === '' ? null : Number(value));
const FLAG_WORD = { H: 'HIGHER', L: 'LOWER' };
const DUTIES = ['BCD', 'AIDC', 'Health Cess'];
const SAMPLES = 3;

/** One duty as it is written in the list -> the columns of a master line, and the words for what a rate cannot say. */
export function readDuty(written) {
  const duty = text(written) || '0';
  if (duty.startsWith('?'))
    return { dutyRate: null, dutyFlag: null, dutyAmount: null, dutyUqc: null, inWords: duty.slice(1).trim() };
  const parts = duty.split(' ');
  if (parts.length === 1 && /^\d+(\.\d+)?$/.test(duty))
    return { dutyRate: Number(duty), dutyFlag: null, dutyAmount: null, dutyUqc: null, inWords: '' };
  if (parts.length === 3 && parts[0] === 'S' && Number(parts[1]) > 0)
    return {
      dutyRate: null,
      dutyFlag: 'SPECIFIC',
      dutyAmount: Number(parts[1]),
      dutyUqc: parts[2],
      inWords: `Rs ${parts[1]}/${parts[2]}`,
    };
  if (parts.length === 4 && FLAG_WORD[parts[1]] && Number(parts[2]) > 0)
    return {
      dutyRate: Number(parts[0]),
      dutyFlag: FLAG_WORD[parts[1]],
      dutyAmount: Number(parts[2]),
      dutyUqc: parts[3],
      inWords: `${parts[0]}% or Rs ${parts[2]}/${parts[3]} whichever is ${FLAG_WORD[parts[1]].toLowerCase()}`,
    };
  throw new Error(`not a duty: "${duty}"`);
}

/** Every line the master has to hold for a notification's tables. */
export function linesOf(notification, effectiveDate) {
  const lines = [];
  const add = (serialNo, heads, rates, note, conditionNo, everyDuty) => {
    DUTIES.forEach((dutyName, place) => {
      if (!notification.duties.includes(dutyName) && !(everyDuty && place < rates.length)) return;
      const { inWords, ...duty } = readDuty(rates[place]);
      // Iceland and Norway keep a line for AIDC and health cess only where there is one
      if (place > 0 && !notification.serialPrefix && duty.dutyRate === 0) return;
      const about = place === 0 ? [inWords, note].filter(Boolean).join(' - ') : '';
      for (const tariffHead of heads)
        lines.push({
          serialNo,
          tariffHead,
          effectiveDate,
          ...duty,
          conditionNo,
          itemDescription: about ? `${dutyName}: ${about}`.slice(0, 250) : dutyName,
        });
    });
  };
  notification.table.forEach((entry, index) => {
    const [heads, duties, note = ''] = entry.split('|');
    add(`${notification.serialPrefix}${index + 1}`, words(heads), duties.split(';'), note, '', false);
  });
  for (const { serialNo, heads, rates, note = '', conditionNo = '' } of notification.otherTables)
    add(serialNo, words(heads), rates, note, conditionNo, true);
  return lines;
}

const COMPARED = [
  'serialNo',
  'tariffHead',
  'effectiveDate',
  'dutyRate',
  'dutyFlag',
  'dutyAmount',
  'dutyUqc',
  'conditionNo',
  'itemDescription',
];
const keyOf = (line) =>
  COMPARED.map((name) => {
    if (name === 'dutyRate') return numberOrNull(line[name]) === null ? 'none' : Number(line[name]).toFixed(2);
    if (name === 'dutyAmount') return Number(line[name] || 0).toFixed(2);
    return text(line[name]);
  }).join('~');

const isBasicDuty = (line) => !/^(AIDC|Health Cess)\b/i.test(text(line.itemDescription));

/** tariff item -> its BCD rates in serial order; what shows an operator which codes change. */
function basicRates(lines) {
  const rates = new Map();
  for (const line of lines.filter(isBasicDuty)) {
    if (!rates.has(line.tariffHead)) rates.set(line.tariffHead, []);
    rates.get(line.tariffHead).push(numberOrNull(line.dutyRate));
  }
  return rates;
}

function rateChanges(before, after) {
  const old = basicRates(before);
  // the first loading wrote a nil rate as "no rate", so the two are taken as the same when they are compared
  const shown = (rate) => rate ?? 0;
  return [...basicRates(after)].flatMap(([head, rates]) => {
    const was = old.get(head);
    if (!was || was.length !== rates.length || rates.every((rate, at) => sameRate(shown(rate), shown(was[at]))))
      return [];
    const at = rates.findIndex((rate, place) => !sameRate(shown(rate), shown(was[place])));
    return [`${head} ${shown(was[at])}% -> ${shown(rates[at])}%`];
  });
}

const count = (number) => number.toLocaleString('en-IN');

/** The groups of the plan. rows = the lines now in the master for these notifications. */
export function tradeAgreementGroups({ allHeaders, notifCountries, agreementLines }, data) {
  const headerOf = (type, notifNo) =>
    allHeaders.find((one) => text(one.type) === type && text(one.notifNo) === notifNo);

  const links = data.countries
    .filter(
      ([notifNo, countryCode]) =>
        !notifCountries.some(
          (row) => text(row.notifNo) === notifNo && text(row.countryCode) === countryCode && isOn(row),
        ),
    )
    .map(([notifNo, countryCode, subtype]) => ({
      table: 'NotifCountryRows',
      values: { notifNo, countryCode, subtype, source: 'MANUAL', isActive: 1 },
      label: `${notifNo} is offered only for goods of ${countryCode}`,
    }));

  const ended = data.ended.flatMap(([type, notifNo, why]) => {
    const header = headerOf(type, notifNo);
    if (!header || !isOn(header)) return [];
    return [
      {
        table: 'DutyNotifHeaders',
        id: header.id,
        values: { isActive: 0 },
        before: { isActive: 1 },
        label: `${type} ${notifNo}: ${why}`,
      },
    ];
  });

  const tables = data.notifications.flatMap((notification) => {
    const header = headerOf('CUSTOM', notification.notifNo);
    if (!header) return [];
    const kept = (notification.keepTables || []).map((start) => new RegExp(start));
    const before = agreementLines.filter(
      (line) => Number(line.headerId) === Number(header.id) && !kept.some((start) => start.test(text(line.serialNo))),
    );
    const after = linesOf(notification, data.effectiveDate);
    const now = before.map(keyOf).sort();
    const wanted = after.map(keyOf).sort();
    if (now.length === wanted.length && now.every((key, at) => key === wanted[at])) return [];
    const changed = rateChanges(before, after);
    const samples = changed.slice(0, SAMPLES).join(', ');
    return [
      {
        table: 'DutyNotifDetails',
        headerId: header.id,
        oldLines: before,
        newLines: after,
        label:
          `${notification.country} ${notification.notifNo} by ${notification.amendedBy}: ${count(before.length)} line(s) out, ${count(after.length)} in` +
          `; BCD changes on ${count(changed.length)} tariff code(s)${samples ? `, e.g. ${samples}` : ''}`,
      },
    ];
  });

  return [
    ['notifications to tie to their country', links],
    ['notifications that have ended, to switch off', ended],
    ['tables to put in place of the old ones (the old lines are kept in a file)', tables],
  ];
}
