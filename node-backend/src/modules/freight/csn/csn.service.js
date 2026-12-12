// SCMTR Cargo Summary Notification (CSN): the register, one CSN with its master and house BLs, the JSON files made
// from it and the replies of customs. The rules of the file and the file itself are in utils/customs/csnJson.js.
import { Op } from '../../../config/database.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { CsnBl, CsnFiling, CsnJob, IcegateProfile, sequelize } from '../../../models/index.js';
import { fyFor } from '../../../utils/awb/awbBranch.js';
import { buildCsn, checkCsn, csnFileName, EVENTS, FILE_KINDS, readCsnReply } from '../../../utils/customs/csnJson.js';
import { selectRows } from '../shipments/shipments.tables.js';
import { askCsnAnswer, sendCsnFile, senderOfFile, signCsnFile } from './csn.icegate.js';

const LIST_LIMIT = 500;
const DETAILS_LIMIT = 60000; // characters of one BL's details: far above any real BL
const HEADER_FIELDS = [
  'direction',
  'customHouse',
  'icegateId',
  'submitterType',
  'submitterCode',
  'authPan',
  'vesselName',
  'vesselImo',
  'transportMeansType',
  'voyageNo',
  'conveyanceRef',
  'csnNo',
  'csnDate',
  'remarks',
];
const UPPER_HEADER_FIELDS = new Set([
  'direction',
  'customHouse',
  'submitterType',
  'submitterCode',
  'authPan',
  'vesselName',
  'vesselImo',
  'voyageNo',
  'conveyanceRef',
]);
// what a BL carries in columns; the rest of it is in details
const BL_CODE_FIELDS = ['blNo', 'consolidated', 'prevDec', 'typOfCrgo', 'crgoMvmt'];
// changing one of these on a BL customs has accepted puts it into the next amendment
const AMENDABLE_BL_FIELDS = [
  'blDate',
  'consolidated',
  'prevDec',
  'typOfCrgo',
  'crgoMvmt',
  'packages',
  'grossWeight',
  'details',
];

const answer = (message, extra) => ({ body: { success: false, error: message, ...extra } });
const notFound = (what) => new NotFoundError(`${what} not found`, answer(`${what} not found`));
const badRequest = (message, extra) => new BadRequestError(message, answer(message, extra));
const conflict = (message) => new ConflictError(message, answer(message));

const blank = (value) => value === undefined || value === null || String(value).trim() === '';
const text = (value) => String(value ?? '').trim();
const numberOrNull = (value) => (blank(value) || Number.isNaN(Number(value)) ? null : Number(value));
// two values of a box are the same when both are empty, read the same, or are the same number: a DECIMAL column can
// come back as 100.000 where the screen sends 100
const sameValue = (one, other) =>
  (blank(one) && blank(other)) ||
  String(one) === String(other) ||
  (!blank(one) && !blank(other) && !Number.isNaN(Number(one)) && Number(one) === Number(other));

// The details of a BL without what says nothing (empty boxes, empty lists) and with the keys in one order: the screen
// sends every box, filled or not, so the saved text and the sent text can differ while the BL says the same.
function meaningOf(value) {
  if (Array.isArray(value)) {
    const rows = value.map(meaningOf).filter((entry) => entry !== undefined);
    return rows.length ? rows : undefined;
  }
  if (value && typeof value === 'object') {
    const kept = {};
    for (const key of Object.keys(value).sort()) {
      const entry = meaningOf(value[key]);
      if (entry !== undefined) kept[key] = entry;
    }
    return Object.keys(kept).length ? kept : undefined;
  }
  return blank(value) ? undefined : String(value).trim();
}
const parsed = (json) => {
  try {
    return JSON.parse(json || '{}');
  } catch {
    return {};
  }
};
const sameDetails = (one, other) =>
  JSON.stringify(meaningOf(parsed(one)) ?? {}) === JSON.stringify(meaningOf(parsed(other)) ?? {});

function parseJson(value, fallback) {
  try {
    return JSON.parse(value || '') ?? fallback;
  } catch {
    return fallback;
  }
}

async function jobOr404(id, where = {}) {
  const job = await CsnJob.findOne({ where: { id, ...where } });
  if (!job) throw notFound('CSN');
  return job;
}

const blRowsOf = (jobId, transaction) =>
  CsnBl.findAll({
    where: { jobId },
    order: [
      ['lineNo', 'ASC'],
      ['id', 'ASC'],
    ],
    transaction,
  });

const blView = (row) => ({
  ...row.toJSON(),
  grossWeight: numberOrNull(row.grossWeight),
  details: parseJson(row.details, {}),
});

