// Air consol manifest (CGM) for ICES 1.5: the checks before a file is made, the .cgm file itself (message CMCHI01)
// and the reply customs sends back (CHCMI02).
// Source: "ICES 1.5 Customs - Airline and Consol Agent Message Exchange" (ICEGATE), section 6.1.
//
// The file:
//   HREC  header, the same 12 fields the .sb / .be flat files carry
//   <consoligm>
//   <consmaster>   one line, 15 fields: the MAWB
//   <END-consmaster>
//   <conshouse>    one line per HAWB, 17 fields
//   <END-conshouse>
//   <END-consoligm>
//   TREC  trailer with the control number of the header
// Fields are separated by ASCII 29 and every line ends with one too, as in the sample of the document. (Its text says
// "ASCII 28" but prints the 29 sign, and 29 is what our accepted .sb / .be files use.) Dates are DDMMYYYY, the weight
// is in KGS, the MAWB number has no dash.

const GS = '\x1d';
const LINE_END = '\r\n';
const MESSAGE_ID = 'CMCHI01';
const MAX_PACKAGES = 99999999; // N 8
const MAX_WEIGHT = 999999.999; // N 9,3
const DESCRIPTION_LENGTH = 30;
const WEIGHT_TOLERANCE_PERCENT = 10; // error 034

export const SHIPMENT_TYPES = { T: 'Total', P: 'Part shipment', S: 'Split shipment' };
export const FILE_KINDS = { F: 'Fresh', S: 'Supplementary', A: 'Amendment', D: 'Delete' };

// what customs answers in the reply, by code (the list of the document, in its own words)
export const REPLY_ERRORS = {
  '000': 'Submitted Job Successfully',
  '001': 'Message Type can be F/A only',
  '002': 'Consol not submitted. Amendment can not be filed',
  '003': 'Master has already been submitted, Go for Amendment',
  '004': 'CARN no is null',
  '005': 'CARN Number / Airline Code not Registered',
  '006': 'Master Airway Bill No is NULL',
  '007': 'Master No. has wrong airline code',
  '008': 'Master No. has wrong check digit',
  '009': 'Master No. has wrong airline code / check digit',
  '010': 'Master No. has special character',
  '011': 'Master No. has wrong airline code / special character exists',
  '012': 'Master No. has wrong check digit / special character exists',
  '013': 'Master No. has wrong check digit / airline code / special character exists',
  '014': 'Port of Origin is null',
  '015': 'Port of Origin not valid in consol master',
  '016': 'Port of Destination is null',
  '017': 'Port of Destination not valid in consol master',
  '018': 'Total Package in consol master cannot be NULL or Zero / Negative',
  '019': 'Gross weight cannot be NULL or Zero / Negative',
  '020': 'Item Description cannot be NULL',
  '021': 'Message Type can be F/S/A/D only',
  '022': 'House Airway Bill Number NULL',
  '023': 'House contains Special Characters',
  '024': 'Port of Origin is null in house',
  '025': 'Port of Origin not valid in consol house',
  '026': 'Port of Destination is null in house',
  '027': 'Port of Destination not valid in consol house',
  '028': 'Total Packages is NULL / Zero / Negative in house',
  '029': 'Gross Weight is Null / Zero / Negative in house',
  '030': 'Item Description cannot be Null in house',
  '031': 'Submission Mode is Not valid in house',
  '032': 'Duplicate House Detail found in house',
  '033': 'No of Packages at consol master can not be more than consol Houses',
  '034': 'Diff of Gross wt is more / less 10% between Master and Houses Levels',
  '035': 'House level Data is not there for this job',
  '036': 'Late Submission - Amendment put for Approval',
  '037': 'Multiple lines in IGM is there, modify the job',
  '038': 'MAWB Date can not be null',
  '039': 'HAWB Date can not be null',
};
// a late filing is taken by customs and sent for approval: it is not a refusal
const ACCEPTED_CODES = new Set(['000', '036']);

const text = (value) => (value === undefined || value === null ? '' : String(value)).trim();
const upper = (value) => text(value).toUpperCase();
const fileField = (value) => text(value).replace(/[\x1c\x1d\r\n]+/g, ' ');

/** YYYY-MM-DD (or DD-MM-YYYY / DD/MM/YYYY) -> DDMMYYYY; '' when it is not a date. */
export function fileDate(value) {
  const day = text(value);
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (parts) return parts[3] + parts[2] + parts[1];
  parts = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(day);
  if (parts) return parts[1].padStart(2, '0') + parts[2].padStart(2, '0') + parts[3];
  return '';
}

