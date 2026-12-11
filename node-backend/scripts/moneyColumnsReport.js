// READ-ONLY report on the money / quantity columns that are not stored as exact numbers (DECIMAL).
// It changes nothing. It shows, per column, what stands in the way of making it a DECIMAL column:
//   - a TEXT / STRING column: how many values are filled, and how many of them are not a number ("12,500.00" with
//     commas is counted as a number; "NA", "12.5 KGS", "1/2" are not) - with a few examples
//   - a FLOAT column: how many values carry more than 4 decimals (FLOAT is an approximate type: 0.1 + 0.2 is not 0.3)
// The report is printed and written to logs\money_columns_report.txt. Send it to the developer: the columns with
// "0 not a number" can be changed to DECIMAL safely, the others need their values corrected first.
//
//   node scripts/moneyColumnsReport.js
import fs from 'node:fs';
import path from 'node:path';
import { QueryTypes } from 'sequelize';
import { sequelize } from '../src/config/database.js';
import { LOGS_DIR } from '../src/config/env.js';
import * as models from '../src/models/index.js';

const MONEY_NAME =
  /(amount|amt|value|rate|price|duty|total|qty|quantity|weight|wt$|tax|igst|cgst|sgst|cess|freight|insurance|charge|cost|balance|debit|credit|discount|commission|tds|fob|cif|assess)/i;
const NOT_MONEY_NAME = /(code|type|unit|uom|name|desc|remark|note|date|by$|at$|status|flag|currency|no$|number|id$|text|json|basis|mode)/i;
const EXAMPLES_SHOWN = 5;

const typeNameOf = (attribute) => String((attribute.type && attribute.type.key) || attribute.type || '').toUpperCase();
const select = (sql) => sequelize.query(sql, { type: QueryTypes.SELECT, __noScope: true });
const q = (name) => `[${String(name).replace(/]/g, ']]')}]`;

function candidates() {
  const found = [];
  for (const Model of Object.values(models)) {
    if (!Model || !Model.rawAttributes || !Model.getTableName) continue;
    for (const [name, attribute] of Object.entries(Model.rawAttributes)) {
      const type = typeNameOf(attribute);
      const approximate = ['FLOAT', 'DOUBLE', 'DOUBLE PRECISION', 'REAL'].includes(type);
      const text = ['STRING', 'TEXT', 'CHAR'].includes(type);
      if (!approximate && !text) continue;
      if (!MONEY_NAME.test(name) || (text && NOT_MONEY_NAME.test(name))) continue;
      found.push({ table: String(Model.getTableName()), column: attribute.field || name, type, text });
    }
  }
  return found.sort((a, b) => (a.table + a.column).localeCompare(b.table + b.column));
}

async function checkText({ table, column }) {
  const value = `LTRIM(RTRIM(CAST(${q(column)} AS NVARCHAR(400))))`;
  const number = `TRY_CONVERT(DECIMAL(28, 6), REPLACE(${value}, ',', ''))`;
  const [counts] = await select(
    `SELECT COUNT(*) AS filled, SUM(CASE WHEN ${number} IS NULL THEN 1 ELSE 0 END) AS notNumber
       FROM ${q(table)} WHERE ${q(column)} IS NOT NULL AND ${value} <> ''`,
  );
  let examples = [];
  if (Number(counts.notNumber) > 0) {
    examples = await select(
      `SELECT DISTINCT TOP ${EXAMPLES_SHOWN} ${value} AS value FROM ${q(table)}
        WHERE ${q(column)} IS NOT NULL AND ${value} <> '' AND ${number} IS NULL`,
    );
  }
  return { filled: Number(counts.filled) || 0, problem: Number(counts.notNumber) || 0, examples: examples.map((row) => row.value) };
}

async function checkFloat({ table, column }) {
  const [counts] = await select(
    `SELECT COUNT(*) AS filled, SUM(CASE WHEN ABS(${q(column)} - ROUND(${q(column)}, 4)) > 0.00000001 THEN 1 ELSE 0 END) AS manyDecimals
       FROM ${q(table)} WHERE ${q(column)} IS NOT NULL`,
  );
  return { filled: Number(counts.filled) || 0, problem: Number(counts.manyDecimals) || 0, examples: [] };
}

async function run() {
  const lines = [`EagleView - money / quantity columns that are not DECIMAL   (${new Date().toLocaleString('en-IN')})`, ''];
  let ready = 0;
  let blocked = 0;
  for (const target of candidates()) {
    const name = `${target.table}.${target.column} (${target.type})`;
    try {
      const result = target.text ? await checkText(target) : await checkFloat(target);
      if (result.filled === 0) {
        lines.push(`${name}: empty`);
      } else if (result.problem === 0) {
        ready += 1;
        lines.push(`${name}: ${result.filled} value(s), all ${target.text ? 'numbers' : 'within 4 decimals'} - can become DECIMAL`);
      } else {
        blocked += 1;
        const what = target.text ? 'not a number' : 'with more than 4 decimals';
        const shown = result.examples.length ? `   e.g. ${result.examples.map((value) => JSON.stringify(value)).join(', ')}` : '';
        lines.push(`${name}: ${result.filled} value(s), ${result.problem} ${what}${shown}`);
      }
    } catch (error) {
      lines.push(`${name}: could not be read - ${error.original?.message || error.message}`);
    }
  }
  lines.push('', `Can become DECIMAL as they are: ${ready}    Need their values corrected first: ${blocked}`);
  const report = lines.join('\r\n');
  console.log(report);
  try {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOGS_DIR, 'money_columns_report.txt'), report);
    console.log(`\nWritten to ${path.join(LOGS_DIR, 'money_columns_report.txt')}`);
  } catch (error) {
    console.log(`\nThe report file could not be written: ${error.message}`);
  }
}

run()
  .catch((error) => {
    console.error('FAILED:', error.message);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