/** The BLs of a CSN as the screen and the file want them: the masters, each with its houses. */
function treeOf(rows, { withDeleted = true } = {}) {
  const kept = rows.map(blView).filter((bl) => withDeleted || bl.state !== 'DELETED');
  return kept
    .filter((bl) => bl.level === 'M')
    .map((master) => ({ ...master, houses: kept.filter((bl) => bl.level === 'H' && bl.parentId === master.id) }));
}

// the BLs that will still be there after the next file: without the deleted ones and those ticked for deletion
const stayingTree = (rows) =>
  treeOf(rows, { withDeleted: false })
    .filter((master) => !master.toDelete)
    .map((master) => ({ ...master, houses: master.houses.filter((house) => !house.toDelete) }));

const filingView = (filing) => {
  const row = filing.toJSON();
  return {
    ...row,
    kindName: FILE_KINDS[row.kind] || row.kind,
    lines: parseJson(row.lines, {}),
    replyErrors: parseJson(row.replyErrors, []),
  };
};

/** One CSN as the screen shows it: its header, the BLs, the files made and what the checks say now. */
async function jobView(job) {
  const rows = await blRowsOf(job.id);
  const filings = await CsnFiling.findAll({
    where: { jobId: job.id },
    attributes: { exclude: ['content', 'replyContent', 'signedContent'] },
    order: [['id', 'DESC']],
  });
  return {
    ...job.toJSON(),
    masters: treeOf(rows),
    filings: filings.map(filingView),
    checks: checkCsn(job, stayingTree(rows), { kind: job.filed ? 'A' : 'F' }),
  };
}

// ---------- the register ----------

/** GET / ?status=&direction=&q= - the CSNs of the branch and year, newest first; q also finds a BL number. */
export async function listJobs(query, { branchWhere, yearWhere }) {
  const where = [branchWhere, yearWhere];
  const status = text(query.status).toUpperCase();
  if (status && status !== 'ALL') where.push({ status });
  const direction = text(query.direction).toUpperCase();
  if (['IMPORT', 'EXPORT'].includes(direction)) where.push({ direction });
  const search = text(query.q);
  if (search) {
    const like = { [Op.like]: `%${search}%` };
    const withBl = await CsnBl.findAll({ where: { blNo: like }, attributes: ['jobId'], limit: LIST_LIMIT });
    where.push({
      [Op.or]: [
        { jobNo: like },
        { csnNo: like },
        { vesselName: like },
        { voyageNo: like },
        { id: [...new Set(withBl.map((bl) => bl.jobId))] },
      ],
    });
  }
  const jobs = await CsnJob.findAll({ where: { [Op.and]: where }, order: [['id', 'DESC']], limit: LIST_LIMIT });
  const bls = jobs.length
    ? await CsnBl.findAll({
        where: { jobId: jobs.map((job) => job.id), state: { [Op.ne]: 'DELETED' } },
        attributes: ['jobId', 'level', 'blNo'],
      })
    : [];
  return {
    success: true,
    data: jobs.map((job) => {
      const own = bls.filter((bl) => bl.jobId === job.id);
      const masters = own.filter((bl) => bl.level === 'M');
      return {
        ...job.toJSON(),
        masterBls: masters.map((bl) => bl.blNo).filter(Boolean),
        masterCount: masters.length,
        houseCount: own.length - masters.length,
      };
    }),
  };
}

export async function getJob(id, { branchWhere }) {
  const job = await jobOr404(id, branchWhere);
  return { success: true, data: await jobView(job), companyPan: await companyPan() };
}

// the PAN of Settings > Company: the consolidator's PAN and, unless another is typed, the authorised person's
async function companyPan() {
  try {
    const [profile] = await selectRows('SELECT pan FROM CompanyProfile ORDER BY id');
    const pan = text(profile?.pan).toUpperCase();
    return /^[A-Z]{5}\d{4}[A-Z]$/.test(pan) ? pan : '';
  } catch {
    return '';
  }
}

async function defaultIcegateId() {
  try {
    const profile =
      (await IcegateProfile.findOne({ where: { isDefault: true }, attributes: ['loginId'] })) ||
      (await IcegateProfile.findOne({ attributes: ['loginId'], order: [['id', 'ASC']] }));
    return text(profile?.loginId);
  } catch {
    return '';
  }
}

/**
 * GET /defaults - what a new CSN starts with: the custom house, submitter code and authorised person used last, the
 * ICEGATE ID of the default ICEGATE profile, and the company PAN (the consolidator's PAN of every BL).
 */