/** DDMMYYYY of a reply -> YYYY-MM-DD; '' when it is not a date. */
export function replyDate(value) {
  const parts = /^(\d{2})(\d{2})(\d{4})$/.exec(text(value).replace(/[-/.]/g, ''));
  return parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : '';
}

/** The MAWB number as the file wants it: digits only. */
export const mawbDigits = (value) => text(value).replace(/[\s-]/g, '');

/** Why an MAWB number is not good, or '' (11 digits; the 8th of the serial is the first 7 modulo 7). */
export function mawbProblem(value) {
  const digits = mawbDigits(value);
  if (!digits) return 'MAWB number is missing';
  if (!/^\d+$/.test(digits)) return 'MAWB number may hold digits only (no letters or signs)';
  if (digits.length !== 11) return 'MAWB number has 11 digits: 3 of the airline and 8 of the serial';
  const checkDigit = Number(digits.slice(3, 10)) % 7;
  if (checkDigit !== Number(digits[10])) return `MAWB number has a wrong check digit: it should end in ${checkDigit}`;
  return '';
}

const number = (value) => (text(value) === '' ? NaN : Number(value));
const weightText = (value) => (Number.isFinite(number(value)) ? number(value).toFixed(3) : '');
const packagesText = (value) => (Number.isFinite(number(value)) ? String(Math.trunc(number(value))) : '');
const isPort = (value) => /^[A-Z]{3}$/.test(upper(value));
const isDate = (value) => fileDate(value) !== '';

function portProblems(row, where, codes) {
  const problems = [];
  if (!text(row.originPort)) problems.push({ code: codes[0], message: `${where}: port of origin is missing` });
  else if (!isPort(row.originPort))
    problems.push({ code: codes[1], message: `${where}: port of origin must be the 3-letter airport code` });
  if (!text(row.destinationPort))
    problems.push({ code: codes[2], message: `${where}: port of destination is missing` });
  else if (!isPort(row.destinationPort))
    problems.push({ code: codes[3], message: `${where}: port of destination must be the 3-letter airport code` });
  return problems;
}

function cargoProblems(row, where, codes) {
  const problems = [];
  const packages = number(row.totalPackages);
  if (!(packages > 0) || !Number.isInteger(packages) || packages > MAX_PACKAGES)
    problems.push({ code: codes[0], message: `${where}: packages must be a whole number above 0` });
  const weight = number(row.grossWeight);
  if (!(weight > 0) || weight > MAX_WEIGHT)
    problems.push({ code: codes[1], message: `${where}: gross weight (kg) must be above 0` });
  if (!text(row.itemDescription)) problems.push({ code: codes[2], message: `${where}: item description is missing` });
  else if (text(row.itemDescription).length > DESCRIPTION_LENGTH)
    problems.push({
      code: codes[2],
      message: `${where}: item description is longer than ${DESCRIPTION_LENGTH} letters`,
    });
  return problems;
}

function masterProblems(manifest) {
  const problems = [];
  const agent = upper(manifest.consolAgentId);
  if (!agent) problems.push({ code: '004', message: 'Consol agent ID (CARN) is missing' });
  else if (!/^[A-Z0-9]{1,16}$/.test(agent))
    problems.push({ code: '005', message: 'Consol agent ID (CARN) may hold letters and digits only, 16 at most' });
  if (!/^[A-Z0-9]{6}$/.test(upper(manifest.customHouse)))
    problems.push({ code: '', message: 'Custom house code must have 6 letters / digits, e.g. INDEL4' });
  if (!text(manifest.icegateId)) problems.push({ code: '', message: 'ICEGATE ID (the sender of the file) is missing' });
  const mawb = mawbProblem(manifest.mawbNo);
  if (mawb) problems.push({ code: mawbDigits(manifest.mawbNo) ? '008' : '006', message: mawb });
  if (!isDate(manifest.mawbDate)) problems.push({ code: '038', message: 'MAWB date is missing' });
  if (text(manifest.flightOriginDate) && !isDate(manifest.flightOriginDate))
    problems.push({ code: '', message: 'Flight origin date is not a date' });
  if (text(manifest.igmNo) && !/^\d{1,7}$/.test(text(manifest.igmNo)))
    problems.push({ code: '', message: 'IGM number may hold digits only, 7 at most' });
  if (text(manifest.igmDate) && !isDate(manifest.igmDate))
    problems.push({ code: '', message: 'IGM date is not a date' });
  if (!SHIPMENT_TYPES[upper(manifest.shipmentType)])
    problems.push({ code: '', message: 'MAWB: shipment type must be T, P or S' });
  problems.push(...portProblems(manifest, 'MAWB', ['014', '015', '016', '017']));
  problems.push(...cargoProblems(manifest, 'MAWB', ['018', '019', '020']));
  return problems;
}

