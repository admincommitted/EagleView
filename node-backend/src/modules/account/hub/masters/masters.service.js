import { MASTER_DEFINITIONS, ensureMasterTable } from '../shared/masterDefinitions.service.js';
import { runSql, selectRows } from '../shared/hubQuery.service.js';
import { nowIso } from '../shared/hubFormat.service.js';
import { notFound } from '../shared/hubHttp.js';
import { cleanMasterRow, columnValuesOf, refuse, rowsOf, typeNameOf } from './masterRow.js';

function masterKindOf(kind) {
  const masterKind = String(kind || '').toLowerCase();
  if (!MASTER_DEFINITIONS[masterKind]) throw notFound('Unknown master');
  return masterKind;
}

const choicesOf = (type) => (String(type).includes(':') ? String(type).split(':')[1].split(',') : null);

/** One box as the screen needs it: its kind, choices, size and when it is locked. */
function describeField([key, label, type, required, options = {}]) {
  const { cols, hide, ...shown } = options;
  return {
    key,
    label,
    type: typeNameOf(type),
    options: choicesOf(type),
    required: !!required,
    ...shown,
    ...(cols && { cols: cols.map(describeField) }),
  };
}

export const listMasterKinds = () =>
  Object.entries(MASTER_DEFINITIONS).map(([kind, master]) => ({ kind, title: master.title }));

export function describeMaster(kind) {
  const masterKind = masterKindOf(kind);
  const master = MASTER_DEFINITIONS[masterKind];
  return {
    kind: masterKind,
    title: master.title,
    fields: master.fields.filter(([, , , , options = {}]) => !options.hide).map(describeField),
    buttons: master.buttons || ['save', 'modify', 'delete', 'clear'],
    printLabel: master.printLabel || 'Print',
    search: master.search || [],
    grid: master.grid || null,
    gridLabels: master.gridLabels || {},
    audit: !!master.audit,
  };
}

const gridKeysOf = (master) => master.fields.filter(([, , type]) => typeNameOf(type) === 'rows').map(([key]) => key);

export async function listMasterRows(kind) {
  const master = await ensureMasterTable(masterKindOf(kind));
  const rows = await selectRows(`SELECT * FROM ${master.table} ORDER BY id DESC`);
  const gridKeys = gridKeysOf(master);
  if (!gridKeys.length) return rows;
  return rows.map((row) => ({ ...row, ...Object.fromEntries(gridKeys.map((key) => [key, rowsOf(row[key])])) }));
}

/** An entry that must not repeat (same SAC code, same charge for an airline) is refused with the master's own words. */
async function refuseRepeat(master, row, id) {
  if (!master.unique) return;
  const [keys, message] = master.unique;
  if (keys.some((key) => row[key] === null || row[key] === undefined || row[key] === '')) return;
  const found = await selectRows(
    `SELECT TOP 1 id FROM ${master.table} WHERE ${keys.map((key) => key + ' = ?').join(' AND ')} AND id <> ?`,
    [...keys.map((key) => row[key]), id || 0],
  );
  if (found.length) throw refuse(message);
}

/** The next running number of a master that numbers its own entries (Charge Rules: Rule No). */
async function nextNumber(master) {
  const [last] = await selectRows(`SELECT MAX(${master.autoNumber}) lastNumber FROM ${master.table}`);
  return (Number(last && last.lastNumber) || 0) + 1;
}

export async function createMasterRow(kind, body, userName = '') {
  const master = await ensureMasterTable(masterKindOf(kind));
  const row = cleanMasterRow(master, body);
  await refuseRepeat(master, row);
  if (master.autoNumber) row[master.autoNumber] = await nextNumber(master);
  if (master.audit) row.enteredBy = userName || null;
  const stamp = nowIso();
  const values = columnValuesOf(row);
  const keys = Object.keys(values);
  await runSql(
    `INSERT INTO ${master.table} (${keys.join(', ')}, createdAt, updatedAt) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`,
    [...keys.map((key) => values[key]), stamp, stamp],
  );
}

export async function updateMasterRow(kind, id, body, userName = '') {
  const master = await ensureMasterTable(masterKindOf(kind));
  const row = cleanMasterRow(master, body);
  await refuseRepeat(master, row, id);
  // the number an entry was given stays with it
  if (master.autoNumber) delete row[master.autoNumber];
  if (master.audit) row.modifiedBy = userName || null;
  const values = columnValuesOf(row);
  const keys = Object.keys(values);
  await runSql(`UPDATE ${master.table} SET ${keys.map((key) => key + ' = ?').join(', ')}, updatedAt = ? WHERE id = ?`, [
    ...keys.map((key) => values[key]),
    nowIso(),
    id,
  ]);
}

export async function deleteMasterRow(kind, id) {
  const master = await ensureMasterTable(masterKindOf(kind));
  if (master.buttons && !master.buttons.includes('delete'))
    throw refuse('Entries of ' + master.title + ' cannot be deleted');
  await runSql(`DELETE FROM ${master.table} WHERE id = ?`, [id]);
}
