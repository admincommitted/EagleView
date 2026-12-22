// Asset categories: the kinds of asset and the extra boxes each carries. The office's list is put in the first time
// the categories are read; after that everything is changed from the screen (new kinds, new boxes, a box made an
// expiry alert ...).
import { Op } from 'sequelize';
import { NotFoundError } from '../../../core/http/index.js';
import { Asset, AssetCategory } from '../../../models/index.js';
import { badRequest, errorBody, text } from './assetCommon.js';

const FIELD_TYPES = ['text', 'number', 'date', 'select', 'yesno'];
const MAX_FIELDS = 40;

// short builders for the starting list
const t = (key, label, more = {}) => ({ key, label, type: 'text', ...more });
const n = (key, label, more = {}) => ({ key, label, type: 'number', ...more });
const d = (key, label, more = {}) => ({ key, label, type: 'date', ...more });
const s = (key, label, options, more = {}) => ({ key, label, type: 'select', options, ...more });
const due = (key, label) => d(key, label, { alert: true });

const COMPUTER = [
  t('processor', 'Processor'), t('ram', 'RAM'), t('storage', 'Storage (HDD / SSD)'), t('os', 'Operating System'),
  t('ipAddress', 'IP Address'), t('macAddress', 'MAC Address'), t('computerName', 'Computer Name'),
  t('osLicense', 'Windows Licence'), t('officeLicense', 'Office Licence'),
];
const VEHICLE = [
  t('registrationNo', 'Registration No.', { required: true }), t('chassisNo', 'Chassis No.'), t('engineNo', 'Engine No.'),
  s('fuelType', 'Fuel', ['Petrol', 'Diesel', 'CNG', 'Electric']), t('driverName', 'Driver'), n('odometer', 'Odometer (km)'),
  due('rcValidTill', 'RC Valid Till'), t('insuranceCompany', 'Insurance Company'), t('insurancePolicyNo', 'Insurance Policy No.'),
  due('insuranceTill', 'Insurance Till'), due('pucTill', 'PUC Till'), due('roadTaxTill', 'Road Tax Till'),
];

export const DEFAULT_CATEGORIES = [
  { code: 'LAP', name: 'Laptop', groupName: 'IT', fields: COMPUTER },
  { code: 'DSK', name: 'Desktop', groupName: 'IT', fields: COMPUTER },
  { code: 'SRV', name: 'Server', groupName: 'IT', fields: [...COMPUTER, t('rackLocation', 'Rack / Room')] },
  { code: 'MOB', name: 'Mobile', groupName: 'IT', fields: [t('imei1', 'IMEI 1'), t('imei2', 'IMEI 2'), t('simNumber', 'SIM Number')] },
  {
    code: 'PRN', name: 'Printer', groupName: 'IT',
    fields: [s('printerType', 'Printer Type', ['Laser', 'Inkjet', 'Multifunction', 'Dot Matrix', 'Label / Barcode']), t('ipAddress', 'IP Address'), n('meterReading', 'Meter Reading')],
  },
  {
    code: 'UPS', name: 'UPS / Online UPS', groupName: 'Electrical',
    fields: [n('capacityKva', 'Capacity (KVA)'), n('batteryCount', 'Batteries'), d('batteryChangedOn', 'Battery Changed On'), due('batteryDueOn', 'Battery Due On')],
  },
  {
    code: 'AC', name: 'AC', groupName: 'Electrical',
    fields: [n('tonnage', 'Tonnage'), s('acType', 'AC Type', ['Split', 'Window', 'Cassette', 'Tower']), n('starRating', 'Star Rating'), d('gasFilledOn', 'Gas Filled On')],
  },
  {
    code: 'GEN', name: 'Generator', groupName: 'Electrical',
    fields: [n('capacityKva', 'Capacity (KVA)'), t('engineNo', 'Engine No.'), n('runningHours', 'Running Hours'), due('nextServiceOn', 'Next Service On')],
  },
  { code: 'CAR', name: 'Car', groupName: 'Vehicle', fields: VEHICLE },
  {
    code: 'TRK', name: 'Truck', groupName: 'Vehicle',
    fields: [...VEHICLE, n('gvw', 'GVW (kg)'), due('fitnessTill', 'Fitness Till'), due('permitTill', 'Permit Till'), due('nationalPermitTill', 'National Permit Till')],
  },
  {
    code: 'SWL', name: 'Software Licence / Antivirus', groupName: 'Software',
    fields: [t('productName', 'Product'), t('licenseKey', 'Licence Key'), n('users', 'Users / Devices'), due('validTill', 'Valid Till'), t('installedOn', 'Installed On')],
  },
  { code: 'TEL', name: 'Telephone Instrument', groupName: 'IT', fields: [t('extensionNo', 'Extension No.'), s('phoneType', 'Phone Type', ['IP', 'Analog', 'Cordless'])] },
  {
    code: 'WGT', name: 'Weighing Machine', groupName: 'Machine',
    fields: [
      s('scaleType', 'Scale Type', ['Platform', 'Floor Scale', 'Weighbridge', 'Table-top', 'Hanging']), t('capacity', 'Capacity'), t('leastCount', 'Least Count'),
      t('stampingCertNo', 'Stamping Certificate No.'), d('stampedOn', 'Stamped On'), due('stampingDueOn', 'Next Stamping Due'),
    ],
  },
  { code: 'CHR', name: 'Chair', groupName: 'Furniture', fields: [] },
  { code: 'TBL', name: 'Table / Workstation', groupName: 'Furniture', fields: [] },
  { code: 'ALM', name: 'Almirah', groupName: 'Furniture', fields: [] },
  { code: 'FAN', name: 'Fan', groupName: 'Electrical', trackBy: 'COUNT', fields: [] },
  { code: 'LGT', name: 'Light', groupName: 'Electrical', trackBy: 'COUNT', fields: [] },
  { code: 'OTH', name: 'Other', groupName: 'Other', fields: [] },
];

