import { Op, QueryTypes } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { DutyNotifDetail, DutyNotifHeader } from '../../../models/index.js';
import { cleanBody } from '../shared/cleanBody.js';
import { dutyLineProblem, flagWord, tidyDutyLine } from '../../../utils/customs/dutyFlags.js';

const DEFAULT_NOTIFICATION_TYPE = 'CUSTOM';
const ISO_DAY_START = /^(\d{4})-(\d{2})-(\d{2})/;
const DAY_MONTH_YEAR = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;

const failed = (ErrorClass, message) => new ErrorClass(message, { body: { error: message } });

/** yyyy-mm-dd or dd/mm/yyyy -> yyyy-mm-dd; anything else null */
function dayOf(value) {
  const text = String(value || '').trim();
  let match = ISO_DAY_START.exec(text);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  match = DAY_MONTH_YEAR.exec(text);
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  return null;
}

/** One notification's serial rows (with 200,000+ serial rows the screen loads them per notification). */
export const notificationDetails = (headerId) =>
  DutyNotifDetail.findAll({ where: { headerId }, order: [['id', 'ASC']] });

/**
 * Every notification header with the number of its serial rows. The serial rows themselves are never part of this
 * list: one answer holding all 200,000+ of them took the server down twice, so they are read one notification at a
 * time (notificationDetails), whatever the caller asks for.
 */
export async function listNotifications() {
  const rows = await sequelize.query(
    'SELECT h.*, (SELECT count(*) FROM DutyNotifDetails d WHERE d.headerId = h.id) AS detailCount ' +
      'FROM DutyNotifHeaders h ORDER BY h.type, h.notifNo',
    { type: QueryTypes.SELECT },
  );
  return rows.map((row) => ({ ...row, isActive: row.isActive === 1 || row.isActive === true }));
}

async function headerOfUploadRow(item, notifNo, transaction) {
  const type = (item.type || DEFAULT_NOTIFICATION_TYPE).toUpperCase();
  // a notification no. is unique per type (IGST 001/2017 and ADD 001/2017 differ)
  const [header] = await DutyNotifHeader.findOrCreate({
    where: { notifNo, type },
    defaults: { type, effectiveDate: dayOf(item.headerDate), isActive: true },
    transaction,
  });
  return header;
}

async function refreshHeaderFromUploadRow(header, item, transaction) {
  const changes = {};
  if (item.type) changes.type = String(item.type).toUpperCase();
  if (dayOf(item.headerDate)) changes.effectiveDate = dayOf(item.headerDate);
  if (Object.keys(changes).length) await header.update(changes, { transaction });
}

const SUB_TYPES = ['C', 'D', 'F', 'G', 'R', 'S', 'W'];
const isYes = (value) => value === true || /^(y|yes|true|1)$/i.test(String(value ?? '').trim());

/**
 * The duty side of an upload row. A sheet without the newer columns (DutyFlag, DutyAmount ...) says nothing about
 * them, so they are left as they are in the master - the same old file uploaded again must not wipe them.
 */
function dutySideOfUploadRow(item) {
  const values = {};
  if (flagWord(item.dutyFlag)) values.dutyFlag = flagWord(item.dutyFlag);
  if (parseFloat(item.dutyAmount) > 0) values.dutyAmount = parseFloat(item.dutyAmount);
  if (String(item.dutyUqc || '').trim()) values.dutyUqc = String(item.dutyUqc).trim().toUpperCase();
  const subType = String(item.subType || '')
    .trim()
    .toUpperCase()
    .charAt(0);
  if (SUB_TYPES.includes(subType)) values.subType = subType;
  if (String(item.conditional ?? '').trim()) values.isConditional = isYes(item.conditional);
  return values;
}

const detailValuesOf = (item) => ({
  tariffHead: String(item.tariffHead || '').trim(),
  specificSeries: item.specificSeries || '',
  dutyRate: parseFloat(item.dutyRate) || 0,
  itemDescription: item.itemDescription || '',
  conditionNo: item.conditionNo || '',
  effectiveDate: dayOf(item.detailDate),
  ...dutySideOfUploadRow(item),
});

// One serial has a row for each tariff head it covers (002/2007 S.No. 2 has dozens), and one for "any chapter".
const sameTariffHead = (tariffHead) => {
  const head = String(tariffHead || '').trim();
  return head ? { tariffHead: head } : { [Op.or]: [{ tariffHead: null }, { tariffHead: '' }] };
};

/**
 * POST /dutynotifs/bulk-upload [{ notifNo, type, headerDate, serialNo, ... }]: a serial no + tariff head already in
 * the notification is updated (the same file uploaded twice does not double the rows); the header's type / date are
 * updated too. Matched by the serial alone, the second tariff head of a serial overwrote the first.
 */
export async function bulkUploadNotifications(items) {
  const seenHeaders = new Set();
  let created = 0;
  let updated = 0;
  await sequelize.transaction(async (transaction) => {
    for (const item of items) {
      const notifNo = String(item.notifNo || '').trim();
      if (!notifNo) continue;
      const header = await headerOfUploadRow(item, notifNo, transaction);
      if (!seenHeaders.has(header.id)) {
        seenHeaders.add(header.id);
        await refreshHeaderFromUploadRow(header, item, transaction);
      }
      const serialNo = String(item.serialNo || '').trim();
      if (!serialNo) continue;
      const values = detailValuesOf(item);
      const existing = await DutyNotifDetail.findOne({
        where: { headerId: header.id, serialNo, ...sameTariffHead(values.tariffHead) },
        transaction,
      });
      if (existing) {
        await existing.update(values, { transaction });
        updated++;
      } else {
        await DutyNotifDetail.create({ ...values, serialNo, headerId: header.id }, { transaction });
        created++;
      }
    }
  });
  return { message: 'Bulk upload successful', headers: seenHeaders.size, created, updated };
}

