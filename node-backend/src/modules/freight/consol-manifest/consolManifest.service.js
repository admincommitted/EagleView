// Air consol manifest (CGM): the register, one manifest with its house lines, the .cgm files made from it and the
// replies of customs. The file itself and its checks are in utils/customs/cgmFlatFile.js.
import { Op } from '../../../config/database.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import {
  ConsolManifest,
  ConsolManifestFiling,
  ConsolManifestHouse,
  IcegateProfile,
  Port,
  sequelize,
} from '../../../models/index.js';
import { fyFor } from '../../../utils/awb/awbBranch.js';
import {
  checkManifest,
  cgmFileName,
  FILE_KINDS,
  mawbDigits,
  readCgmReply,
  writeCgm,
} from '../../../utils/customs/cgmFlatFile.js';
import { execute, selectRows } from '../shipments/shipments.tables.js';

const LIST_LIMIT = 500;
const MASTER_FIELDS = [
  'customHouse',
  'consolAgentId',
  'icegateId',
  'mawbNo',
  'mawbDate',
  'flightNo',
  'flightOriginDate',
  'originPort',
  'destinationPort',
  'shipmentType',
  'totalPackages',
  'grossWeight',
  'itemDescription',
  'igmNo',
  'igmDate',
  'remarks',
];
const HOUSE_FIELDS = [
  'hawbNo',
  'hawbDate',
  'originPort',
  'destinationPort',
  'shipmentType',
  'totalPackages',
  'grossWeight',
  'itemDescription',
  'docketId',
  'docketNo',
];
// the cargo of a filed line: changing one of these puts the line into the next amendment
const AMENDABLE_HOUSE_FIELDS = HOUSE_FIELDS.filter((field) => !['hawbNo', 'docketId', 'docketNo'].includes(field));
const UPPER_FIELDS = new Set([
  'customHouse',
  'consolAgentId',
  'mawbNo',
  'flightNo',
  'originPort',
  'destinationPort',
  'shipmentType',
  'itemDescription',
  'hawbNo',
]);
const NUMBER_FIELDS = new Set(['totalPackages', 'grossWeight', 'docketId']);

const notFound = (what) =>
  new NotFoundError(what + ' not found', { body: { success: false, error: what + ' not found' } });
const badRequest = (message, extra) =>
  new BadRequestError(message, { body: { success: false, error: message, ...extra } });
const conflict = (message) => new ConflictError(message, { body: { success: false, error: message } });

const blank = (value) => value === undefined || value === null || String(value).trim() === '';

