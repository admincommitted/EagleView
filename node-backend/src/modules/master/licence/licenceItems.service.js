import { License, LicenseExportItem, LicenseImportItem, sequelize } from '../../../models/index.js';

// The export and import items of a licence in the Licence master, as iCAFFE keeps them: each import item (Sr No C)
// hangs under an export item (Sr No E). Saved with the licence; a save that sends the lists replaces the saved ones.

const text = (value) => String(value ?? '').trim();
const serial = (value) => {
  const number = parseInt(text(value), 10);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
const amount = (value) => {
  const number = parseFloat(text(value).replace(/,/g, ''));
  return Number.isFinite(number) ? number : null;
};

export const licenceIncludes = () => [
  { model: LicenseExportItem, as: 'exportItems' },
  { model: LicenseImportItem, as: 'importItems' },
];

/** The lists in a saved licence's order: export items by Sr No E, import items by Sr No E then Sr No C. */
export function orderedLicence(record) {
  const licence = record && typeof record.get === 'function' ? record.get({ plain: true }) : record;
  if (!licence) return licence;
  const exportItems = [...(licence.exportItems || [])].sort((a, b) => a.slnoE - b.slnoE);
  const importItems = [...(licence.importItems || [])].sort((a, b) => a.slnoE - b.slnoE || a.slnoC - b.slnoC);
  return { ...licence, exportItems, importItems };
}

/** What stops the item lists of a licence from being saved, in iCAFFE's words; '' when nothing does. */
export function licenceItemsProblem(body) {
  const exportItems = Array.isArray(body && body.exportItems) ? body.exportItems : [];
  const importItems = Array.isArray(body && body.importItems) ? body.importItems : [];
  const exportSerials = new Set();
  for (const item of exportItems) {
    if (!serial(item.slnoE)) return 'Export item: Please enter serial no.';
    if (exportSerials.has(serial(item.slnoE))) return 'Export item: Sr No (E) ' + serial(item.slnoE) + ' is there twice.';
    exportSerials.add(serial(item.slnoE));
    if (!text(item.itemDesc)) return 'Export item ' + serial(item.slnoE) + ': Please enter item description';
    if (!(amount(item.qty) > 0)) return 'Export item ' + serial(item.slnoE) + ': Please enter quantity';
    if (!text(item.unit)) return 'Export item ' + serial(item.slnoE) + ': Please enter unit';
  }
  const importSerials = new Set();
  for (const item of importItems) {
    if (!serial(item.slnoE)) return 'Import item: Please enter Export serial no.';
    if (!exportSerials.has(serial(item.slnoE))) return 'Import item: there is no export item with Sr No (E) ' + serial(item.slnoE) + '.';
    if (!serial(item.slnoC)) return 'Import item: Please enter serial no.';
    const key = serial(item.slnoE) + '/' + serial(item.slnoC);
    if (importSerials.has(key)) return 'Import item: Sr No (C) ' + serial(item.slnoC) + ' is there twice under Sr No (E) ' + serial(item.slnoE) + '.';
    importSerials.add(key);
    if (!text(item.itemDesc)) return 'Import item ' + serial(item.slnoC) + ': Please enter import item description';
    if (!['IMP', 'IND'].includes(text(item.itemType).toUpperCase())) return 'Import item ' + serial(item.slnoC) + ': Please enter import item type';
    if (!(amount(item.qty) > 0)) return 'Import item ' + serial(item.slnoC) + ': Please enter item quantity';
  }
  return '';
}

const exportRow = (licenseId, item) => ({
  licenseId, slnoE: serial(item.slnoE), itemDesc: text(item.itemDesc).toUpperCase(), qty: amount(item.qty), unit: text(item.unit).toUpperCase(),
});
const importRow = (licenseId, item) => ({
  licenseId,
  slnoE: serial(item.slnoE),
  slnoC: serial(item.slnoC),
  itemDesc: text(item.itemDesc).toUpperCase(),
  itemType: text(item.itemType).toUpperCase() || 'IMP',
  qty: amount(item.qty),
  unit: text(item.unit).toUpperCase(),
  balanceQty: amount(item.balanceQty),
  totalCif: amount(item.totalCif),
  cifCurrency: text(item.cifCurrency).toUpperCase(),
});

/** Puts the lists sent with a licence in place of the saved ones (a list that was not sent is left as it is). */
export async function replaceLicenceItems(licenseId, body) {
  const hasExport = Array.isArray(body && body.exportItems);
  const hasImport = Array.isArray(body && body.importItems);
  if (!hasExport && !hasImport) return;
  await sequelize.transaction(async (transaction) => {
    if (hasExport) {
      await LicenseExportItem.destroy({ where: { licenseId }, transaction });
      await LicenseExportItem.bulkCreate(body.exportItems.map((item) => exportRow(licenseId, item)), { transaction });
    }
    if (hasImport) {
      await LicenseImportItem.destroy({ where: { licenseId }, transaction });
      await LicenseImportItem.bulkCreate(body.importItems.map((item) => importRow(licenseId, item)), { transaction });
    }
  });
}

/** One licence with its lists. */
export async function licenceWithItems(id) {
  return orderedLicence(await License.findByPk(id, { include: licenceIncludes() }));
}