function houseProblems(house, index) {
  const where = `HAWB line ${index + 1}${text(house.hawbNo) ? ' (' + upper(house.hawbNo) + ')' : ''}`;
  const problems = [];
  if (!text(house.hawbNo)) problems.push({ code: '022', message: `${where}: HAWB number is missing` });
  else if (!/^[A-Z0-9]{1,20}$/.test(upper(house.hawbNo)))
    problems.push({ code: '023', message: `${where}: HAWB number may hold letters and digits only, 20 at most` });
  if (!isDate(house.hawbDate)) problems.push({ code: '039', message: `${where}: HAWB date is missing` });
  if (!SHIPMENT_TYPES[upper(house.shipmentType)])
    problems.push({ code: '031', message: `${where}: shipment type must be T, P or S` });
  problems.push(...portProblems(house, where, ['024', '025', '026', '027']));
  problems.push(...cargoProblems(house, where, ['028', '029', '030']));
  return problems.map((problem) => ({ ...problem, line: index + 1 }));
}

function totalsFindings(manifest, houses) {
  const errors = [];
  const warnings = [];
  // without a house line there is nothing to compare: "no HAWB line" already says what is wrong
  if (!houses.length) return { errors, warnings, housePackages: 0, houseWeight: 0 };
  const housePackages = houses.reduce((sum, house) => sum + (number(house.totalPackages) || 0), 0);
  const houseWeight = houses.reduce((sum, house) => sum + (number(house.grossWeight) || 0), 0);
  const masterPackages = number(manifest.totalPackages) || 0;
  const masterWeight = number(manifest.grossWeight) || 0;
  if (masterPackages !== housePackages) {
    warnings.push({
      code: '033',
      message: `Packages: the MAWB says ${masterPackages}, the HAWB lines add up to ${housePackages}`,
    });
  }
  if (masterWeight > 0) {
    const percent = (Math.abs(masterWeight - houseWeight) / masterWeight) * 100;
    if (percent > WEIGHT_TOLERANCE_PERCENT) {
      const finding = {
        code: '034',
        message: `Gross weight: the MAWB says ${masterWeight.toFixed(3)} kg, the HAWB lines add up to ${houseWeight.toFixed(3)} kg (${percent.toFixed(1)}% apart, customs allows ${WEIGHT_TOLERANCE_PERCENT}%)`,
      };
      // a part or split shipment brings only some of the houses, so there the difference is only pointed out
      if (upper(manifest.shipmentType) === 'T') errors.push(finding);
      else warnings.push(finding);
    }
  }
  return { errors, warnings, housePackages, houseWeight };
}

/**
 * The checks customs runs on a consol manifest, run here first: { errors, warnings, totals }.
 * Each finding has the message and, where customs has one, its reply code. `houses` are the lines that would go.
 */
export function checkManifest(manifest, houses = []) {
  const errors = masterProblems(manifest);
  if (!houses.length)
    errors.push({ code: '035', message: 'There is no HAWB line: a consol manifest needs its houses' });
  houses.forEach((house, index) => errors.push(...houseProblems(house, index)));
  const seen = new Map();
  houses.forEach((house, index) => {
    const hawb = upper(house.hawbNo);
    if (!hawb) return;
    if (seen.has(hawb))
      errors.push({
        code: '032',
        line: index + 1,
        message: `HAWB ${hawb} is there twice (lines ${seen.get(hawb)} and ${index + 1})`,
      });
    else seen.set(hawb, index + 1);
  });
  const totals = totalsFindings(manifest, houses);
  return {
    errors: [...errors, ...totals.errors],
    warnings: totals.warnings,
    totals: { housePackages: totals.housePackages, houseWeight: Number(totals.houseWeight.toFixed(3)) },
  };
}

// the fields every line starts with: the keys customs finds the MAWB by
const keyFields = (type, manifest) => [
  type,
  upper(manifest.consolAgentId),
  upper(manifest.customHouse),
  text(manifest.igmNo),
  fileDate(manifest.igmDate),
  upper(manifest.flightNo).replace(/\s+/g, ''),
  fileDate(manifest.flightOriginDate),
  mawbDigits(manifest.mawbNo),
];

// a delete carries the keys only; the cargo fields stay empty
const cargoFields = (row, type) =>
  type === 'D'
    ? ['', '', '', '', '', '']
    : [
        upper(row.originPort),
        upper(row.destinationPort),
        upper(row.shipmentType),
        packagesText(row.totalPackages),
        weightText(row.grossWeight),
        upper(row.itemDescription).slice(0, DESCRIPTION_LENGTH),
      ];