function cleanValue(field, value) {
  if (blank(value)) return null;
  if (NUMBER_FIELDS.has(field)) {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  const text = String(value).trim();
  if (field === 'mawbNo') return mawbDigits(text);
  return UPPER_FIELDS.has(field) ? text.toUpperCase() : text;
}

const cleanFields = (source, fields) =>
  Object.fromEntries(
    fields.filter((field) => field in (source || {})).map((field) => [field, cleanValue(field, source[field])]),
  );

const liveHouses = (houses) => houses.filter((house) => house.state !== 'DELETED');
const sameValue = (one, other) => (blank(one) && blank(other)) || String(one) === String(other);

async function manifestOr404(id, where = {}) {
  const manifest = await ConsolManifest.findOne({ where: { id, ...where } });
  if (!manifest) throw notFound('Consol manifest');
  return manifest;
}

const housesOf = (manifestId) =>
  ConsolManifestHouse.findAll({
    where: { manifestId },
    order: [
      ['lineNo', 'ASC'],
      ['id', 'ASC'],
    ],
  });

const filingsOf = (manifestId) =>
  ConsolManifestFiling.findAll({
    where: { manifestId },
    attributes: { exclude: ['content', 'replyContent'] },
    order: [['id', 'DESC']],
  });

function parseJson(text, fallback) {
  try {
    return JSON.parse(text || '') ?? fallback;
  } catch {
    return fallback;
  }
}

const filingView = (filing) => {
  const row = filing.toJSON();
  return {
    ...row,
    kindName: FILE_KINDS[row.kind] || row.kind,
    lines: parseJson(row.lines, {}),
    replyErrors: parseJson(row.replyErrors, []),
  };
};

/** One manifest as the screen shows it: its fields, the house lines, the files made and what the checks say now. */
async function manifestView(manifest) {
  const houses = await housesOf(manifest.id);
  const filings = await filingsOf(manifest.id);
  return {
    ...manifest.toJSON(),
    houses: houses.map((house) => house.toJSON()),
    filings: filings.map(filingView),
    checks: checkManifest(manifest, liveHouses(houses)),
  };
}

function listFilter(query) {
  const filter = {};
  const status = String(query.status || '').toUpperCase();
  if (status && status !== 'ALL') filter.status = status;
  const search = String(query.q || '').trim();
  if (search) {
    const like = { [Op.like]: '%' + search.toUpperCase() + '%' };
    const digits = mawbDigits(search);
    filter[Op.or] = [
      { manifestNo: like },
      { flightNo: like },
      { igmNo: like },
      ...(digits ? [{ mawbNo: { [Op.like]: '%' + digits + '%' } }] : []),
    ];
  }
  return filter;
}

/** GET / - the register of the branch and year picked in the top bar, newest first, with the number of HAWB lines. */
export async function listManifests(query, { branchWhere, yearWhere }) {
  const manifests = await ConsolManifest.findAll({
    where: { [Op.and]: [branchWhere, yearWhere, listFilter(query)] },
    order: [['id', 'DESC']],
    limit: LIST_LIMIT,
  });
  const counts = manifests.length
    ? await ConsolManifestHouse.findAll({
        attributes: ['manifestId', [sequelize.fn('COUNT', sequelize.col('id')), 'houseCount']],
        where: { manifestId: manifests.map((manifest) => manifest.id), state: { [Op.ne]: 'DELETED' } },
        group: ['manifestId'],
        raw: true,
      })
    : [];
  const countOf = new Map(counts.map((row) => [row.manifestId, Number(row.houseCount)]));
  return {
    success: true,
    data: manifests.map((manifest) => ({ ...manifest.toJSON(), houseCount: countOf.get(manifest.id) || 0 })),
  };
}

/** GET /:id */
export async function getManifest(id, { branchWhere }) {
  const manifest = await manifestOr404(id, branchWhere);
  return { success: true, data: await manifestView(manifest), companyPan: await companyPan() };
}

const PAN_FORMAT = /^[A-Z]{5}\d{4}[A-Z]$/;

// The PAN of Settings > Company. The screen offers PAN + CN + place (AAACC1234DCNDEL4) as the consol agent ID while
// that box is empty; a company without a PAN there simply gets no suggestion.
async function companyPan() {
  try {
    const [profile] = await selectRows('SELECT pan FROM CompanyProfile ORDER BY id');
    const pan = String(profile?.pan || '')
      .trim()
      .toUpperCase();
    return PAN_FORMAT.test(pan) ? pan : '';
  } catch {
    return '';
  }
}

// The ICEGATE ID a new manifest starts with: the default profile of Settings > ICEGATE profiles ('' when none)
async function defaultIcegateId() {
  try {
    const profile =
      (await IcegateProfile.findOne({ where: { isDefault: true }, attributes: ['loginId'] })) ||
      (await IcegateProfile.findOne({ attributes: ['loginId'], order: [['id', 'ASC']] }));
    return String(profile?.loginId || '').trim();
  } catch {
    return '';
  }
}

// The consol agent ID (CARN) the Port & CHA Master holds for a custom house ('' when it holds none)
async function agentIdOfCustomHouse(customHouse) {
  if (blank(customHouse)) return '';
  try {
    const port = await Port.findOne({ where: { portCode: customHouse }, attributes: ['consolAgentId'] });
    return String(port?.consolAgentId || '')
      .trim()
      .toUpperCase();
  } catch {
    return '';
  }
}

/**
 * GET /defaults - what a new manifest starts with: the custom house used last, its consol agent ID from the Port &
 * CHA Master and the ICEGATE ID of the default ICEGATE profile. Where a master holds nothing, the value used last
 * stands in. companyPan is not a field of the manifest; the screen builds a suggestion for the agent ID from it.
 */
export async function newManifestDefaults({ branchWhere }) {
  const last = await ConsolManifest.findOne({
    where: { [Op.and]: [branchWhere, { consolAgentId: { [Op.ne]: null } }] },
    order: [['id', 'DESC']],
  });
  return {
    success: true,
    data: {
      customHouse: last ? last.customHouse : '',
      consolAgentId: (await agentIdOfCustomHouse(last?.customHouse)) || (last ? last.consolAgentId : ''),
      icegateId: (await defaultIcegateId()) || (last ? last.icegateId || '' : ''),
      shipmentType: 'T',
    },
    companyPan: await companyPan(),
  };
}

// a docket keeps its dates as the screen typed them: 2026-12-10, 10-12-2026 or 10/12/2026
function isoDate(value) {
  const text = String(value || '').trim();
  let parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (parts) return `${parts[1]}-${parts[2]}-${parts[3]}`;
  parts = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(text);
  return parts ? `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}` : '';
}

// "DEL", "DEL - Delhi" or "INDEL4" -> DEL; anything else is left for the user to put right
function airportCode(value) {
  const text = String(value || '')
    .trim()
    .toUpperCase();
  if (/^[A-Z]{3}$/.test(text)) return text;
  const first = /^([A-Z]{3})\b/.exec(text);
  if (first) return first[1];
  const customHouse = /^IN([A-Z]{3})\d$/.exec(text);
  return customHouse ? customHouse[1] : '';
}

/**
 * GET /houses-from-dockets?mawbNo= - the Import Air dockets (Freight > Shipment Registration) on this MAWB, as house
 * lines ready for the screen, and what they agree on for the MAWB itself (date, flight, ports).
 */
export async function housesFromDockets(mawbNo) {
  const digits = mawbDigits(mawbNo);
  if (!digits) throw badRequest('Give the MAWB number first');
  const dockets = await selectRows(
    `SELECT id, docketNo, mawbDate, hawbNo, hawbDate, flightVessel, eta, igmNo, igmDate, originPort, destinationPort,
            pkgs, grossWeight, goodsDesc
       FROM Shipments
      WHERE division = 'AI'
        AND replace(replace(coalesce(mawbNo, ''), '-', ''), ' ', '') = ?
        AND coalesce(stage, 'Register') <> 'Cancelled'
      ORDER BY id`,
    [digits],
  );
  const houses = dockets
    .filter((docket) => String(docket.hawbNo || '').trim())
    .map((docket, index) => ({
      lineNo: index + 1,
      hawbNo: String(docket.hawbNo)
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase(),
      hawbDate: isoDate(docket.hawbDate),
      originPort: airportCode(docket.originPort),
      destinationPort: airportCode(docket.destinationPort),
      shipmentType: 'T',
      totalPackages: Number(docket.pkgs) || null,
      grossWeight: Number(docket.grossWeight) || null,
      itemDescription: String(docket.goodsDesc || '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
        .slice(0, 30),
      docketId: docket.id,
      docketNo: docket.docketNo,
    }));
  const first = dockets[0] || {};
  return {
    success: true,
    docketCount: dockets.length,
    houses,
    master: {
      mawbDate: isoDate(first.mawbDate),
      flightNo: String(first.flightVessel || '')
        .replace(/\s+/g, '')
        .toUpperCase()
        .slice(0, 15),
      originPort: airportCode(first.originPort),
      destinationPort: airportCode(first.destinationPort),
      igmNo: /^\d{1,7}$/.test(String(first.igmNo || '').trim()) ? String(first.igmNo).trim() : '',
      igmDate: isoDate(first.igmDate),
    },
  };
}

/** POST /check - the checks on what is on screen, saved or not. */
export function checkOnScreen(body) {
  const master = cleanFields(body, MASTER_FIELDS);
  const houses = (Array.isArray(body.houses) ? body.houses : [])
    .filter((house) => house.state !== 'DELETED')
    .map((house) => cleanFields(house, HOUSE_FIELDS));
  return { success: true, checks: checkManifest(master, houses) };
}

function requireKeys(master) {
  if (blank(master.customHouse)) throw badRequest('Custom house is required');
  if (blank(master.mawbNo)) throw badRequest('MAWB number is required');
}

// one total-shipment manifest per MAWB and custom house; a part / split shipment may come again
async function refuseSecondManifest(master, exceptId) {
  if (master.shipmentType && master.shipmentType !== 'T') return;
  const other = await ConsolManifest.findOne({
    where: {
      mawbNo: master.mawbNo,
      customHouse: master.customHouse,
      shipmentType: { [Op.or]: ['T', null] },
      status: { [Op.ne]: 'DELETED' },
      ...(exceptId && { id: { [Op.ne]: exceptId } }),
    },
  });
  if (other) {
    throw conflict(
      `MAWB ${master.mawbNo} already has consol manifest ${other.manifestNo || other.id} at ${master.customHouse}. Open that one, or make this a part / split shipment.`,
    );
  }
}

async function saveHouses(manifest, houseRows, transaction) {
  const existing = await ConsolManifestHouse.findAll({ where: { manifestId: manifest.id }, transaction });
  const byId = new Map(existing.map((house) => [house.id, house]));
  const kept = new Set();
  let lineNo = 0;
  for (const row of houseRows) {
    lineNo++;
    const values = { ...cleanFields(row, HOUSE_FIELDS), lineNo };
    const house = row.id ? byId.get(Number(row.id)) : null;
    if (!house) {
      await ConsolManifestHouse.create({ ...values, manifestId: manifest.id, state: 'NEW' }, { transaction });
      continue;
    }
    kept.add(house.id);
    if (house.state === 'DELETED') continue;
    if (house.state === 'FILED') {
      // customs knows this line by its HAWB number: it stays, and a change to the cargo waits for an amendment
      if ('hawbNo' in values && !sameValue(values.hawbNo, house.hawbNo))
        throw badRequest(
          `HAWB ${house.hawbNo} is filed with customs: its number cannot be changed. Delete it with a Delete file and add the new one.`,
        );
      if (AMENDABLE_HOUSE_FIELDS.some((field) => field in values && !sameValue(values[field], house[field])))
        values.needsAmend = true;
    }
    await house.update(values, { transaction });
  }
  for (const house of existing) {
    if (kept.has(house.id) || house.state === 'DELETED') continue;
    if (house.state === 'FILED')
      throw badRequest(
        `HAWB ${house.hawbNo} is filed with customs: it cannot simply be removed. Make a Delete file for it.`,
      );
    await house.destroy({ transaction });
  }
}

/** POST / - a new manifest (a draft: it may be incomplete; the checks run when a file is made). */
export async function createManifest(body, { user, branchId }) {
  const master = cleanFields(body, MASTER_FIELDS);
  requireKeys(master);
  await refuseSecondManifest(master, null);
  const manifest = await sequelize.transaction(async (transaction) => {
    const created = await ConsolManifest.create(
      {
        ...master,
        shipmentType: master.shipmentType || 'T',
        branchId,
        financialYearId: await fyFor(null),
        status: 'DRAFT',
        createdBy: user,
        updatedBy: user,
      },
      { transaction },
    );
    await created.update({ manifestNo: 'CGM/' + String(created.id).padStart(5, '0') }, { transaction });
    await saveHouses(created, Array.isArray(body.houses) ? body.houses : [], transaction);
    return created;
  });
  return { success: true, data: await manifestView(manifest) };
}

/** PUT /:id - the fields and the house lines as they are on screen now. */
export async function updateManifest(id, body, { user, branchWhere }) {
  const manifest = await manifestOr404(id, branchWhere);
  if (manifest.status === 'DELETED') throw conflict('This manifest was deleted at customs: it cannot be changed');
  const master = cleanFields(body, MASTER_FIELDS);
  const next = { ...manifest.toJSON(), ...master };
  requireKeys(next);
  if (manifest.filed && ('mawbNo' in master || 'customHouse' in master)) {
    if (
      !sameValue(master.mawbNo ?? manifest.mawbNo, manifest.mawbNo) ||
      !sameValue(master.customHouse ?? manifest.customHouse, manifest.customHouse)
    )
      throw badRequest('This MAWB is filed with customs: the MAWB number and the custom house cannot be changed');
  }
  await refuseSecondManifest(next, manifest.id);
  await sequelize.transaction(async (transaction) => {
    await manifest.update({ ...master, updatedBy: user }, { transaction });
    if (Array.isArray(body.houses)) await saveHouses(manifest, body.houses, transaction);
  });
  return { success: true, data: await manifestView(await manifest.reload()) };
}

/** DELETE /:id - only a manifest customs never accepted; an accepted one is deleted with a Delete file. */
export async function removeManifest(id, { branchWhere }) {
  const manifest = await manifestOr404(id, branchWhere);
  if (manifest.filed) throw conflict('This manifest is filed with customs. Make a Delete file to take it back.');
  await sequelize.transaction(async (transaction) => {
    await ConsolManifestFiling.destroy({ where: { manifestId: manifest.id }, transaction });
    await ConsolManifestHouse.destroy({ where: { manifestId: manifest.id }, transaction });
    await manifest.destroy({ transaction });
  });
  return { success: true };
}

const pickHouses = (houses, ids) => {
  const wanted = new Set((Array.isArray(ids) ? ids : []).map(Number));
  return houses.filter((house) => wanted.has(house.id));
};

/**
 * Which lines go into a file of this kind, and as what (the rules of the document):
 *   F fresh          - the MAWB as F and every house as F; only before customs accepted the MAWB
 *   S supplementary  - houses added later: the MAWB goes as A, the new houses as S
 *   A amendment      - the MAWB as A, and the filed houses that were changed (or the ones ticked) as A
 *   D delete         - the ticked filed houses as D; the MAWB itself as D only together with all its houses
 */
function linesForKind(manifest, houses, { kind, houseIds, deleteMaster }) {
  const live = liveHouses(houses);
  const filedHouses = live.filter((house) => house.state === 'FILED');
  const newHouses = live.filter((house) => house.state === 'NEW');
  const asType = (type) => (house) => ({ type, house });
  if (kind === 'F') {
    if (manifest.filed)
      throw badRequest(
        'Customs already has this MAWB: make a Supplementary, Amendment or Delete file instead of a Fresh one',
      );
    return { masterType: 'F', lines: live.map(asType('F')), checked: live };
  }
  if (!manifest.filed)
    throw badRequest(`A ${FILE_KINDS[kind]} file needs a manifest customs has accepted. File it Fresh first.`);
  if (kind === 'S') {
    const picked = houseIds ? pickHouses(newHouses, houseIds) : newHouses;
    if (!picked.length)
      throw badRequest('There is no new HAWB line to add: a Supplementary file carries houses that were not filed yet');
    return { masterType: 'A', lines: picked.map(asType('S')), checked: live };
  }
  if (kind === 'A') {
    const picked = houseIds ? pickHouses(filedHouses, houseIds) : filedHouses.filter((house) => house.needsAmend);
    return { masterType: 'A', lines: picked.map(asType('A')), checked: live };
  }
  const picked = deleteMaster ? filedHouses : pickHouses(filedHouses, houseIds);
  if (!picked.length && !deleteMaster) throw badRequest('Tick the filed HAWB lines to delete');
  return { masterType: deleteMaster ? 'D' : '', lines: picked.map(asType('D')), checked: [] };
}

/**
 * POST /:id/file { kind, houseIds?, deleteMaster? } - makes the .cgm file and keeps it. The checks of customs run
 * first; a file is not made while they find an error. The manifest waits for the reply from then on.
 */
export async function makeFile(id, body, { user, branchWhere }) {
  const kind = String(body.kind || 'F').toUpperCase();
  if (!FILE_KINDS[kind]) throw badRequest('kind must be F, S, A or D');
  const manifest = await manifestOr404(id, branchWhere);
  if (manifest.status === 'DELETED') throw conflict('This manifest was deleted at customs');
  const houses = await housesOf(manifest.id);
  const plan = linesForKind(manifest, houses, {
    kind,
    houseIds: body.houseIds,
    deleteMaster: body.deleteMaster === true,
  });

  // a delete carries only the keys; everything else must pass what customs will check
  const checks = kind === 'D' ? checkManifest(manifest, liveHouses(houses)) : checkManifest(manifest, plan.checked);
  const blocking =
    kind === 'D' ? checks.errors.filter((error) => ['004', '005', '006', '008'].includes(error.code)) : checks.errors;
  if (blocking.length)
    throw badRequest(`${blocking.length} thing(s) to put right before the file can be made`, { checks });

  const filing = await ConsolManifestFiling.create({ manifestId: manifest.id, kind, madeBy: user, result: 'WAITING' });
  const content = writeCgm(manifest, { masterType: plan.masterType, houses: plan.lines, controlNo: filing.id });
  await filing.update({
    controlNo: String(filing.id),
    fileName: cgmFileName(manifest, filing.id),
    content,
    lines: JSON.stringify({
      masterType: plan.masterType,
      houses: plan.lines.map(({ type, house }) => ({ houseId: house.id, hawbNo: house.hawbNo, type })),
    }),
  });
  await manifest.update({ status: 'FILE_MADE', updatedBy: user });
  return {
    success: true,
    filing: { ...filingView(filing), content },
    warnings: checks.warnings,
    data: await manifestView(manifest),
  };
}

/** GET /filings/:filingId/download - the file as it was made. */
export async function downloadFiling(filingId, { branchWhere }) {
  const filing = await ConsolManifestFiling.findByPk(filingId);
  if (!filing) throw notFound('File');
  await manifestOr404(filing.manifestId, branchWhere);
  return {
    success: true,
    fileName: filing.fileName,
    content: filing.content || '',
    replyFileName: filing.replyFileName,
    replyContent: filing.replyContent || '',
  };
}

// what an accepted file means for the lines it carried
async function applyAcceptedFiling(manifest, filing, reply, transaction) {
  const sent = parseJson(filing.lines, {});
  const houseIds = (sent.houses || []).map((line) => line.houseId);
  if (filing.kind === 'D') {
    if (houseIds.length)
      await ConsolManifestHouse.update(
        { state: 'DELETED', needsAmend: false },
        { where: { id: houseIds }, transaction },
      );
    if (sent.masterType === 'D') return { status: 'DELETED', filed: false };
    return { status: 'ACCEPTED', filed: true };
  }
  if (houseIds.length)
    await ConsolManifestHouse.update({ state: 'FILED', needsAmend: false }, { where: { id: houseIds }, transaction });
  return {
    status: 'ACCEPTED',
    filed: true,
    ...(reply.igmNo && { igmNo: reply.igmNo.slice(0, 7) }),
    ...(reply.igmDate && { igmDate: reply.igmDate }),
  };
}

/**
 * POST /filings/:filingId/reply { fileName, content } - reads the reply of customs for this file. Accepted: the lines
 * it carried become filed (or deleted) and the IGM number of the reply is put on the manifest. Refused: the manifest
 * shows what customs said, line by line, and can be corrected and filed again.
 */
export async function readReply(filingId, body, { user, branchWhere }) {
  const filing = await ConsolManifestFiling.findByPk(filingId);
  if (!filing) throw notFound('File');
  const manifest = await manifestOr404(filing.manifestId, branchWhere);
  let reply;
  try {
    reply = readCgmReply(body.content);
  } catch (error) {
    throw badRequest(error.message);
  }
  const otherMawb = reply.lines.find((line) => line.mawbNo && line.mawbNo !== manifest.mawbNo);
  if (otherMawb) throw badRequest(`This reply is for MAWB ${otherMawb.mawbNo}, not for ${manifest.mawbNo}`);

  await sequelize.transaction(async (transaction) => {
    await filing.update(
      {
        result: reply.accepted ? 'ACCEPTED' : 'REJECTED',
        replyFileName: String(body.fileName || '').slice(0, 150) || null,
        replyContent: String(body.content || ''),
        replyErrors: JSON.stringify(reply.errors),
        replyBy: user,
        replyAt: new Date(),
      },
      { transaction },
    );
    const changes = reply.accepted
      ? await applyAcceptedFiling(manifest, filing, reply, transaction)
      : { status: manifest.filed ? 'ACCEPTED' : 'REJECTED' };
    await manifest.update({ ...changes, updatedBy: user }, { transaction });
  });
  await manifest.reload();
  return {
    success: true,
    accepted: reply.accepted,
    errors: reply.errors,
    igmNo: reply.igmNo,
    // the reply stays read even when the dockets could not be written: the screen tells, and can try again
    dockets: reply.accepted && reply.igmNo ? await igmOntoDocketsOrProblem(manifest, user) : null,
    data: await manifestView(manifest),
  };
}

// ---------- the IGM number onto the dockets ----------

const DOCKET_ID_CHUNK = 500; // MS SQL takes about 2100 values in one statement

async function docketsById(ids) {
  const dockets = [];
  for (let start = 0; start < ids.length; start += DOCKET_ID_CHUNK) {
    const chunk = ids.slice(start, start + DOCKET_ID_CHUNK);
    const marks = chunk.map(() => '?').join(', ');
    dockets.push(
      ...(await selectRows(`SELECT id, docketNo, mawbNo, igmNo, igmDate FROM Shipments WHERE id IN (${marks})`, chunk)),
    );
  }
  return dockets;
}

/**
 * Puts the IGM number and date of the manifest on the Import Air dockets its lines were fetched from, so the docket,
 * its mails and the customs job made from it carry it too. A docket is written only when it is still on this MAWB.
 * One that already carries ANOTHER IGM number is left as it is and listed, unless overwrite is asked for.
 */
async function igmOntoDockets(manifest, { overwrite = false, user }) {
  const igmNo = String(manifest.igmNo || '').trim();
  const igmDate = isoDate(manifest.igmDate);
  const result = { igmNo, igmDate, written: [], already: [], different: [], otherMawb: [], linesWithoutDocket: 0 };
  const houses = liveHouses(await housesOf(manifest.id));
  result.linesWithoutDocket = houses.filter((house) => !house.docketId).length;
  const ids = [...new Set(houses.map((house) => Number(house.docketId)).filter(Boolean))];
  if (!ids.length) return result;

  const now = new Date().toISOString();
  for (const docket of await docketsById(ids)) {
    const docketIgm = String(docket.igmNo || '').trim();
    const docketDate = isoDate(docket.igmDate);
    if (mawbDigits(docket.mawbNo) !== manifest.mawbNo) {
      result.otherMawb.push({ docketNo: docket.docketNo, mawbNo: docket.mawbNo || '' });
    } else if (docketIgm === igmNo && (docketDate === igmDate || !igmDate)) {
      result.already.push(docket.docketNo);
    } else if (docketIgm && docketIgm !== igmNo && !overwrite) {
      result.different.push({ docketNo: docket.docketNo, igmNo: docketIgm, igmDate: docketDate });
    } else {
      await execute('UPDATE Shipments SET igmNo = ?, igmDate = ?, modifiedBy = ?, updatedAt = ? WHERE id = ?', [
        igmNo,
        igmDate || docket.igmDate || '',
        user,
        now,
        docket.id,
      ]);
      result.written.push(docket.docketNo);
    }
  }
  return result;
}

async function igmOntoDocketsOrProblem(manifest, user) {
  try {
    return await igmOntoDockets(manifest, { user });
  } catch (error) {
    return { igmNo: manifest.igmNo, written: [], already: [], different: [], otherMawb: [], error: error.message };
  }
}

/**
 * POST /:id/igm-to-dockets { overwrite } - the same, asked for from the screen: after the IGM number was typed by
 * hand, or with overwrite to replace another IGM number the dockets carry.
 */
export async function writeIgmToDockets(id, body, { user, branchWhere }) {
  const manifest = await manifestOr404(id, branchWhere);
  if (blank(manifest.igmNo))
    throw badRequest('This manifest has no IGM number yet. Save it with the IGM number first.');
  return { success: true, dockets: await igmOntoDockets(manifest, { overwrite: body.overwrite === true, user }) };
}
