// SCMTR Cargo Summary Notification (CSN, message SACHM22): the checks before a file is made, the JSON file itself and
// the reading of what customs answers.
//
// Where this comes from: ICEGATE's "Message Implementation Guide - Notified Sea Carriers other than ASC/ASA" for
// SACHM22, version 1.6 of 14-Aug-2026, with the JSON schemas and sample files it carries inside (the SCE / SCX / SCD
// schema, the SCA schema, the ACK schema, sample declarations and acknowledgements). Field names, what is mandatory,
// the table of which objects a cargo needs and the error numbers are taken from there. No file made here has been
// through ICEGATE yet: the first real one is the proof.
import { errorText } from './csnErrorCodes.js';

export const MESSAGE_ID = 'SACHM22';
export const EVENTS = { IMPORT: 'SCE', EXPORT: 'SCX', AMEND: 'SCA' };
// the version number of the samples: the event of the CSN (entry or exit) and 1102; an amendment keeps its CSN's
export const versionNoFor = (direction) => (direction === 'EXPORT' ? 'SCX1102' : 'SCE1102');
export const FILE_KINDS = { F: 'Fresh', A: 'Amendment' };

export const CARGO_TYPES = { IM: 'Import', EX: 'Export', TR: 'Transit', CG: 'Coastal goods' };
export const CARGO_MOVEMENTS = {
  LC: 'Local clearance',
  TI: 'Transhipment within India',
  TC: 'Transhipment to another country',
  DT: 'Domestic transit',
  FT: 'Foreign transit',
};
export const ITEM_TYPES = { OT: 'Other cargo', GC: 'Government cargo', UB: 'Unaccompanied baggage' };
export const CARGO_NATURES = {
  C: 'Containerised',
  P: 'Packaged',
  CP: 'Part containerised',
  LB: 'Liquid bulk',
  DB: 'Dry bulk',
};
export const PARTY_CODE_TYPES = ['IEC', 'PAN', 'GSN', 'GSD', 'GSG'];
export const EQUIPMENT_TYPES = ['CN', 'BB', 'BL', 'CH', 'DPL', 'TE', 'B', 'W'];
export const LOAD_STATUSES = ['FCL', 'LCL', 'EMP'];
export const TRANSPORT_MODES = { 1: 'Sea', 2: 'Rail', 3: 'Road', 4: 'Air' };
// what the samples of the guide declare for goods that are not dangerous
export const NOT_HAZARDOUS = { unoCd: 'ZZZZZ', imdgCd: 'ZZZ' };

// ---------- which objects a cargo needs ----------
// The "Trade Scenarios Mapping Table" of the guide: for a cargo type, consolidated flag, previous declaration and
// cargo movement, the objects that must be in the file. Customs refuses a file that leaves one out (errors 417-438)
// and one that sends an object the cargo does not call for (errors 457-478), so the file is built from this table.
//   cargo  consolidated  previous  level(M master / H house)  movements  objects
const SCENARIO_ROWS = `
IM S N M LC,DT 23/25/27/28/29/30/32
IM S N M TI 23/25/26/27/28/29/30/32
IM S Y M LC,DT,TI 23/24/25/29
IM H N H LC,DT 41/43/45/46/47/49/51
IM H N H TI 41/43/44/45/46/47/49/51
IM H Y H LC,DT,TI 41/42/46
IM C N M LC,DT 23/25/27/29/30/32
IM C N M TI 23/25/26/27/29/30/32
IM C C M LC,DT 23/24/25/27/29/30/32
IM C C M TI 23/24/25/26/27/29/30/32
IM C C H LC,DT 41/42/43/46/47/49/51
IM C C H TI 41/42/43/44/46/47/49/51
IM C Y M LC,DT,TI 23/24/25/29
IM C Y H LC,DT,TI 41/42/46/47
EX H Y H TI,FT,TC 41/42/46/47/51
EX S S M TI,FT,TC 23/24/25/26/27/28/29/30/32
EX S Y M TI,FT,TC 23/24/25/29/32
EX H S H TI,TC 41/42/43/44/46/47/51
EX H S H FT 41/42/43/45/46/47/49/51
EX C N M TI,FT,TC 23/25/26/27/29/30/32
EX C C M TI,TC 23/24/25/26/27/29/30/32
EX C C M FT 23/24/25/27/29/30/32
EX C C H TI,TC 41/42/43/44/46/47/51
EX C C H FT 41/42/43/46/47/49/51
EX C Y M TI,FT,TC 23/24/25/29/32
EX C Y H TI,FT,TC 41/42/46/47/51
EX H B H TI,TC 41/42/43/44/46/47/51
EX H B H FT 41/42/47/51
TR S N M FT 23/25/26/27/29/30/32
TR S N M TC 23/25/26/27/28/29/30/32
TR S Y M FT,TC 23/24/25/29
TR H N H TC 41/43/44/45/46/47/49/51
TR H Y H TC 41/42/46/47/49/51
TR C N M TC 23/25/26/27/29/30/32
TR C C M TC 23/24/25/26/27/29/30/32
TR C C H TC 41/42/43/44/46/47/49/51
TR C Y M TC 23/24/25/29
TR C Y H TC 41/42/46/47
CG S N M LC,DT 23/25/27/28/29/30/32
CG S N M TI 23/25/26/27/28/29/30/32
CG S Y M LC,DT,TI 23/24/25/29/32
CG H N H LC,DT 41/42/43/45/46/47/49/51
CG H N H TI 41/42/43/44/45/46/47/49/51
CG H Y H LC,DT,TI 41/42/46/47/49/51
CG C N M LC,DT 23/25/27/29/30/32
CG C N M TI 23/25/26/27/29/30/32
CG C C M LC,DT 23/24/25/27/29/30/32
CG C C M TI 23/24/25/26/27/29/30/32
CG C C H LC,DT 41/42/43/46/47/49/51
CG C C H TI 41/42/43/44/46/47/49/51
CG C Y M LC,DT,TI 23/24/25/29/32
CG C Y H LC,DT,TI 41/42/46/47/51`;