const fileLine = (fields) => fields.map(fileField).join(GS) + GS;

const masterLine = (type, manifest) =>
  fileLine([...keyFields(type, manifest), fileDate(manifest.mawbDate), ...cargoFields(manifest, type)]);

const houseLine = (type, manifest, house) =>
  fileLine([
    ...keyFields(type, manifest),
    fileDate(manifest.mawbDate),
    upper(house.hawbNo),
    fileDate(house.hawbDate),
    ...cargoFields(house, type),
  ]);

const twoDigits = (value) => String(value).padStart(2, '0');

/** <custom house> + <consol agent code> + <unique no> + .cgm - the name the document asks for. */
export const cgmFileName = (manifest, uniqueNo) =>
  `${upper(manifest.customHouse)}${upper(manifest.consolAgentId)}${String(uniqueNo).padStart(4, '0')}.cgm`;

/**
 * The text of a .cgm file.
 *   masterType: the message type of the MAWB line (F / A / D), or '' to leave the MAWB line out
 *   houses: [{ type: 'F' | 'S' | 'A' | 'D', house }] in the order they go
 *   controlNo: the number in the header and the trailer; now: the time written in the header
 */
export function writeCgm(manifest, { masterType, houses = [], controlNo, now = new Date(), test = false }) {
  const header = [
    'HREC',
    'ZZ',
    text(manifest.icegateId),
    'ZZ',
    upper(manifest.customHouse),
    'ICES1_5',
    test ? 'T' : 'P',
    '',
    MESSAGE_ID,
    text(controlNo),
    `${now.getFullYear()}${twoDigits(now.getMonth() + 1)}${twoDigits(now.getDate())}`,
    twoDigits(now.getHours()) + twoDigits(now.getMinutes()),
  ]
    .map(fileField)
    .join(GS);
  const lines = [header, '<consoligm>'];
  if (masterType) lines.push('<consmaster>', masterLine(masterType, manifest), '<END-consmaster>');
  if (houses.length) {
    lines.push('<conshouse>');
    for (const { type, house } of houses) lines.push(houseLine(type, manifest, house));
    lines.push('<END-conshouse>');
  }
  lines.push('<END-consoligm>', ['TREC', text(controlNo)].join(GS));
  return lines.join(LINE_END) + LINE_END;
}

const codesIn = (field) => [...new Set(text(field).match(/\b\d{3}\b/g) || [])];

/**
 * Reads the reply of customs (CHCMI02, file .ack): one line per MAWB / HAWB with 12 fields -
 * custom house, IGM no, IGM date, flight no, flight origin date, MAWB no, MAWB date, HAWB no, HAWB date, amend no,
 * amend date, error code(s).
 * Returns { lines: [{ mawbNo, hawbNo, igmNo, igmDate, amendNo, amendDate, codes, accepted, errors }], accepted,
 * igmNo, igmDate, errors }. `accepted` is true when every line was taken (000, or 036 = late, sent for approval).
 * Throws when the text holds no reply line at all.
 */
export function readCgmReply(replyText) {
  const lines = [];
  for (const raw of String(replyText || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('<') || /^(HREC|TREC)/.test(line)) continue;
    // ASCII 29 is the separator; a reply saved through a text editor may show it as ^] or carry ASCII 28
    const fields = line.split(/\x1d|\x1c|\^\]/).map((field) => field.trim());
    if (fields.length < 8) continue;
    const codes = codesIn(fields[11] !== undefined ? fields[11] : fields[fields.length - 1]);
    if (!codes.length) continue;
    lines.push({
      customHouse: fields[0],
      igmNo: fields[1],
      igmDate: replyDate(fields[2]),
      mawbNo: mawbDigits(fields[5]),
      hawbNo: upper(fields[7]),
      amendNo: fields[9] || '',
      amendDate: replyDate(fields[10]),
      codes,
      accepted: codes.every((code) => ACCEPTED_CODES.has(code)),
      errors: codes
        .filter((code) => !ACCEPTED_CODES.has(code) || code === '036')
        .map((code) => ({ code, text: REPLY_ERRORS[code] || 'Code ' + code })),
    });
  }
  if (!lines.length)
    throw new Error('This does not look like a consol manifest reply: no line with a reply code was found');
  const withIgm = lines.find((line) => /^\d+$/.test(line.igmNo) && Number(line.igmNo) > 0);
  return {
    lines,
    accepted: lines.every((line) => line.accepted),
    igmNo: withIgm ? withIgm.igmNo : '',
    igmDate: withIgm ? withIgm.igmDate : '',
    errors: lines.flatMap((line) => line.errors.map((error) => ({ hawbNo: line.hawbNo, ...error }))),
  };
}
