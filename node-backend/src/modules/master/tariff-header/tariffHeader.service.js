import { Op } from 'sequelize';
import { sequelize } from '../../../config/database.js';
import { BadRequestError, NotFoundError } from '../../../core/http/index.js';
import { TariffComponent, TariffHeader } from '../../../models/index.js';
import { cleanBody } from '../shared/cleanBody.js';
import { checkMasterNotInUse } from '../shared/masterInUse.js';
import { dutyLineProblem, tidyDutyLine } from '../../../utils/customs/dutyFlags.js';

const DEFAULT_LIST_LIMIT = 5000;
const MAX_LIST_LIMIT = 20000;
const HSN_PATTERN = /^\d{8}$/;
const HSN_MESSAGE = 'HSN / CTH must be 8 digits';
// a search text without digits must not match every HSN code
const NO_HSN_MATCH = '__none__';

const failed = (ErrorClass, message) => new ErrorClass(message, { body: { error: message } });

function tariffSearchWhere(text) {
  if (!text) return undefined;
  const digits = text.replace(/\D/g, '');
  return {
    [Op.or]: [
      { hsnCode: { [Op.like]: digits ? `${text.replace(/[^0-9]/g, '')}%` : NO_HSN_MATCH } },
      { description: { [Op.like]: `%${text}%` } },
    ],
  };
}

// a code that has left the customs tariff is marked old (isActive false); an empty mark is an ordinary line
const STILL_IN_TARIFF = { [Op.or]: [{ isActive: null }, { isActive: true }] };

/**
 * GET /tariffheaders/all?q=&limit=&all=1 (HSN or description), so a full tariff (~12,000 lines) is not sent every time.
 * The job screens get the lines still in the tariff; the master screen asks with all=1 and gets the old codes too.
 */
export function listTariffHeaders({ q, limit, all }) {
  const text = String(q || '').trim();
  const withOldCodes = ['1', 'true'].includes(String(all ?? '').toLowerCase());
  const conditions = [tariffSearchWhere(text), withOldCodes ? null : STILL_IN_TARIFF].filter(Boolean);
  return TariffHeader.findAll({
    where: conditions.length ? { [Op.and]: conditions } : undefined,
    include: [{ model: TariffComponent, as: 'components' }],
    order: [['hsnCode', 'ASC']],
    limit: Math.min(parseInt(limit, 10) || DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT),
  });
}

export async function createTariffHeader(body) {
  const header = cleanBody(TariffHeader, body);
  if (!HSN_PATTERN.test(String(header.hsnCode || '').trim())) throw failed(BadRequestError, HSN_MESSAGE);
  return TariffHeader.create(header);
}

export async function updateTariffHeader(id, body) {
  const changes = cleanBody(TariffHeader, body);
  if (changes.hsnCode !== undefined && !HSN_PATTERN.test(String(changes.hsnCode).trim()))
    throw failed(BadRequestError, HSN_MESSAGE);
  delete changes.components;
  await TariffHeader.update(changes, { where: { id } });
  const header = await TariffHeader.findByPk(id);
  if (!header) throw failed(NotFoundError, 'Tariff line not found');
  return header;
}

/** A tariff line goes with its duty lines; one that jobs use stays. */
export async function deleteTariffHeader(id) {
  await checkMasterNotInUse('tariffheaders', await TariffHeader.findByPk(id));
  await sequelize.transaction(async (transaction) => {
    await TariffComponent.destroy({ where: { tariffHeaderId: id }, transaction });
    await TariffHeader.destroy({ where: { id }, transaction });
  });
}

/**
 * A duty line as it is kept: the flag as its word (Advalorem, Specific, Sum, Difference, Lower, Higher, Blank) and
 * only the side the flag uses. A line that lacks what its flag needs is refused - "Higher" with no amount would be
 * worked out as the rate alone.
 */
function checkedDutyLine(component) {
  const line = { flag: component.calculationFlag, rate: component.rate, amount: component.amount, uqc: component.uqc };
  const problem = dutyLineProblem(line, String(component.dutyCategory || 'Duty'));
  if (problem) throw failed(BadRequestError, problem);
  const tidy = tidyDutyLine(line);
  return { ...component, calculationFlag: tidy.flag, rate: tidy.rate ?? 0, amount: tidy.amount, uqc: tidy.uqc };
}

export async function createTariffComponent(body) {
  const component = cleanBody(TariffComponent, body);
  if (!component.tariffHeaderId) throw failed(BadRequestError, 'Choose the tariff line first');
  return TariffComponent.create(checkedDutyLine(component));
}

export async function updateTariffComponent(id, body) {
  const component = await TariffComponent.findByPk(id);
  if (!component) throw failed(NotFoundError, 'Duty line not found');
  const changes = cleanBody(TariffComponent, body);
  // the line is checked as it will stand: what is not sent stays as it is
  const merged = checkedDutyLine({ ...component.get({ plain: true }), ...changes });
  await component.update({
    ...changes,
    calculationFlag: merged.calculationFlag,
    rate: merged.rate,
    amount: merged.amount,
    uqc: merged.uqc,
  });
  return component;
}

export const deleteTariffComponent = (id) => TariffComponent.destroy({ where: { id } });