// the object numbers of that table -> the blocks of a BL here (23 / 41 is the BL's own reference: always there)
const BLOCK_OF_OBJECT = {
  24: 'prevRef',
  25: 'locCstm',
  26: 'trnshpr',
  27: 'trnsprtDoc',
  28: 'itemDtls',
  29: 'trnsprtEqmt',
  30: 'itnry',
  32: 'trnsprtDocMsr',
  42: 'prevRef',
  43: 'trnsprtDoc',
  44: 'trnshpr',
  45: 'itemDtls',
  46: 'locCstm',
  47: 'trnsprtEqmt',
  49: 'itnry',
  51: 'trnsprtDocMsr',
};
const SCENARIOS = new Map();
for (const row of SCENARIO_ROWS.trim().split('\n')) {
  const [cargo, consolidated, previous, level, movements, objects] = row.split(' ');
  const blocks = objects
    .split('/')
    .map((number) => BLOCK_OF_OBJECT[number])
    .filter(Boolean);
  for (const movement of movements.split(','))
    SCENARIOS.set([cargo, consolidated, previous, level, movement].join('|'), blocks);
}

const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const numberOf = (value) => (text(value) === '' || Number.isNaN(Number(value)) ? null : Number(value));

/** The blocks the guide wants for this BL, or null when it allows no such cargo (errors 115 / 118 of customs). */
export function blocksFor(bl) {
  const key = [
    upper(bl.typOfCrgo),
    upper(bl.consolidated),
    upper(bl.prevDec),
    bl.level === 'H' ? 'H' : 'M',
    upper(bl.crgoMvmt),
  ];
  return SCENARIOS.get(key.join('|')) || null;
}

/** The cargo movements the guide allows for a cargo type, consolidated flag and previous declaration at this level. */
export function movementsFor(bl) {
  const start =
    [upper(bl.typOfCrgo), upper(bl.consolidated), upper(bl.prevDec), bl.level === 'H' ? 'H' : 'M'].join('|') + '|';
  return [...SCENARIOS.keys()].filter((key) => key.startsWith(start)).map((key) => key.slice(start.length));
}

