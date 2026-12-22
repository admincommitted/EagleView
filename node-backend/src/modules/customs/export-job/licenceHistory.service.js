import { Op } from 'sequelize';
import { ExportInvoice, ExportItem, ExportJob, ExportLicense, License } from '../../../models/index.js';
import { licenceIncludes, orderedLicence } from '../../master/licence/licenceItems.service.js';

// The exporter's licences of the Licence master with their export / import items and what EagleView's other jobs
// have already debited from each import item, and the licence lines the exporter used on its earlier Shipping Bills,
// newest first. This is the list behind F7 on Reg No
// of the Scheme > License tab: iCAFFE looks up its licence master by the exporter's IEC, and EagleView's own record of
// a licence is the lines already filed with it. Each line carries the export quantity and unit of its item, so the
// screen can work out this job's import quantity at the same rate (iCAFFE takes it from its licence master). Read only.

const MAX_LINES = 2000;
const text = (value) => String(value ?? '').trim();

export async function exporterLicenceHistory({ iec, shipperId, jobId, limit } = {}) {
  const owners = [];
  if (text(iec)) owners.push({ shipperIec: text(iec) });
  const partyId = parseInt(shipperId, 10);
  if (partyId > 0) owners.push({ shipperId: partyId });
  // no exporter on the job yet: nothing to look up (never every exporter's licences)
  if (!owners.length) return [];

  const jobWhere = { [Op.or]: owners };
  const ownJobId = parseInt(jobId, 10);
  if (ownJobId > 0) jobWhere.id = { [Op.ne]: ownJobId };

  const lines = await ExportLicense.findAll({
    where: { regNo: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
    include: [{ model: ExportJob, attributes: ['id', 'jobNo', 'jobDate'], where: jobWhere, required: true }],
    order: [['id', 'DESC']],
    limit: Math.min(Math.max(parseInt(limit, 10) || 500, 1), MAX_LINES),
  });

  const plainLines = lines.map((line) => line.get({ plain: true }));
  const itemOf = await exportItemsOf(plainLines.map((row) => row.exportJobId));

  return plainLines.map((row) => {
    const job = row.ExportJob || {};
    const item = itemOf(row.exportJobId, row.invNo, row.itemNo);
    return {
      regNo: text(row.regNo),
      regDate: text(row.regDate),
      snE: text(row.snE),
      snC: text(row.snC),
      uqc: text(row.uqc),
      expDesc: text(row.expDesc),
      impDesc: text(row.impDesc),
      indImp: text(row.indImp),
      licNo: text(row.licNo),
      licDt: text(row.licDt),
      licType: text(row.licType),
      qty: text(row.qty),
      expQty: item ? text(item.qty) : '',
      expUnit: item ? text(item.unit).toUpperCase() : '',
      jobNo: text(job.jobNo),
      jobDate: job.jobDate || null,
    };
  });
}

// MS SQL takes about 2,100 values in one query: long lists are asked for in parts
const PART = 1000;
async function inParts(values, read) {
  const rows = [];
  for (let start = 0; start < values.length; start += PART) rows.push(...(await read(values.slice(start, start + PART))));
  return rows;
}

// the items of those jobs, found by job + invoice serial + item serial (an item may hold its job only through its invoice)
async function exportItemsOf(jobIds) {
  const ids = [...new Set(jobIds.filter((id) => id != null))];
  const byKey = new Map();
  if (ids.length) {
    const invoices = await inParts(ids, (part) =>
      ExportInvoice.findAll({ attributes: ['id', 'exportJobId'], where: { exportJobId: part }, raw: true }));
    const jobOfInvoice = new Map(invoices.map((invoice) => [invoice.id, invoice.exportJobId]));
    const attributes = ['exportJobId', 'exportInvoiceId', 'invSr', 'itemSr', 'qty', 'unit'];
    const items = [
      ...(await inParts(ids, (part) => ExportItem.findAll({ attributes, where: { exportJobId: part }, raw: true }))),
      ...(await inParts([...jobOfInvoice.keys()], (part) =>
        ExportItem.findAll({ attributes, where: { exportJobId: null, exportInvoiceId: part }, raw: true }))),
    ];
    for (const item of items) {
      const jobId = item.exportJobId ?? jobOfInvoice.get(item.exportInvoiceId);
      const key = jobId + '/' + (parseInt(item.invSr, 10) || 1) + '/' + (parseInt(item.itemSr, 10) || 0);
      if (!byKey.has(key)) byKey.set(key, item);
    }
  }
  return (jobId, invNo, itemNo) => byKey.get(jobId + '/' + (parseInt(invNo, 10) || 1) + '/' + (parseInt(itemNo, 10) || 0)) || null;
}

const serialKey = (value) => {
  const number = parseInt(text(value), 10);
  return Number.isFinite(number) ? String(number) : text(value).toUpperCase();
};

/**
 * The exporter's active licences of the Licence master, each import item with `usedQty`: the Qty of the licence rows
 * of EagleView's other jobs with the same Reg No (or Licence No), Sr No E and Sr No C.
 */
export async function exporterLicences({ iec, shipperId, jobId } = {}) {
  const owners = [];
  if (text(iec)) owners.push({ iecNo: text(iec) });
  const partyId = parseInt(shipperId, 10);
  if (partyId > 0) owners.push({ partyId });
  if (!owners.length) return [];
  const licences = (await License.findAll({ where: { isActive: true, [Op.or]: owners }, include: licenceIncludes() })).map(orderedLicence);
  if (!licences.length) return [];

  // compared in capitals: a Reg No typed in small letters on a job is the same licence
  const numbers = [...new Set(licences.flatMap((licence) => [text(licence.regNo), text(licence.licenseNumber)]).filter(Boolean).map((n) => n.toUpperCase()))];
  const ownJobId = parseInt(jobId, 10);
  const { fn, col, where } = ExportLicense.sequelize;
  const used = await inParts(numbers, (part) =>
    ExportLicense.findAll({
      attributes: ['regNo', 'licNo', 'snE', 'snC', 'qty', 'exportJobId'],
      where: {
        [Op.and]: [
          { [Op.or]: [where(fn('UPPER', col('regNo')), { [Op.in]: part }), where(fn('UPPER', col('licNo')), { [Op.in]: part })] },
          ...(ownJobId > 0 ? [{ exportJobId: { [Op.ne]: ownJobId } }] : []),
        ],
      },
      raw: true,
    }));
  return licences.map((licence) => {
    const mine = (row) =>
      (text(licence.regNo) && text(row.regNo).toUpperCase() === text(licence.regNo).toUpperCase()) ||
      (text(licence.licenseNumber) && text(row.licNo).toUpperCase() === text(licence.licenseNumber).toUpperCase());
    const rows = used.filter(mine);
    const importItems = licence.importItems.map((item) => {
      const usedQty = rows
        .filter((row) => serialKey(row.snC) === serialKey(item.slnoC) && (!text(row.snE) || serialKey(row.snE) === serialKey(item.slnoE)))
        .reduce((sum, row) => sum + (parseFloat(text(row.qty)) || 0), 0);
      return { ...item, usedQty: Number(usedQty.toFixed(5)) };
    });
    return { ...licence, importItems };
  });
}
