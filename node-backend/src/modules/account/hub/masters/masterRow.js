// What a master entry must look like before it is saved. No database here, so these checks can be run on their own.
// A field is [key, label, type, required, options]; options: max (text length), dec [digits, decimals], digits (digits
// only), upper, def (value of an empty box), hide (a column that is kept but has no box), cols (boxes of a "rows" grid).

const NUMERIC_TYPES = ['number', 'ledger', 'tdsnature', 'costcentre'];
const isTrue = (value) => value === true || value === 1 || value === '1' || value === 'true';
const isBlank = (value) => value === null || value === undefined || value === '';

/** A refused entry: answered to the screen as 400 with this message. */
export const refuse = (message) => Object.assign(new Error(message), { status: 400 });

export const typeNameOf = (type) => String(type).split(':')[0];
export const isNumericFieldType = (type) => NUMERIC_TYPES.includes(typeNameOf(type));
/** A field that is shown on the screen but has no column of its own (a description read from another master). */
export const isShownOnly = (type) => typeNameOf(type) === 'derived';

function cleanNumber(label, value, options) {
  if (isBlank(value)) return isBlank(options.def) ? null : Number(options.def);
  const number = Number(String(value).replace(/,/g, ''));
  if (!Number.isFinite(number)) throw refuse(label + ' must be a number');
  if (!options.dec) return number;
  const [digits, decimals] = options.dec;
  const rounded = Number(number.toFixed(decimals));
  if (Math.abs(rounded) >= 10 ** (digits - decimals)) {
    throw refuse(`${label} can have at most ${digits - decimals} digits before the decimal point`);
  }
  return rounded;
}

function cleanText(label, value, options) {
  let text = isBlank(value) ? '' : String(value).trim();
  if (options.upper) text = text.toUpperCase();
  if (!text) return isBlank(options.def) ? null : String(options.def);
  if (options.digits && !/^\d+$/.test(text)) throw refuse(label + ' can have digits only');
  if (options.max && text.length > options.max) throw refuse(`${label} can be at most ${options.max} characters`);
  return text;
}

function cleanDate(label, value) {
  if (isBlank(value)) return null;
  const text = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) throw refuse(label + ' must be a date');
  return text;
}

function cleanChoice(label, type, value, options) {
  const text = isBlank(value) ? '' : String(value).trim();
  if (!text) return isBlank(options.def) ? null : String(options.def);
  const choices = String(type).split(':')[1].split(',');
  if (!choices.includes(text)) throw refuse(label + ' is not one of the choices');
  return text;
}

/** The rows of a grid inside an entry, as they are stored: every box cleaned, rows left fully empty dropped. */
function cleanRows(label, value, options) {
  let list = value;
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value || '[]');
    } catch {
      throw refuse(label + ' could not be read');
    }
  }
  if (!Array.isArray(list)) return [];
  const rows = [];
  list.forEach((entry, index) => {
    const row = {};
    for (const [key, columnLabel, type, , columnOptions = {}] of options.cols) {
      row[key] = cleanValue(`${label} row ${index + 1}: ${columnLabel}`, type, (entry || {})[key], columnOptions);
    }
    if (Object.values(row).some((cell) => !isBlank(cell) && cell !== 0)) rows.push(row);
  });
  rows.forEach((row, index) => {
    for (const [key, columnLabel, , required] of options.cols) {
      if (required && isBlank(row[key])) throw refuse(`${label} row ${index + 1}: ${columnLabel} is required`);
    }
  });
  return rows;
}

export function cleanValue(label, type, value, options = {}) {
  const name = typeNameOf(type);
  if (name === 'bool') return isTrue(value) ? 1 : 0;
  if (name === 'rows') return cleanRows(label, value, options);
  if (isNumericFieldType(type)) return cleanNumber(label, value, options);
  if (name === 'date') return cleanDate(label, value);
  if (name === 'select') return cleanChoice(label, type, value, options);
  return cleanText(label, value, options);
}

/** The grid of an entry read back from its column (text) as a list. */
export function rowsOf(value) {
  if (Array.isArray(value)) return value;
  try {
    const list = JSON.parse(value || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * The entry to save: every box cleaned to its type, a required box left empty refused, then the master's own rules.
 * A kept column without a box is left alone unless the request carries it.
 */
export function cleanMasterRow(master, body) {
  const row = {};
  for (const [key, label, type, required, options = {}] of master.fields) {
    if (isShownOnly(type)) continue;
    if (options.hide && body[key] === undefined) continue;
    const value = cleanValue(label, type, body[key], options);
    if (required && (isBlank(value) || (Array.isArray(value) && !value.length))) throw refuse(label + ' is required');
    row[key] = value;
  }
  if (body.isActive !== undefined)
    row.isActive = body.isActive === false || body.isActive === 0 || body.isActive === '0' ? 0 : 1;
  if (master.rules) master.rules(row);
  return row;
}

/** The row as its columns hold it: a grid becomes text. */
export function columnValuesOf(row) {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, Array.isArray(value) ? JSON.stringify(value) : value]),
  );
}