// ---------- dates ----------
const pad = (number) => String(number).padStart(2, '0');
/** 2026-12-20, 20-12-2026 or 20/12/2026 -> 20261220 ('' when it is no date). */
export function fileDate(value) {
  const day = text(value);
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (parts) return parts[1] + parts[2] + parts[3];
  parts = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(day);
  return parts ? parts[3] + pad(parts[2]) + pad(parts[1]) : '';
}
/** 2026-12-20T10:30 -> 20261220T10:30 (a day alone gets no time). */
export function fileDateTime(value) {
  const day = fileDate(value);
  const time = /T(\d{2}):(\d{2})/.exec(text(value));
  return day && time ? `${day}T${time[1]}:${time[2]}` : day;
}
/** 20261220 -> 2026-12-20 ('' when it is no date). */
export function isoDate(value) {
  const parts = /^(\d{4})(\d{2})(\d{2})/.exec(text(value));
  return parts ? `${parts[1]}-${parts[2]}-${parts[3]}` : '';
}
// customs keeps Indian time whatever the clock of the server says
function indianNow(now = new Date()) {
  const shifted = new Date(now.getTime() + 330 * 60000);
  return {
    date: `${shifted.getUTCFullYear()}${pad(shifted.getUTCMonth() + 1)}${pad(shifted.getUTCDate())}`,
    time: `T${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  };
}

// ---------- the checks ----------
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;
const CUSTOM_HOUSE = /^IN[A-Z0-9]{4}$/;
const PLAIN = /^[A-Z0-9]+$/;
const CONTAINER_NO = /^[A-Z]{4}\d{7}$/;
// a port is a UN/LOCODE of 5 (AEJEA) or a custom house code of 6 (INNSA1); the schema takes 5 to 10 characters
const isPortCode = (value) => /^[A-Z0-9]{5,10}$/.test(upper(value));
const detailsOf = (bl) => bl.details || {};
const nameOf = (bl) => `${bl.level === 'H' ? 'HBL' : 'MBL'} ${upper(bl.blNo) || '(no number)'}`;
const liveOnly = (bls) => (bls || []).filter((bl) => bl.state !== 'DELETED');
/** "PAN:AAACC1234D" - the way the guide wants the consolidator's PAN written. */
export const consolidatorPanOf = (value) => {
  const pan = upper(value).replace(/^PAN:/, '');
  return pan ? `PAN:${pan}` : '';
};

const PARTIES = [
  ['consignor', 'Consignor', { name: '131', city: '280', postCode: '132', stateName: '133', stateCode: '134' }],
  ['consignee', 'Consignee', { name: '135', city: '281', postCode: '137', stateName: '138', stateCode: '139' }],
  ['notify', 'Notified party', { name: '140', city: '282', postCode: '141', stateName: '142', stateCode: '143' }],
];

function partyProblems(bl, add) {
  const doc = detailsOf(bl).doc || {};
  const cargo = upper(bl.typOfCrgo);
  for (const [key, label, codes] of PARTIES) {
    // the notified party may be left out: the consignee then stands in for it in the file
    const party = key === 'notify' && !text(doc.notify?.name) ? doc.consignee || {} : doc[key] || {};
    if (!text(party.name)) add(codes.name, `${label} name is missing`);
    if (!text(party.street)) add('06', `${label} address is missing`);
    if (!text(party.city)) add(codes.city, `${label} city is missing`);
    const country = upper(party.country);
    if (key !== 'notify' && !/^[A-Z]{2}$/.test(country))
      add('06', `${label} country code is missing (two letters, IN)`);
    if (country === 'IN') {
      if (!/^\d{2}$/.test(text(party.stateCode)))
        add(codes.stateCode, `${label} is in India: give the two-digit state code`);
      if (!text(party.postCode)) add(codes.postCode, `${label} is in India: give the PIN code`);
    } else if (country && !text(party.stateName)) {
      add(codes.stateName, `${label} is outside India: give the state or province`);
    }
    if (text(party.code) && !PARTY_CODE_TYPES.includes(upper(party.codeType)))
      add(key === 'consignor' ? '39' : '136', `${label} code needs its type (${PARTY_CODE_TYPES.join(' / ')})`);
  }
  if (['IM', 'CG'].includes(cargo) && !text(doc.consignee?.code))
    add('340', 'Consignee code (IEC, else PAN) is needed for this cargo');
  if (['EX', 'CG'].includes(cargo) && upper(bl.consolidated) !== 'C' && !text(doc.consignor?.code))
    add('342', 'Consignor code (IEC) is needed for this cargo');
  if (!isPortCode(doc.prtOfAcptCdd))
    add('37', 'Port of acceptance (loading) code is missing or too short (AEJEA, INNSA1)');
  if (!isPortCode(doc.prtOfReceiptCdd))
    add('38', 'Port of receipt (discharge) code is missing or too short (AEJEA, INNSA1)');
  if (!text(doc.goodsDesc)) add('145', 'Goods description as per the BL is missing');
}

function equipmentProblems(bl, add) {
  const containers = detailsOf(bl).containers || [];
  if (!containers.length) add(bl.level === 'H' ? '433' : '423', 'No container / equipment is given');
  const seen = new Set();
  containers.forEach((container, index) => {
    const number = upper(container.no);
    const label = `Container ${number || index + 1}`;
    const type = upper(container.type) || 'CN';
    if (!number) add('71', `${label}: the number is missing`);
    else if (!PLAIN.test(number)) add('356', `${label}: letters and digits only`);
    else if (type === 'CN' && !CONTAINER_NO.test(number))
      add('71', `${label}: a container number is 4 letters and 7 digits`);
    if (seen.has(number)) add('146', `${label} is there twice`);
    seen.add(number);
    if (!EQUIPMENT_TYPES.includes(type)) add('70', `${label}: the equipment type is ${EQUIPMENT_TYPES.join(' / ')}`);
    if (type === 'CN' && !/^[A-Z0-9]{1,4}$/.test(upper(container.size)))
      add('72', `${label}: the ISO size-type code is missing (22G1, 42G1, 45G1)`);
    if (!LOAD_STATUSES.includes(upper(container.loadStatus)))
      add('73', `${label}: load status is ${LOAD_STATUSES.join(' / ')}`);
    if (!['Y', 'N'].includes(upper(container.soc))) add('76', `${label}: shipper-owned container is Y or N`);
    const packages = numberOf(container.pkgs);
    if (upper(container.loadStatus) === 'EMP') {
      if (packages !== 1) add('295', `${label}: an empty container is declared with 1 package`);
    } else if (!(packages > 0)) add('296', `${label}: the packages in it are missing`);
  });
}

function itemProblems(bl, add) {
  const items = detailsOf(bl).items || [];
  if (!items.length) add(bl.level === 'H' ? '431' : '422', 'No goods item is given');
  const seen = new Set();
  items.forEach((item, index) => {
    const hsCode = text(item.hsCd);
    if (!/^\d{6,8}$/.test(hsCode)) add('31', `Goods item ${index + 1}: the HS code has 6 to 8 digits`);
    if (seen.has(hsCode)) add('157', `Goods item ${index + 1}: HS code ${hsCode} is there twice`);
    seen.add(hsCode);
  });
}

function itineraryProblems(bl, add) {
  const legs = detailsOf(bl).itinerary || [];
  if (!legs.length)
    add(
      bl.level === 'H' ? '435' : '424',
      'No itinerary is given (from the place of acceptance to the place of receipt)',
    );
  legs.forEach((leg, index) => {
    const label = `Itinerary ${index + 1}`;
    if (text(leg.port) ? !isPortCode(leg.port) : !text(leg.portName))
      add('28', `${label}: the port of call is missing (its code, or its name)`);
    if (text(leg.nextPort) ? !isPortCode(leg.nextPort) : !text(leg.nextPortName))
      add('29', `${label}: the next port of call is missing (its code, or its name)`);
    if (text(leg.port) && upper(leg.port) === upper(leg.nextPort))
      add('91', `${label}: the next port cannot be the same port`);
    if (!TRANSPORT_MODES[text(leg.mode)]) add('14', `${label}: the mode of transport is missing`);
  });
}

function measureProblems(bl, add) {
  const measure = detailsOf(bl).msr || {};
  if (!(numberOf(bl.packages) > 0)) add('51', 'Number of packages is missing');
  if (!text(measure.typsOfPkgs)) add('30', 'Type of packages is missing (PKG)');
  if (!text(measure.marks)) add('06', 'Marks and numbers on the packages are missing');
  if (numberOf(bl.grossWeight) !== null && !text(measure.unitOfWeight))
    add('48', 'Unit of weight is missing (KGS / MTS)');
  if (upper(detailsOf(bl).loc?.natrOfCrgo) === 'LB' && !(numberOf(measure.grossVolume) > 0))
    add('54', 'Liquid bulk needs its gross volume');
}

function locationProblems(bl, add) {
  const place = detailsOf(bl).loc || {};
  if (!isPortCode(place.firstPrtOfEntry))
    add('58', 'First port of entry / last port of departure is missing or too short');
  if (!isPortCode(place.destPrt)) add('60', 'Destination port is missing or too short');
  if (!isPortCode(place.nxtPrtOfUnlading)) add('61', 'Next port of unlading is missing or too short');
  if (!ITEM_TYPES[upper(place.itemTyp)]) add('63', 'Item type is missing');
  if (!CARGO_NATURES[upper(place.natrOfCrgo)]) add('67', 'Nature of cargo is missing');
}

function previousProblems(bl, add) {
  const previous = detailsOf(bl).prev || {};
  if (!text(previous.cinTyp))
    add(bl.level === 'H' ? '161' : '159', 'The earlier declaration needs its CIN type (PCIN, MCIN or CSN)');
  const hasCin = text(previous.mcinPcin);
  const hasCsn = text(previous.csnNmbr) && text(previous.csnDt);
  if (!hasCin && !hasCsn)
    add(
      bl.level === 'H' ? '149' : '148',
      'The earlier declaration is missing: the CIN number (PCIN of the shipping bill), or the CSN number and date',
    );
}

const BLOCK_CHECKS = {
  prevRef: previousProblems,
  locCstm: locationProblems,
  trnshpr: (bl, add) => {
    const carrier = detailsOf(bl).trnshpr || {};
    if (!text(carrier.trnshprCd)) add('36', 'Transhipper code is missing');
    if (!text(carrier.trnshprBond)) add('147', 'Transhipper bond number is missing');
  },
  trnsprtDoc: partyProblems,
  trnsprtDocMsr: measureProblems,
  itemDtls: itemProblems,
  trnsprtEqmt: equipmentProblems,
  itnry: itineraryProblems,
};

function blProblems(bl, submitterPan, problems) {
  const add = (code, message) => problems.push({ code, where: nameOf(bl), message: `${nameOf(bl)}: ${message}` });
  const isHouse = bl.level === 'H';
  const number = upper(bl.blNo);
  if (!number) add('06', 'The BL number is missing');
  else if (!PLAIN.test(number)) add(isHouse ? '355' : '354', 'The BL number may hold letters and digits only');
  if (!fileDate(bl.blDate)) add('06', 'The BL date is missing');
  const pan = consolidatorPanOf(detailsOf(bl).consolidatorPan);
  if (!pan) add('329', 'Consolidator PAN is missing');
  else if (!PAN.test(pan.slice(4))) add('168', 'Consolidator PAN is not a PAN (AAACC1234D)');
  else if (submitterPan && pan.slice(4) !== submitterPan)
    add('158', `Consolidator PAN should be the submitter's PAN (${submitterPan})`);
  const blocks = blocksFor(bl);
  if (!blocks) {
    const allowed = movementsFor(bl);
    add(
      isHouse ? '118' : '115',
      allowed.length
        ? `Cargo movement ${upper(bl.crgoMvmt) || '(none)'} does not go with this cargo: the guide allows ${allowed.join(' / ')}`
        : `The guide allows no ${upper(bl.typOfCrgo) || '?'} cargo with consolidated ${upper(bl.consolidated) || '?'} and previous declaration ${upper(bl.prevDec) || '?'}`,
    );
    return;
  }
  for (const block of blocks) BLOCK_CHECKS[block]?.(bl, add);
}

/**
 * What customs would refuse, found before the file is made.
 * job: the CSN header; masters: [{ ...master BL, houses: [house BL] }] (deleted BLs are left out by the caller).
 * Returns { errors: [{ code, where, message }], warnings: [...] }; code is the error number of the guide where known.
 */
export function checkCsn(job, masters = [], { kind = 'F' } = {}) {
  const errors = [];
  const warnings = [];
  const head = (code, message) => errors.push({ code, where: 'CSN', message });
  if (!CUSTOM_HOUSE.test(upper(job.customHouse)))
    head('05', 'Custom house (port of reporting) is missing or not a code like INNSA1');
  if (!text(job.icegateId)) head('06', 'ICEGATE ID is missing');
  if (!text(job.submitterType)) head('08', 'Submitter type is missing (ANC for a consolidator / forwarder)');
  if (!text(job.submitterCode))
    head('09', 'Submitter code is missing (the code customs registered the office under for SCMTR)');
  if (!PAN.test(upper(job.authPan))) head('10', 'PAN of the authorised person is missing or not a PAN');
  if (!text(job.vesselImo)) head('16', 'IMO number of the vessel is missing');
  if (!text(job.conveyanceRef))
    head('20', 'Vessel call number (VCN) of the port is missing: customs matches the CSN with the vessel by it');
  if (kind === 'A' && (!text(job.csnNo) || !fileDate(job.csnDate)))
    head('316', 'An amendment needs the CSN number and date customs gave');

  const live = liveOnly(masters);
  if (!live.length) head('417', 'There is no master BL');
  // the submitter of a consolidator's CSN is known to customs by its PAN: the code may be that PAN, or start with it
  const submitterPan = PAN.test(upper(job.submitterCode).slice(0, 10)) ? upper(job.submitterCode).slice(0, 10) : '';
  const seenMasters = new Set();
  const seenHouses = new Set();
  for (const master of live) {
    const add = (code, message) =>
      errors.push({ code, where: nameOf(master), message: `${nameOf(master)}: ${message}` });
    const number = upper(master.blNo);
    if (number && seenMasters.has(number)) add('122', 'This master BL is there twice');
    seenMasters.add(number);
    if (!['C', 'S'].includes(upper(master.consolidated))) add('56', 'A master BL is consolidated (C) or straight (S)');
    blProblems(master, submitterPan, errors);

    const houses = liveOnly(master.houses);
    if (upper(master.consolidated) === 'C' && !houses.length)
      add('163', 'A consolidated master BL needs its house BLs');
    if (upper(master.consolidated) === 'S' && houses.length) add('359', 'A straight BL has no house BLs');
    const masterContainers = new Set((detailsOf(master).containers || []).map((container) => upper(container.no)));
    let housePackages = 0;
    for (const house of houses) {
      const houseNumber = upper(house.blNo);
      if (houseNumber && seenHouses.has(houseNumber))
        errors.push({ code: '123', where: nameOf(house), message: `${nameOf(house)}: this house BL is there twice` });
      seenHouses.add(houseNumber);
      if (upper(house.consolidated) !== 'H')
        errors.push({
          code: '116',
          where: nameOf(house),
          message: `${nameOf(house)}: a house BL carries consolidated flag H`,
        });
      blProblems(house, submitterPan, errors);
      housePackages += numberOf(house.packages) || 0;
      for (const container of detailsOf(house).containers || []) {
        if (upper(container.no) && !masterContainers.has(upper(container.no)))
          errors.push({
            code: '105',
            where: nameOf(house),
            message: `${nameOf(house)}: container ${upper(container.no)} is not among the containers of ${nameOf(master)}`,
          });
      }
    }
    if (houses.length && numberOf(master.packages) !== null && housePackages !== numberOf(master.packages))
      add('225', `Packages ${numberOf(master.packages)} do not match the ${housePackages} of its house BLs`);
    const firstPort = upper(detailsOf(master).loc?.firstPrtOfEntry);
    if (job.direction === 'IMPORT' && firstPort && firstPort !== upper(job.customHouse))
      warnings.push({
        code: '59',
        where: nameOf(master),
        message: `${nameOf(master)}: first port of entry ${firstPort} is not the custom house of this CSN (${upper(job.customHouse)})`,
      });
  }
  return { errors, warnings };
}

// ---------- the file ----------
// puts a value in only when there is one: an empty tag is still a tag to customs
const filled = (pairs) =>
  Object.fromEntries(
    Object.entries(pairs).filter(([, value]) => value !== '' && value !== null && value !== undefined),
  );
// in an amendment every object says what happens to it: S added, U changed, D deleted
const withAmend = (block, amendType) => (amendType ? { ...block, amendment: amendType } : block);

function partyFields(doc) {
  const consignor = doc.consignor || {};
  const consignee = doc.consignee || {};
  // "if not available, provide the consignee name" - the guide on the notified party
  const notify = text(doc.notify?.name) ? doc.notify : consignee;
  return {
    cnsgnrsName: text(consignor.name),
    cnsgnrsCd: upper(consignor.code),
    cnsgnrCdTyp: text(consignor.code) ? upper(consignor.codeType) : '',
    cnsgnrStreetAddress: text(consignor.street),
    cnsgnrCity: text(consignor.city),
    cnsgnrCntrySubDivName: text(consignor.stateName),
    cnsgnrCntrySubDivCd: text(consignor.stateCode),
    cnsgnrCntryCd: upper(consignor.country),
    cnsgnrPstcd: text(consignor.postCode),
    cnsgnesName: text(consignee.name),
    cnsgnesCd: upper(consignee.code),
    typOfCd: text(consignee.code) ? upper(consignee.codeType) : '',
    cnsgneStreetAddress: text(consignee.street),
    cnsgneCity: text(consignee.city),
    cnsgneCntrySubDivName: text(consignee.stateName),
    cnsgneCntrySubDiv: text(consignee.stateCode),
    cnsgneCntryCd: upper(consignee.country),
    cnsgnePstcd: text(consignee.postCode),
    nameOfAnyOtherNotfdParty: text(notify.name),
    panOfNotfdParty: upper(notify.code),
    typOfNotfdPartyCd: text(notify.code) ? 'PAN' : '',
    notfdPartyStreetAddress: text(notify.street),
    notfdPartyCity: text(notify.city),
    notfdPartyCntrySubDivName: text(notify.stateName),
    notfdPartyCntrySubDiv: text(notify.stateCode),
    notfdPartyCntryCd: upper(notify.country),
    notfdPartyPstcd: text(notify.postCode),
  };
}

const BLOCK_WRITERS = {
  prevRef: (bl) => {
    const previous = detailsOf(bl).prev || {};
    return filled({
      cinTyp: upper(previous.cinTyp),
      mcinPcin: upper(previous.mcinPcin),
      csnSbmtdTyp: upper(previous.csnSbmtdTyp),
      csnSbmtdBy: upper(previous.csnSbmtdBy),
      csnRptngTyp: upper(previous.csnRptngTyp),
      csnSiteId: upper(previous.csnSiteId),
      csnNmbr: numberOf(previous.csnNmbr),
      csnDt: fileDate(previous.csnDt),
    });
  },
  locCstm: (bl) => {
    const place = detailsOf(bl).loc || {};
    return filled({
      firstPrtOfEntry: upper(place.firstPrtOfEntry),
      destPrt: upper(place.destPrt),
      nxtPrtOfUnlading: upper(place.nxtPrtOfUnlading),
      typOfCrgo: upper(bl.typOfCrgo),
      itemTyp: upper(place.itemTyp),
      crgoMvmt: upper(bl.crgoMvmt),
      natrOfCrgo: upper(place.natrOfCrgo),
    });
  },
  trnshpr: (bl) => {
    const carrier = detailsOf(bl).trnshpr || {};
    return filled({ trnshprCd: upper(carrier.trnshprCd), trnshprBond: upper(carrier.trnshprBond) });
  },
  trnsprtDoc: (bl) => {
    const doc = detailsOf(bl).doc || {};
    return filled({
      prtOfAcptCdd: upper(doc.prtOfAcptCdd),
      prtOfAcptName: text(doc.prtOfAcptName),
      prtOfReceiptCdd: upper(doc.prtOfReceiptCdd),
      prtOfReceiptName: text(doc.prtOfReceiptName),
      ...partyFields(doc),
      goodsDescAsPerBl: text(doc.goodsDesc).slice(0, 512),
      ucrTyp: upper(doc.ucrTyp),
      ucrCd: text(doc.ucrCd),
    });
  },
  trnsprtDocMsr: (bl) => {
    const measure = detailsOf(bl).msr || {};
    return filled({
      nmbrOfPkgs: numberOf(bl.packages),
      typsOfPkgs: upper(measure.typsOfPkgs),
      marksNoOnPkgs: text(measure.marks).slice(0, 512),
      grossWeight: numberOf(bl.grossWeight),
      netWeight: numberOf(measure.netWeight),
      unitOfWeight:
        numberOf(bl.grossWeight) !== null || numberOf(measure.netWeight) !== null ? upper(measure.unitOfWeight) : '',
      grossVolume: numberOf(measure.grossVolume),
      unitOfVolume: numberOf(measure.grossVolume) !== null ? upper(measure.unitOfVolume) : '',
      invoiceValueOfCnsgmt: numberOf(measure.invoiceValue),
      crncyCd: numberOf(measure.invoiceValue) !== null ? upper(measure.currency) : '',
    });
  },
};

const LIST_WRITERS = {
  itemDtls: (bl) =>
    (detailsOf(bl).items || []).map((item, index) =>
      filled({
        crgoItemSeqNmbr: index + 1,
        hsCd: text(item.hsCd),
        crgoItemDesc: text(item.desc).slice(0, 256),
        unoCd: upper(item.unoCd) || NOT_HAZARDOUS.unoCd,
        imdgCd: upper(item.imdgCd) || NOT_HAZARDOUS.imdgCd,
        nmbrOfPkgs: numberOf(item.pkgs),
        typOfPkgs: numberOf(item.pkgs) !== null ? upper(item.pkgType) || 'PKG' : '',
      }),
    ),
  trnsprtEqmt: (bl) =>
    (detailsOf(bl).containers || []).map((container, index) =>
      filled({
        eqmtSeqNo: index + 1,
        eqmtId: upper(container.no),
        eqmtTyp: upper(container.type) || 'CN',
        eqmtSize: upper(container.size),
        eqmtLoadStatus: upper(container.loadStatus),
        eqmtSealTyp: text(container.sealNo) ? upper(container.sealType) || 'BTSL' : '',
        eqmtSealNmbr: upper(container.sealNo),
        socFlag: upper(container.soc) || 'N',
        cntrAgntCd: upper(container.agentCode),
        cntrWeight: numberOf(container.weight),
        totalNmbrOfPkgs: numberOf(container.pkgs),
      }),
    ),
  itnry: (bl) =>
    (detailsOf(bl).itinerary || []).map((leg, index) =>
      filled({
        prtOfCallSeqNmbr: index + 1,
        prtOfCallCdd: upper(leg.port),
        prtOfCallName: text(leg.portName),
        nxtPrtOfCallCdd: upper(leg.nextPort),
        nxtPrtOfCallName: text(leg.nextPortName),
        modeOfTrnsprt: text(leg.mode) || '1',
      }),
    ),
};

// one BL as its object in the file: its reference, then the blocks given
function blObject(bl, lineNo, amendType, blocks) {
  const isHouse = bl.level === 'H';
  const reference = filled({
    [isHouse ? 'subLineNo' : 'lineNo']: lineNo,
    [isHouse ? 'blNo' : 'mstrBlNo']: upper(bl.blNo),
    [isHouse ? 'blDt' : 'mstrBlDt']: fileDate(bl.blDate),
    consolidatedIndctr: upper(bl.consolidated),
    prevDec: upper(bl.prevDec),
    consolidatorPan: consolidatorPanOf(detailsOf(bl).consolidatorPan),
  });
  const object = { [isHouse ? 'HCRef' : 'MCRef']: withAmend(reference, amendType) };
  for (const block of blocks) {
    if (BLOCK_WRITERS[block]) object[block] = withAmend(BLOCK_WRITERS[block](bl), amendType);
    else object[block] = LIST_WRITERS[block](bl).map((row) => withAmend(row, amendType));
  }
  return object;
}

/** F_SACHM22_SCE_<ICEGATE ID>_<job no>_<yyyymmdd>_DEC.json - the name ICEGATE wants; another name is refused unread. */
export const csnFileName = (job, event, controlNo, now = new Date()) =>
  `F_${MESSAGE_ID}_${event}_${text(job.icegateId)}_${controlNo}_${indianNow(now).date}_DEC.json`;

/**
 * The CSN file as an object (JSON.stringify it for the file; the signer adds digSign).
 * masters: [{ ...master BL, houses: [...] }]. In an amendment each BL to send carries amend ('S' added, 'U' changed,
 * 'D' delete); a master that is itself untouched still goes, as the frame of its touched houses.
 * controlNo: a number of this transmission. totals: { lines, equipment } of the whole CSN as it will stand.
 */
export function buildCsn(job, masters, { kind = 'F', controlNo, now = new Date(), test = false, totals } = {}) {
  const isAmendment = kind === 'A';
  const event = isAmendment ? EVENTS.AMEND : EVENTS[job.direction] || EVENTS.IMPORT;
  const stamp = indianNow(now);
  const headAmend = isAmendment ? 'U' : '';
  const counted = totals || {
    lines: masters.length,
    equipment: new Set(
      masters.flatMap((master) => (detailsOf(master).containers || []).map((container) => upper(container.no))),
    ).size,
  };
  // what an amendment says about the CSN it changes: the schema asks for it on every master BL of an amendment
  const supplementary = withAmend(
    filled({
      cinTyp: 'CSN',
      csnSbmtdTyp: upper(job.submitterType),
      csnSbmtdBy: upper(job.submitterCode),
      csnRptngTyp: EVENTS[job.direction] || EVENTS.IMPORT,
      csnSiteId: upper(job.customHouse),
      csnNmbr: numberOf(job.csnNo),
      csnDt: fileDate(job.csnDate),
    }),
    'U',
  );
  const blOf = (bl, lineNo) => {
    const amend = isAmendment ? bl.amend || '' : '';
    // an untouched master frames its houses with its reference alone; a deleted BL goes by its reference alone
    const blocks = isAmendment && (!amend || amend === 'D') ? [] : blocksFor(bl) || [];
    return blObject(bl, lineNo, isAmendment ? amend || 'U' : '', blocks);
  };
  return {
    headerField: {
      senderID: text(job.icegateId),
      receiverID: upper(job.customHouse),
      versionNo: versionNoFor(job.direction),
      indicator: test ? 'T' : 'P',
      messageID: MESSAGE_ID,
      sequenceOrControlNumber: Number(controlNo),
      date: stamp.date,
      time: stamp.time,
      reportingEvent: event,
    },
    master: {
      decRef: withAmend(
        filled({
          msgTyp: kind,
          prtofRptng: upper(job.customHouse),
          jobNo: Number(controlNo),
          jobDt: stamp.date,
          rptngEvent: event,
          // only an amendment names the CSN: a fresh file has none yet
          csnNmbr: isAmendment ? numberOf(job.csnNo) : null,
          csnDt: isAmendment ? fileDate(job.csnDate) : '',
        }),
        headAmend,
      ),
      authPrsn: withAmend(
        filled({
          sbmtrTyp: upper(job.submitterType),
          sbmtrCd: upper(job.submitterCode),
          authReprsntvCd: upper(job.authPan),
        }),
        headAmend,
      ),
      vesselDtls: withAmend(
        filled({
          modeOfTrnsprt: '1',
          typOfTrnsprtMeans: text(job.transportMeansType) || '10',
          trnsprtMeansId: upper(job.vesselImo),
        }),
        headAmend,
      ),
      voyageDtls: withAmend(
        {
          cnvnceRefNmbr: upper(job.conveyanceRef),
          totalNoOfTrnsprtEqmtMnfsted: counted.equipment,
          totalNmbrOfLines: counted.lines,
        },
        headAmend,
      ),
      mastrCnsgmtDec: masters.map((master, index) => {
        const object = blOf(master, master.lineNo || index + 1);
        if (isAmendment) object.supRef = supplementary;
        // a BL keeps the line number it was filed under; one without a number yet takes its place in the list
        const houses = (master.houses || [])
          .map((house, houseIndex) => ({ house, lineNo: house.lineNo || houseIndex + 1 }))
          .filter(({ house }) => !isAmendment || house.amend);
        if (houses.length && !(isAmendment && master.amend === 'D'))
          object.houseCargoDec = houses.map(({ house, lineNo }) => blOf(house, lineNo));
        return object;
      }),
    },
  };
}

// ---------- the answer of customs ----------
const isSuccess = (code) => /^0+$/.test(String(code ?? '').trim());

/**
 * Reads what customs sent back for a CSN file: a schema refusal (SFL, errorDetails) or the acknowledgement (ACK).
 * In an ACK every object has its "...ErrorCode" list of { pathName, errorCode, errorMessage }; 000 means it went
 * through. decRef carries csn_no / csn_dt, every BL its mcResponse / hcResponse with the CIN customs gave.
 * Returns { kind, accepted: true | false | null, csnNo, csnDate, cins: [{ lineNo, subLineNo, cin, cinTyp }],
 * errors: [{ code, text, where }] }. accepted is null when the answer holds neither a verdict nor a CSN number.
 */
export function readCsnReply(replyText) {
  let reply;
  try {
    reply = JSON.parse(String(replyText || '').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This does not look like a reply of ICEGATE for a CSN: it is not a JSON file');
  }
  if (!reply || typeof reply !== 'object') throw new Error('This does not look like a reply of ICEGATE for a CSN');

  if (reply.errorDetails) {
    const details = reply.errorDetails;
    const messages = Array.isArray(details.errorMessage)
      ? details.errorMessage
      : [details.errorMessage].filter(Boolean);
    const errors = messages.map((entry) => ({
      code: text(details.errorCode) || 'SFL',
      text:
        typeof entry === 'string' ? entry : text(entry.message) || text(details.status) || 'Schema validation failure',
      where: typeof entry === 'string' ? '' : text(entry.instance?.pointer || entry.schema?.pointer),
    }));
    if (!errors.length)
      errors.push({
        code: text(details.errorCode) || 'SFL',
        text: text(details.status) || 'Schema validation failure',
        where: '',
      });
    return { kind: 'SFL', accepted: false, csnNo: '', csnDate: '', cins: [], errors };
  }

  const errors = [];
  const cins = [];
  let verdicts = 0;
  // place: the BL an object belongs to, so a refusal can be found on the screen ("BL line 1, house 3")
  const walk = (node, place) => {
    if (Array.isArray(node)) return node.forEach((child) => walk(child, place));
    if (!node || typeof node !== 'object') return undefined;
    let here = place;
    if (node.MCRef?.lineNo !== undefined) here = { lineNo: Number(node.MCRef.lineNo), subLineNo: null };
    if (node.HCRef?.subLineNo !== undefined) here = { lineNo: place.lineNo, subLineNo: Number(node.HCRef.subLineNo) };
    const label = here.lineNo ? `BL line ${here.lineNo}${here.subLineNo ? `, house ${here.subLineNo}` : ''}` : '';
    for (const [key, value] of Object.entries(node)) {
      if (/ErrorCode$/i.test(key) && Array.isArray(value)) {
        for (const entry of value) {
          verdicts += 1;
          if (isSuccess(entry?.errorCode)) continue;
          const code = text(entry?.errorCode);
          errors.push({
            code,
            text: text(entry?.errorMessage) || errorText(code) || 'Refused',
            where: [label, text(entry?.pathName)].filter(Boolean).join(' '),
          });
        }
      } else if (/^(mcResponse|hcResponse)$/i.test(key) && value && text(value.mcinPcin)) {
        cins.push({ ...here, cin: text(value.mcinPcin), cinTyp: text(value.cinTyp) });
      } else if (value && typeof value === 'object') {
        walk(value, here);
      }
    }
    return undefined;
  };
  walk(reply, { lineNo: null, subLineNo: null });
  const reference = reply.master?.decRef || {};
  const csnNo = text(reference.csn_no ?? reference.csnNmbr);
  const csnDate = isoDate(reference.csn_dt ?? reference.csnDt);
  const accepted = errors.length ? false : csnNo || verdicts ? true : null;
  return { kind: 'ACK', accepted, csnNo, csnDate, cins, errors };
}