export const createNotification = (body) => DutyNotifHeader.create(cleanBody(DutyNotifHeader, body));

export async function updateNotification(id, body) {
  await DutyNotifHeader.update(cleanBody(DutyNotifHeader, body), { where: { id } });
  const notification = await DutyNotifHeader.findByPk(id);
  if (!notification) throw failed(NotFoundError, 'Notification not found');
  return notification;
}

/** A notification goes with its serial numbers. */
export async function deleteNotification(id) {
  await sequelize.transaction(async (transaction) => {
    await DutyNotifDetail.destroy({ where: { headerId: id }, transaction });
    await DutyNotifHeader.destroy({ where: { id }, transaction });
  });
}

/**
 * A serial as it is kept. Effective Duty and Additional Duty (CVD) each have a flag, a rate %, an amount per unit and
 * its unit, as on iCAFFE's Notification Master; a line that lacks what its flag needs is refused. The CVD line is checked only when something is filled in it.
 */
function checkedSerial(detail) {
  const next = { ...detail };
  // no flag on the row: a rate stands as Advalorem; with no rate either the serial is "rate not given" and stays so
  const rateGiven = detail.dutyRate !== null && detail.dutyRate !== undefined && detail.dutyRate !== '';
  const duty = {
    flag: detail.dutyFlag || (rateGiven ? 'ADVALOREM' : 'BLANK'),
    rate: detail.dutyRate,
    amount: detail.dutyAmount,
    uqc: detail.dutyUqc,
  };
  const dutyProblem = dutyLineProblem(duty, 'Effective Duty');
  if (dutyProblem) throw failed(BadRequestError, dutyProblem);
  const tidyDuty = tidyDutyLine(duty);
  Object.assign(next, {
    dutyFlag: tidyDuty.flag,
    dutyRate: tidyDuty.rate,
    dutyAmount: tidyDuty.amount,
    dutyUqc: tidyDuty.uqc,
  });

  const cvd = { flag: detail.cvdFlag, rate: detail.cvdRate, amount: detail.cvdAmount, uqc: detail.cvdUqc };
  const cvdFilled = flagWord(cvd.flag) && flagWord(cvd.flag) !== 'BLANK';
  if (cvdFilled) {
    const cvdProblem = dutyLineProblem(cvd, 'Additional Duty (CVD)');
    if (cvdProblem) throw failed(BadRequestError, cvdProblem);
    const tidyCvd = tidyDutyLine(cvd);
    Object.assign(next, {
      cvdFlag: tidyCvd.flag,
      cvdRate: tidyCvd.rate,
      cvdAmount: tidyCvd.amount,
      cvdUqc: tidyCvd.uqc,
    });
  } else {
    Object.assign(next, { cvdFlag: flagWord(cvd.flag) || null, cvdRate: 0, cvdAmount: 0, cvdUqc: '' });
  }
  const subType = String(detail.subType || '')
    .trim()
    .toUpperCase();
  if (subType && !SUB_TYPES.includes(subType)) throw failed(BadRequestError, 'Sub type is not one of the list');
  next.subType = subType || null;
  return next;
}

const serialName = (detail) =>
  `Serial no ${detail.serialNo}${String(detail.tariffHead || '').trim() ? ` for tariff head ${String(detail.tariffHead).trim()}` : ''}`;

export async function createNotificationDetail(body) {
  const detail = cleanBody(DutyNotifDetail, body);
  if (!detail.headerId) throw failed(BadRequestError, 'Choose the notification first');
  if (!String(detail.serialNo || '').trim()) throw failed(BadRequestError, 'Serial no is required');
  // the same serial may be added for another tariff head, as iCAFFE's "Add CTH" does
  const duplicate = await DutyNotifDetail.findOne({
    where: {
      headerId: detail.headerId,
      serialNo: String(detail.serialNo).trim(),
      ...sameTariffHead(detail.tariffHead),
    },
  });
  if (duplicate) throw failed(ConflictError, `${serialName(detail)} already exists in this notification`);
  return DutyNotifDetail.create(checkedSerial(detail));
}

export async function updateNotificationDetail(id, body) {
  const detail = await DutyNotifDetail.findByPk(id);
  if (!detail) throw failed(NotFoundError, 'Serial no not found');
  // checked as the serial will stand: what is not sent stays as it is
  const changes = cleanBody(DutyNotifDetail, body);
  const checked = checkedSerial({ ...detail.get({ plain: true }), ...changes });
  const dutySide = [
    'dutyFlag',
    'dutyRate',
    'dutyAmount',
    'dutyUqc',
    'cvdFlag',
    'cvdRate',
    'cvdAmount',
    'cvdUqc',
    'subType',
  ];
  await detail.update({ ...changes, ...Object.fromEntries(dutySide.map((name) => [name, checked[name]])) });
  return detail;
}

export const deleteNotificationDetail = (id) => DutyNotifDetail.destroy({ where: { id } });
