import { Op } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../core/http/index.js';
import { Department, POItem } from '../../../models/index.js';

const fail = (ErrorClass, message) => new ErrorClass(message, { body: { success: false, error: message } });

async function ensureUniqueFields({ code, name }, exceptId, transaction) {
  const rows = await Department.findAll({ attributes: ['id', 'code', 'name'], transaction });
  const wantedCode = code ? code.trim().toUpperCase() : null;
  const wantedName = name ? name.trim().toUpperCase() : null;

  for (const row of rows) {
    if (exceptId != null && String(row.id) === String(exceptId)) continue;
    if (wantedCode && row.code && String(row.code).trim().toUpperCase() === wantedCode) {
      throw fail(ConflictError, `Department code "${code}" already exists`);
    }
    if (wantedName && row.name && String(row.name).trim().toUpperCase() === wantedName) {
      throw fail(ConflictError, `Department "${name}" already exists`);
    }
  }
}

export async function listDepartments({ all } = {}) {
  const where = all ? undefined : { isactive: true };
  return Department.findAll({
    where,
    order: [
      ['isactive', 'DESC'],
      ['name', 'ASC'],
      ['id', 'ASC'],
    ],
  });
}

export async function createDepartment(data) {
  if (!data.name) throw fail(BadRequestError, 'Department name is required');
  return sequelize.transaction(async (transaction) => {
    await ensureUniqueFields(data, null, transaction);
    return Department.create(data, { transaction });
  });
}

export async function updateDepartment(id, data) {
  return sequelize.transaction(async (transaction) => {
    const dept = await Department.findByPk(id, { transaction });
    if (!dept) throw fail(NotFoundError, 'Department not found');

    await ensureUniqueFields(
      {
        code: data.code !== undefined ? data.code : dept.code,
        name: data.name !== undefined ? data.name : dept.name,
      },
      dept.id,
      transaction,
    );

    const prevName = dept.name;
    await dept.update(data, { transaction });

    if (data.name && data.name !== prevName) {
      await POItem.update({ department: dept.name }, { where: { departmentId: dept.id }, transaction });
    }
    return dept;
  });
}

export async function deleteDepartment(id) {
  const dept = await Department.findByPk(id);
  if (!dept) throw fail(NotFoundError, 'Department not found');

  const usedCount = await POItem.count({
    where: { [Op.or]: [{ departmentId: dept.id }, { department: dept.name }] },
  });
  if (usedCount > 0) {
    throw fail(
      ConflictError,
      `Department "${dept.name}" is used in ${usedCount} PO item(s) — mark it Inactive instead`,
    );
  }
  await dept.destroy();
}
