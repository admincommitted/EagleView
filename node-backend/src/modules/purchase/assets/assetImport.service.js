// Old assets from an Excel sheet (computers, printers, ACs already in the office). The screen reads the sheet and
// sends the rows; every row is checked first and nothing is saved while any row has a problem.
import { Op } from 'sequelize';
import { Asset, AssetAssignment, sequelize } from '../../../models/index.js';
import { ISO_DAY, badRequest, tagOf, text, todayIst } from './assetCommon.js';
import { BadRequestError } from '../../../core/http/index.js';
import { findCategory, nextTag } from './assetCategories.service.js';
import { cleanDetails, registerFields } from './assetRegister.service.js';
import { activeUsers } from '../../../utils/common/alertAudience.js';
import { userForName } from './assetHolderNames.js';

const MAX_IMPORT_ROWS = 2000;
const MAX_SHOWN_PROBLEMS = 25;

const dayOrBlank = (value) => text(value);

/** The problems of one row (its line number in the sheet is row.line). */
function rowProblems(row) {
  const problems = [];
  if (!text(row.assetName)) problems.push('Asset Name is empty');
  const value = text(row.purchaseValue);
  if (value !== '' && !(Number(value) >= 0)) problems.push(`Value "${value}" is not a number`);
  [['inwardDate', 'Inward Date'], ['warrantyExpiryDate', 'Warranty Till'], ['assignedDate', 'Assigned On']].forEach(([key, label]) => {
    const day = dayOrBlank(row[key]);
    if (day && !ISO_DAY.test(day)) problems.push(`${label} "${day}" is not a date`);
  });
  return problems;
}

/** Saves the rows as assets (tag AST-xxxxx unless the sheet gives one); assigned rows get their assignment too. */
export async function importAssets(body, doneBy) {
  const rows = Array.isArray(body && body.rows) ? body.rows : [];
  if (!rows.length) throw badRequest('The sheet has no rows');
  if (rows.length > MAX_IMPORT_ROWS) throw badRequest(`At most ${MAX_IMPORT_ROWS} rows at a time`);

  // one category per sheet (from the category's own template): its boxes are checked row by row
  const category = body.categoryId ? await findCategory(body.categoryId) : null;
  if (body.categoryId && !category) throw badRequest('Category not found');
  const problems = [];
  rows.forEach((row, index) => {
    rowProblems(row).forEach((problem) => problems.push(`Row ${row.line || index + 2}: ${problem}`));
    if (category) {
      try {
        cleanDetails(category, row.details || {});
      } catch (error) {
        problems.push(`Row ${row.line || index + 2}: ${error.message}`);
      }
    }
  });
  const tags = rows.map((row) => text(row.assetTag).toUpperCase()).filter(Boolean);
  tags.filter((tag, index) => tags.indexOf(tag) !== index).forEach((tag) => problems.push(`Asset Code ${tag} is twice in the sheet`));
  if (tags.length) {
    const taken = await Asset.findAll({ where: { assetTag: { [Op.in]: [...new Set(tags)] } }, attributes: ['assetTag'], raw: true });
    taken.forEach((asset) => problems.push(`Asset Code ${asset.assetTag} is already in use`));
  }
  if (problems.length) {
    const shown = problems.slice(0, MAX_SHOWN_PROBLEMS);
    const message = `Nothing imported. ${problems.length} problem(s): ${shown.join('; ')}${problems.length > shown.length ? ' ...' : ''}`;
    throw new BadRequestError(message, { body: { error: message, problems } });
  }

  const today = todayIst();
  // a name of the sheet that is exactly one user's name puts the asset in that user's name; any other name is kept
  // as written and can be matched later (Asset & Stock > By Employee > Match old names)
  const users = await activeUsers();
  return sequelize.transaction(async (transaction) => {
    let created = 0;
    for (const row of rows) {
      const assignedTo = text(row.assignedTo).toUpperCase() || null;
      const department = text(row.department) || null;
      const assigned = Boolean(assignedTo || department);
      const inwardDate = dayOrBlank(row.inwardDate) || today;
      const assignedDate = assigned ? dayOrBlank(row.assignedDate) || inwardDate : null;
      const register = category ? (await registerFields({ ...row, categoryId: category.id })).values : {};
      const asset = await Asset.create({
        ...register,
        vendorName: text(row.vendorName) || null,
        billNo: text(row.billNo) || null,
        assetName: text(row.assetName).toUpperCase(),
        category: category ? category.name : text(row.category) || 'General',
        description: text(row.description) || null,
        branch: text(row.branch) || 'Head Office',
        purchaseValue: text(row.purchaseValue) === '' ? null : Number(row.purchaseValue),
        warrantyExpiryDate: dayOrBlank(row.warrantyExpiryDate) || null,
        inwardDate,
        status: assigned ? 'ASSIGNED' : 'IN_STOCK',
        assignedTo,
        assignedUserId: assignedTo ? (userForName(assignedTo, users) || {}).id || null : null,
        assignedDepartment: department,
        assignedDate,
        assetTag: text(row.assetTag).toUpperCase() || (category ? await nextTag(category.code, transaction) : null),
      }, { transaction });
      if (!asset.assetTag) await asset.update({ assetTag: tagOf(asset.id) }, { transaction });
      await AssetAssignment.create({ assetId: asset.id, action: 'INWARD', actionDate: inwardDate, remarks: 'Imported from Excel', branch: asset.branch, doneBy }, { transaction });
      if (assigned) {
        await AssetAssignment.create({ assetId: asset.id, action: 'ASSIGN', assignedTo, department, actionDate: assignedDate, remarks: 'Imported from Excel', branch: asset.branch, doneBy }, { transaction });
      }
      created += 1;
    }
    return { created };
  });
}