const parseFields = (value) => {
  try {
    const list = typeof value === 'string' ? JSON.parse(value || '[]') : value;
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const categoryJson = (row) => {
  const plain = row.get ? row.get({ plain: true }) : row;
  return { ...plain, fields: parseFields(plain.fields) };
};

async function seedOnce() {
  if (await AssetCategory.count()) return;
  await AssetCategory.bulkCreate(DEFAULT_CATEGORIES.map((category, index) => ({
    ...category, trackBy: category.trackBy || 'UNIT', fields: JSON.stringify(category.fields), sortOrder: (index + 1) * 10,
  })));
}

export async function listCategories() {
  await seedOnce();
  const rows = await AssetCategory.findAll({ order: [['sortOrder', 'ASC'], ['name', 'ASC']] });
  return rows.map(categoryJson);
}

export async function findCategory(id) {
  const row = id ? await AssetCategory.findByPk(id) : null;
  return row ? categoryJson(row) : null;
}

const keyFrom = (label) => text(label).toLowerCase().replace(/[^a-z0-9]+(.)?/g, (match, next) => (next ? next.toUpperCase() : '')).slice(0, 40) || 'field';

/** The boxes as sent by the screen, checked: a label each, a known type, options for a select; keys unique. */
function cleanFields(list) {
  if (!Array.isArray(list)) return [];
  if (list.length > MAX_FIELDS) throw badRequest(`At most ${MAX_FIELDS} boxes in one category`);
  const seen = new Set();
  return list.map((field, index) => {
    const label = text(field.label);
    if (!label) throw badRequest(`Box ${index + 1}: enter its name`);
    const type = FIELD_TYPES.includes(field.type) ? field.type : 'text';
    let key = text(field.key) || keyFrom(label);
    while (seen.has(key)) key += '2';
    seen.add(key);
    const options = type === 'select' ? (Array.isArray(field.options) ? field.options : String(field.options || '').split(',')).map(text).filter(Boolean) : undefined;
    if (type === 'select' && !options.length) throw badRequest(`${label}: enter the choices, comma separated`);
    return { key, label, type, ...(options ? { options } : {}), ...(field.required ? { required: true } : {}), ...(type === 'date' && field.alert ? { alert: true } : {}) };
  });
}

/** A new category or a change to one. A box's key never changes once saved, so old assets keep their values. */
export async function saveCategory(id, body = {}) {
  const name = text(body.name);
  const code = text(body.code).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!name) throw badRequest('Enter the category name');
  if (code.length < 2 || code.length > 6) throw badRequest('Code must be 2 to 6 letters / digits (the asset code starts with it)');
  const clash = await AssetCategory.findOne({ where: { [Op.or]: [{ name }, { code }] } });
  if (clash && String(clash.id) !== String(id || '')) throw badRequest(clash.code === code ? `Code ${code} is used by ${clash.name}` : `${name} is already a category`);
  const values = {
    name, code, groupName: text(body.groupName) || null, trackBy: body.trackBy === 'COUNT' ? 'COUNT' : 'UNIT',
    fields: JSON.stringify(cleanFields(body.fields)), isActive: body.isActive !== false,
    ...(body.sortOrder !== undefined ? { sortOrder: parseInt(body.sortOrder, 10) || 100 } : {}),
  };
  if (!id) return categoryJson(await AssetCategory.create(values));
  const row = await AssetCategory.findByPk(id);
  if (!row) throw new NotFoundError('Category not found', errorBody('Category not found'));
  if (row.code !== code && await Asset.count({ where: { categoryId: row.id } })) throw badRequest('The code can not change once assets use the category');
  return categoryJson(await row.update(values));
}

export async function deleteCategory(id) {
  const row = await AssetCategory.findByPk(id);
  if (!row) throw new NotFoundError('Category not found', errorBody('Category not found'));
  if (await Asset.count({ where: { categoryId: row.id } })) throw badRequest(`${row.name} has assets: set it not active instead`);
  await row.destroy();
  return { deleted: true };
}

/** The next free code of a category: LAP-0001, LAP-0002 ... (the highest number used so far plus one). */
export async function nextTag(code, transaction) {
  const used = await Asset.findAll({ where: { assetTag: { [Op.like]: `${code}-%` } }, attributes: ['assetTag'], raw: true, transaction });
  const highest = used.reduce((top, row) => Math.max(top, parseInt(String(row.assetTag).slice(code.length + 1), 10) || 0), 0);
  return `${code}-${String(highest + 1).padStart(4, '0')}`;
}