export async function newJobDefaults({ branchWhere }) {
  const last = await CsnJob.findOne({ where: branchWhere, order: [['id', 'DESC']] });
  const pan = await companyPan();
  return {
    success: true,
    data: {
      direction: 'IMPORT',
      customHouse: last?.customHouse || '',
      icegateId: (await defaultIcegateId()) || last?.icegateId || '',
      submitterType: last?.submitterType || 'ANC',
      submitterCode: last?.submitterCode || '',
      authPan: last?.authPan || pan,
      transportMeansType: '10',
    },
    companyPan: pan,
  };
}

// ---------- BLs from the sea dockets ----------

// a docket keeps its dates as the screen typed them: 2026-12-10, 10-12-2026 or 10/12/2026
function isoDay(value) {
  const day = text(value);
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (parts) return `${parts[1]}-${parts[2]}-${parts[3]}`;
  parts = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(day);
  return parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : '';
}
// "INNSA1", "AEJEA - JEBEL ALI" -> the code in front; a bare name gives no code
const portCode = (value) => /^([A-Z]{2}[A-Z0-9]{3,4})\b/.exec(text(value).toUpperCase())?.[1] || '';
const plainNumber = (value) =>
  text(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

// the size of a docket's container as the ISO size-type code a CSN carries (a general purpose box)
const ISO_SIZE = { 20: '22G1', 40: '42G1', 45: 'L5G1' };

function houseFromDocket(docket, isImport, pan) {
  const data = parseJson(docket.dataJson, {});
  const containers = parseJson(docket.containersJson, []);
  const indian = { name: text(docket.mainParty), street: text(docket.mainAddress), country: 'IN' };
  const foreign = { name: text(docket.otherParty), street: text(data.otherAddress) };
  const loadPort = portCode(docket.originPort);
  const dischargePort = portCode(docket.dischargePort) || portCode(docket.destinationPort);
  const packages = numberOrNull(docket.pkgs);
  return {
    level: 'H',
    blNo: plainNumber(docket.hawbNo),
    blDate: isoDay(docket.hawbDate),
    consolidated: 'H',
    prevDec: isImport ? 'N' : 'S',
    typOfCrgo: isImport ? 'IM' : 'EX',
    crgoMvmt: isImport ? 'LC' : '',
    packages,
    grossWeight: numberOrNull(docket.grossWeight),
    docketId: docket.id,
    docketNo: docket.docketNo,
    details: {
      consolidatorPan: pan,
      loc: { itemTyp: 'OT', natrOfCrgo: containers.length ? 'C' : 'P' },
      doc: {
        prtOfAcptCdd: loadPort,
        prtOfAcptName: loadPort ? '' : text(docket.originPort),
        prtOfReceiptCdd: dischargePort,
        prtOfReceiptName: dischargePort ? '' : text(docket.destinationPort),
        consignor: isImport ? foreign : indian,
        consignee: isImport ? indian : foreign,
        notify: { name: text(docket.notifyParty), street: text(data.notifyAddress) },
        goodsDesc: text(docket.goodsDesc),
      },
      msr: {
        typsOfPkgs: 'PKG',
        marks: text(data.marks),
        unitOfWeight: text(data.grossUnit).toUpperCase() === 'MTS' ? 'MTS' : 'KGS',
        netWeight: numberOrNull(data.netWeight),
      },
      items: [{ hsCd: '', desc: text(docket.goodsDesc).slice(0, 256), pkgs: packages, pkgType: 'PKG' }],
      containers: containers
        .filter((container) => text(container.no))
        .map((container) => ({
          no: plainNumber(container.no),
          type: 'CN',
          size: ISO_SIZE[text(container.size)] || text(container.size).toUpperCase().slice(0, 4),
          loadStatus: 'LCL',
          sealType: 'BTSL',
          sealNo: text(container.seal).toUpperCase(),
          soc: 'N',
          pkgs: numberOrNull(container.pkgs),
          weight: numberOrNull(container.weight),
        })),
      itinerary: loadPort || dischargePort ? [{ port: loadPort, nextPort: dischargePort, mode: '1' }] : [],
    },
  };
}

/**
 * GET /bls-from-dockets?mblNo=&direction= - the sea dockets (Freight > Shipment Registration, Import Sea or Export
 * Sea) on this master BL as house BLs ready for the screen, and what they give for the master BL and the vessel.
 */
export async function blsFromDockets({ mblNo, direction }) {
  const number = plainNumber(mblNo);
  if (!number) throw badRequest('Give the master BL number first');
  const isImport = text(direction).toUpperCase() !== 'EXPORT';
  const dockets = await selectRows(
    `SELECT id, docketNo, mawbNo, mawbDate, hawbNo, hawbDate, flightVessel, voyage, originPort, destinationPort,
       dischargePort, pkgs, grossWeight, goodsDesc, mainParty, mainAddress, otherParty, notifyParty, containersJson, dataJson
     FROM Shipments
     WHERE division = ? AND (stage IS NULL OR stage <> 'Cancelled')
       AND REPLACE(REPLACE(REPLACE(UPPER(mawbNo), ' ', ''), '-', ''), '/', '') = ?
     ORDER BY id`,
    [isImport ? 'SI' : 'SE', number],
  );
  const pan = await companyPan();
  const houses = dockets
    .filter((docket) => plainNumber(docket.hawbNo))
    .map((docket) => houseFromDocket(docket, isImport, pan));
  const first = dockets[0] || {};
  const firstHouse = houses[0]?.details || {};
  // every container of the houses, once: they are the containers of the master BL
  const containers = new Map();
  for (const house of houses)
    for (const container of house.details.containers)
      if (!containers.has(container.no)) containers.set(container.no, container);
  const sum = (field) => houses.reduce((total, house) => total + (house[field] || 0), 0);
  return {
    success: true,
    docketCount: dockets.length,
    houses,
    master: {
      level: 'M',
      blNo: number,
      blDate: isoDay(first.mawbDate),
      consolidated: 'C',
      prevDec: 'N',
      typOfCrgo: isImport ? 'IM' : 'EX',
      crgoMvmt: isImport ? 'LC' : '',
      packages: houses.length ? sum('packages') : null,
      grossWeight: houses.length ? Number(sum('grossWeight').toFixed(3)) : null,
      details: {
        consolidatorPan: pan,
        loc: { itemTyp: 'OT', natrOfCrgo: containers.size ? 'C' : 'P' },
        doc: {
          ...(firstHouse.doc || {}),
          goodsDesc: houses.length > 1 ? 'CONSOLIDATED CARGO' : firstHouse.doc?.goodsDesc || '',
        },
        msr: {
          typsOfPkgs: 'PKG',
          marks: houses.length > 1 ? 'AS PER HOUSE BL' : firstHouse.msr?.marks || '',
          unitOfWeight: 'KGS',
        },
        items: [],
        containers: [...containers.values()].map((container) => ({ ...container, pkgs: null, weight: null })),
        itinerary: firstHouse.itinerary || [],
      },
    },
    vessel: { vesselName: text(first.flightVessel).toUpperCase(), voyageNo: text(first.voyage).toUpperCase() },
  };
}

// ---------- saving ----------

function headerFrom(body) {
  const header = {};
  for (const field of HEADER_FIELDS) {
    if (body[field] === undefined) continue;
    const value = text(body[field]);
    header[field] = value === '' ? null : UPPER_HEADER_FIELDS.has(field) ? value.toUpperCase() : value;
  }
  if (header.direction !== undefined && !['IMPORT', 'EXPORT'].includes(header.direction)) header.direction = 'IMPORT';
  return header;
}

function blFrom(body) {
  const values = {
    blDate: text(body.blDate) || null,
    packages: numberOrNull(body.packages),
    grossWeight: numberOrNull(body.grossWeight),
  };
  for (const field of BL_CODE_FIELDS) values[field] = text(body[field]).toUpperCase() || null;
  if (values.blNo) values.blNo = values.blNo.replace(/\s/g, '');
  const details = JSON.stringify(body.details && typeof body.details === 'object' ? body.details : {});
  if (details.length > DETAILS_LIMIT) throw badRequest(`BL ${values.blNo || ''} carries too much text to save`);
  values.details = details;
  values.docketId = numberOrNull(body.docketId);
  values.docketNo = text(body.docketNo) || null;
  return values;
}

const treeFromBody = (body) =>
  (Array.isArray(body.masters) ? body.masters : []).map((master) => ({
    ...master,
    level: 'M',
    details: master.details || {},
    houses: (Array.isArray(master.houses) ? master.houses : []).map((house) => ({
      ...house,
      level: 'H',
      details: house.details || {},
    })),
  }));

/** POST /check - the checks on what is on screen, before anything is saved. */
export function checkOnScreen(body) {
  const tree = treeFromBody(body).filter((master) => master.state !== 'DELETED' && !master.toDelete);
  for (const master of tree)
    master.houses = master.houses.filter((house) => house.state !== 'DELETED' && !house.toDelete);
  return { success: true, checks: checkCsn(headerFrom(body), tree, { kind: body.filed ? 'A' : 'F' }) };
}

// A line number is given once and kept: an amendment names a BL by its line and sub-line number.
const nextLineNo = (rows, parentId) =>
  rows
    .filter((row) => (row.parentId || null) === (parentId || null))
    .reduce((highest, row) => Math.max(highest, row.lineNo || 0), 0) + 1;

async function saveOneBl(job, body, place, rows, transaction) {
  const values = blFrom(body);
  const existing = body.id ? rows.find((row) => row.id === Number(body.id) && row.level === place.level) : null;
  if (!existing) {
    const created = await CsnBl.create(
      { ...values, ...place, jobId: job.id, lineNo: nextLineNo(rows, place.parentId), state: 'NEW' },
      { transaction },
    );
    rows.push(created);
    return created;
  }
  if (existing.state === 'DELETED') return existing;
  if (existing.state === 'FILED') {
    if (!sameValue(values.blNo, existing.blNo))
      throw badRequest(
        `${existing.blNo}: customs has this BL; its number cannot change. Delete it in an amendment and add the right one.`,
      );
    values.needsAmend =
      existing.needsAmend ||
      AMENDABLE_BL_FIELDS.some((field) =>
        field === 'details'
          ? !sameDetails(values.details, existing.details)
          : !sameValue(values[field], existing[field]),
      );
    values.toDelete = body.toDelete === true;
  }
  await existing.update(values, { transaction });
  return existing;
}

// the BLs as sent become the BLs of the CSN: sent ones are made or updated, the others go (when customs never had them)
async function saveBls(job, masters, transaction) {
  const rows = await blRowsOf(job.id, transaction);
  const kept = new Set();
  for (const masterBody of masters) {
    const master = await saveOneBl(job, masterBody, { level: 'M', parentId: null }, rows, transaction);
    kept.add(master.id);
    for (const houseBody of Array.isArray(masterBody.houses) ? masterBody.houses : []) {
      const house = await saveOneBl(job, houseBody, { level: 'H', parentId: master.id }, rows, transaction);
      kept.add(house.id);
    }
  }
  for (const row of rows) {
    if (kept.has(row.id) || row.state === 'DELETED') continue;
    if (row.state === 'FILED')
      throw badRequest(
        `BL ${row.blNo}: customs has this BL, so it cannot simply be removed. Tick "delete in the next amendment" on it.`,
      );
    await row.destroy({ transaction });
  }
}

/** POST / - a new CSN (a draft may be incomplete; the file is made only when the checks pass). */
export async function createJob(body, { user, branchId }) {
  const header = headerFrom(body);
  if (blank(header.customHouse)) throw badRequest('Custom house is required');
  const job = await sequelize.transaction(async (transaction) => {
    const created = await CsnJob.create(
      {
        ...header,
        direction: header.direction || 'IMPORT',
        branchId,
        financialYearId: await fyFor(null),
        createdBy: user,
        updatedBy: user,
      },
      { transaction },
    );
    await created.update({ jobNo: `CSN/${String(created.id).padStart(5, '0')}` }, { transaction });
    await saveBls(created, Array.isArray(body.masters) ? body.masters : [], transaction);
    return created;
  });
  return { success: true, data: await jobView(job) };
}

/** PUT /:id - the header and the BLs as they are on screen. Once customs has the CSN its key fields are locked. */
export async function updateJob(id, body, { user, branchWhere }) {
  const job = await jobOr404(id, branchWhere);
  const header = headerFrom(body);
  if (header.customHouse !== undefined && blank(header.customHouse)) throw badRequest('Custom house is required');
  if (job.filed) {
    for (const field of ['customHouse', 'direction'])
      if (header[field] !== undefined && !sameValue(header[field], job[field]))
        throw badRequest('Customs has this CSN: its custom house and direction cannot change');
  }
  await sequelize.transaction(async (transaction) => {
    await job.update({ ...header, updatedBy: user }, { transaction });
    if (Array.isArray(body.masters)) await saveBls(job, body.masters, transaction);
  });
  return { success: true, data: await jobView(await job.reload()) };
}

/** DELETE /:id - only a CSN customs never accepted; its BLs and files go with it. */
export async function removeJob(id, { branchWhere }) {
  const job = await jobOr404(id, branchWhere);
  if (job.filed) throw conflict('Customs has this CSN: it cannot be deleted here');
  await sequelize.transaction(async (transaction) => {
    await CsnBl.destroy({ where: { jobId: job.id }, transaction });
    await CsnFiling.destroy({ where: { jobId: job.id }, transaction });
    await job.destroy({ transaction });
  });
  return { success: true };
}

// ---------- the file ----------

// what each BL is in an amendment: S new, U changed, D to delete, '' not in it
const amendOf = (bl) => (bl.toDelete ? 'D' : bl.state === 'NEW' ? 'S' : bl.needsAmend ? 'U' : '');

function fileContents(job, tree, kind) {
  if (kind === 'F') return tree;
  // the BLs touched since customs took the CSN; a master that is itself untouched still frames its touched houses
  const marked = tree.map((master) => ({
    ...master,
    amend: amendOf(master),
    houses: master.houses.map((house) => ({ ...house, amend: amendOf(house) })),
  }));
  return marked.filter((master) => master.amend || master.houses.some((house) => house.amend));
}

/**
 * POST /:id/file { kind: F | A, test } - checks the CSN and makes its JSON file. Fresh carries every BL; an
 * Amendment (after customs took the CSN) the BLs added, changed or ticked for deletion since. The file is kept as
 * made and comes back with the answer, for the browser to save.
 */
export async function makeFile(id, body, { user, branchWhere }) {
  const job = await jobOr404(id, branchWhere);
  const kind = text(body.kind).toUpperCase() || (job.filed ? 'A' : 'F');
  if (!FILE_KINDS[kind]) throw badRequest('The file is Fresh (F) or an Amendment (A)');
  if (kind === 'F' && job.filed) throw conflict('Customs has this CSN already: changes go as an Amendment');
  if (kind === 'A' && !job.filed)
    throw badRequest('An Amendment can be made only after customs has taken the Fresh file');

  const rows = await blRowsOf(job.id);
  const tree = treeOf(rows, { withDeleted: false });
  const staying = stayingTree(rows);
  const checks = checkCsn(job, staying, { kind });
  if (checks.errors.length)
    throw badRequest(`The file cannot be made: ${checks.errors.length} thing(s) to put right first`, { checks });
  const contents = fileContents(job, tree, kind);
  if (!contents.length) throw badRequest('No BL was added, changed or ticked for deletion since customs took this CSN');

  const event = kind === 'A' ? EVENTS.AMEND : EVENTS[job.direction] || EVENTS.IMPORT;
  const filing = await sequelize.transaction(async (transaction) => {
    const created = await CsnFiling.create({ jobId: job.id, kind, event, madeBy: user }, { transaction });
    // the counts of the whole CSN as it will stand, not only of the BLs in this file
    const equipment = staying.flatMap((master) =>
      (master.details.containers || []).map((container) => text(container.no).toUpperCase()),
    );
    const totals = { lines: staying.length, equipment: new Set(equipment).size };
    const file = buildCsn(job, contents, { kind, controlNo: created.id, test: body.test === true, totals });
    const sent = contents.flatMap((master) => [
      master,
      ...master.houses.filter((house) => kind === 'F' || house.amend),
    ]);
    await created.update(
      {
        fileName: csnFileName(job, event, created.id),
        content: JSON.stringify(file, null, 2),
        lines: JSON.stringify({
          bls: sent.map((bl) => ({ id: bl.id, blNo: bl.blNo, amend: kind === 'F' ? 'S' : bl.amend || '' })),
        }),
      },
      { transaction },
    );
    if (!job.filed) await job.update({ status: 'FILE_MADE', updatedBy: user }, { transaction });
    return created;
  });
  return {
    success: true,
    filing: { ...filingView(filing), content: filing.content },
    warnings: checks.warnings,
    data: await jobView(await job.reload()),
  };
}

/** GET /filings/:filingId/download - the file exactly as it was made. */
export async function downloadFiling(filingId, { branchWhere }) {
  const filing = await CsnFiling.findByPk(filingId);
  if (!filing) throw notFound('File');
  await jobOr404(filing.jobId, branchWhere);
  return { success: true, fileName: filing.fileName, content: filing.content || '' };
}

// ---------- the answer of customs ----------

// what an accepted file means for the BLs it carried
async function applyAccepted(job, filing, { csnNo, csnDate, cins = [] }, transaction) {
  const sent = parseJson(filing.lines, {}).bls || [];
  const idsAs = (amend) => sent.filter((bl) => bl.amend === amend).map((bl) => bl.id);
  const deleted = idsAs('D');
  if (deleted.length) {
    const gone = { state: 'DELETED', needsAmend: false, toDelete: false };
    await CsnBl.update(gone, { where: { id: deleted }, transaction });
    await CsnBl.update(gone, { where: { parentId: deleted }, transaction }); // the houses of a deleted master
  }
  const filed = [...idsAs('S'), ...idsAs('U')];
  if (filed.length)
    await CsnBl.update({ state: 'FILED', needsAmend: false, toDelete: false }, { where: { id: filed }, transaction });
  // customs names a BL by its line number (and a house by its sub-line number under that master)
  for (const { lineNo, subLineNo, cin } of cins) {
    const master = lineNo ? await CsnBl.findOne({ where: { jobId: job.id, level: 'M', lineNo }, transaction }) : null;
    if (!master || !cin) continue;
    const where = subLineNo ? { jobId: job.id, level: 'H', parentId: master.id, lineNo: subLineNo } : { id: master.id };
    await CsnBl.update({ cin: String(cin).slice(0, 20) }, { where, transaction });
  }
  await job.update(
    {
      status: 'ACCEPTED',
      filed: true,
      ...(csnNo && { csnNo: String(csnNo).slice(0, 7) }),
      ...(csnDate && { csnDate }),
    },
    { transaction },
  );
}

// keeps what customs (or ICEGATE) answered to a file and does what the answer means for the CSN
async function keepReply(job, filing, reply, { fileName, content, user }) {
  await sequelize.transaction(async (transaction) => {
    await filing.update(
      {
        ...(reply.accepted !== null && { result: reply.accepted ? 'ACCEPTED' : 'REJECTED' }),
        replyFileName: text(fileName).slice(0, 150) || null,
        replyContent: String(content || ''),
        replyErrors: JSON.stringify(reply.errors),
        replyBy: user,
        replyAt: new Date(),
      },
      { transaction },
    );
    if (reply.accepted === true) await applyAccepted(job, filing, reply, transaction);
    else if (reply.accepted === false)
      await job.update({ status: job.filed ? 'ACCEPTED' : 'REJECTED' }, { transaction });
    await job.update({ updatedBy: user }, { transaction });
  });
  return {
    success: true,
    accepted: reply.accepted,
    replyKind: reply.kind,
    errors: reply.errors,
    csnNo: reply.csnNo,
    data: await jobView(await job.reload()),
  };
}

async function filingAndJob(filingId, branchWhere) {
  const filing = await CsnFiling.findByPk(filingId);
  if (!filing) throw notFound('File');
  return { filing, job: await jobOr404(filing.jobId, branchWhere) };
}

/**
 * POST /filings/:filingId/reply { fileName, content } - reads the reply of customs for this file. Accepted: its BLs
 * become filed (or deleted) and the CSN number goes on the CSN. Refused: what customs said is shown. A reply that
 * holds neither an error nor a CSN number is kept but changes nothing - "Mark as accepted" is there for that case.
 */
export async function readReply(filingId, body, { user, branchWhere }) {
  const { filing, job } = await filingAndJob(filingId, branchWhere);
  let reply;
  try {
    reply = readCsnReply(body.content);
  } catch (error) {
    throw badRequest(error.message);
  }
  return keepReply(job, filing, reply, { fileName: body.fileName, content: body.content, user });
}

// ---------- straight to ICEGATE ----------

// a file may go to ICEGATE while it still waits for its answer and no newer file was made after it
async function sendableOr409(filing) {
  if (filing.result !== 'WAITING')
    throw conflict(
      `This file already has its answer (${filing.result === 'ACCEPTED' ? 'accepted' : 'rejected'}). Make a new file to send.`,
    );
  const newer = await CsnFiling.count({ where: { jobId: filing.jobId, id: { [Op.gt]: filing.id } } });
  if (newer) throw conflict('A newer file was made after this one: send that one.');
}

/**
 * POST /filings/:filingId/sign { pin } - the file signed with the DSC token exactly as "Send to ICEGATE" signs it, to
 * download and check on filesign.icegate.gov.in. Nothing goes to ICEGATE and nothing is kept.
 */
export async function signFiling(filingId, body, { branchWhere }) {
  const { filing } = await filingAndJob(filingId, branchWhere);
  const signed = await signCsnFile({ fileName: filing.fileName, content: filing.content || '', pin: body.pin });
  return {
    success: true,
    fileName: signed.fileName,
    content: signed.fileText,
    signedBy: signed.signerCn,
    warning: signed.warning,
  };
}

/**
 * POST /filings/:filingId/send { pin, resend } - signs the file with the DSC token and uploads it to ICEGATE as the
 * ICEGATE ID the file names. What ICEGATE gives back is only "taken": the answer of customs is asked afterwards
 * (fetchReply). A file ICEGATE already took is not sent twice unless resend says so.
 */
export async function sendFiling(filingId, body, { user, branchWhere }) {
  const { filing, job } = await filingAndJob(filingId, branchWhere);
  await sendableOr409(filing);
  if (filing.uniqueId && body.resend !== true) {
    const message = `ICEGATE already took this file (unique id ${filing.uniqueId}). Ask for its reply instead of sending it again.`;
    throw new ConflictError(message, answer(message, { sent: true, uniqueId: filing.uniqueId }));
  }
  const sent = await sendCsnFile({ fileName: filing.fileName, content: filing.content || '', pin: body.pin });
  await filing.update({
    uniqueId: sent.uniqueId.slice(0, 60) || null,
    sentAt: new Date(),
    sentBy: user,
    sentAs: sent.sentAs,
    signedBy: text(sent.signedBy).slice(0, 200) || null,
    signedFileName: sent.fileName.slice(0, 160),
    signedContent: sent.fileText,
    icegateStatus: sent.message.slice(0, 300) || null,
    icegateAskedAt: null,
  });
  if (!job.filed) await job.update({ status: 'SENT', updatedBy: user });
  return {
    success: true,
    uniqueId: sent.uniqueId,
    message: sent.message,
    signedBy: sent.signedBy,
    warning: sent.warning,
    data: await jobView(await job.reload()),
  };
}

/**
 * POST /filings/:filingId/fetch-reply - asks ICEGATE what became of the file it took. Still being checked: its
 * status is noted, nothing else changes. Answered: the acknowledgement is read as an uploaded reply is. Turned away
 * by ICEGATE itself (the signature, say): the file counts as rejected, with what ICEGATE said.
 */
export async function fetchReply(filingId, { user, branchWhere }) {
  const { filing, job } = await filingAndJob(filingId, branchWhere);
  if (!filing.uniqueId)
    throw badRequest('This file was not sent through EagleView: read its reply file with "Read reply"');
  const senderId = filing.sentAs || senderOfFile(filing.content || '');
  const asked = await askCsnAnswer({ uniqueId: filing.uniqueId, senderId });
  await filing.update({ icegateStatus: text(asked.status).slice(0, 300) || null, icegateAskedAt: new Date() });
  if (asked.state === 'pending')
    return { success: true, pending: true, message: asked.status, data: await jobView(await job.reload()) };

  const fileName = `ICEGATE_${filing.uniqueId}.json`;
  if (asked.state === 'refused') {
    if (filing.result !== 'WAITING')
      return {
        success: true,
        pending: false,
        accepted: filing.result === 'ACCEPTED',
        message: asked.status,
        errors: [],
        data: await jobView(job),
      };
    const reply = {
      kind: 'ICEGATE',
      accepted: false,
      csnNo: '',
      csnDate: '',
      cins: [],
      errors: [{ code: '', text: asked.status, where: 'ICEGATE' }],
    };
    return {
      ...(await keepReply(job, filing, reply, { fileName, content: asked.replyText, user })),
      pending: false,
      message: asked.status,
    };
  }
  let reply;
  try {
    reply = readCsnReply(asked.replyText);
  } catch (error) {
    throw badRequest(error.message);
  }
  // an answer already read is not applied twice: asking again only shows it
  if (filing.result !== 'WAITING')
    return {
      success: true,
      pending: false,
      accepted: filing.result === 'ACCEPTED',
      message: asked.status,
      errors: reply.errors,
      csnNo: reply.csnNo,
      data: await jobView(job),
    };
  return {
    ...(await keepReply(job, filing, reply, { fileName, content: asked.replyText, user })),
    pending: false,
    message: asked.status,
  };
}

/**
 * POST /:id/accepted { csnNo, csnDate, filingId } - customs took the file, told another way (the ICEGATE screen, a
 * mail) or in a reply this reader could not make out: the CSN number is typed and the file counts as accepted.
 */
export async function markAccepted(id, body, { user, branchWhere }) {
  const job = await jobOr404(id, branchWhere);
  const csnNo = text(body.csnNo);
  const csnDate = isoDay(body.csnDate);
  if (!/^\d{1,7}$/.test(csnNo)) throw badRequest('Give the CSN number customs gave (up to 7 digits)');
  if (!csnDate) throw badRequest('Give the CSN date');
  const filing = body.filingId
    ? await CsnFiling.findOne({ where: { id: body.filingId, jobId: job.id } })
    : await CsnFiling.findOne({ where: { jobId: job.id, result: 'WAITING' }, order: [['id', 'DESC']] });
  if (!filing) throw badRequest('There is no file waiting for a reply on this CSN');
  if (filing.result === 'ACCEPTED') throw conflict('That file is already accepted');
  await sequelize.transaction(async (transaction) => {
    await filing.update({ result: 'ACCEPTED', replyBy: user, replyAt: new Date() }, { transaction });
    await applyAccepted(job, filing, { csnNo, csnDate }, transaction);
    await job.update({ updatedBy: user }, { transaction });
  });
  return { success: true, data: await jobView(await job.reload()) };
}
