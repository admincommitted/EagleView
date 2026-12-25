import { asList } from '@/utils/asList';

// Detail windows of the Y/N switches of an item. They fill the ICEGATE tables cessModel, thirdPartyModel,
// itemAccessModel, constituentFinal, production and controlType. Field lengths follow the SB CACHE01 schema v1.2.
export const DETAIL_WINDOWS = {
  manf: {
    title: 'Manufacturer / Producer / Grower', flag: 'manfDetails', kind: 'form', columns: 4,
    hint: 'Goods not made by the exporter: the maker of this item (ICEGATE item manufacturer fields).',
    fields: [
      // picked from the Party Master the name brings the address with it, as in iCAFFE's window
      { key: 'manfProdName', label: 'Name (for checklist)', max: 70, span: 2, party: 'manufacturer', placeholder: 'Type the name - or pick it from the Party Master' },
      { key: 'manfProdCdType', label: 'Code type *', max: 1, required: true, upper: true, placeholder: 'e.g. G', title: 'Manufacturer code type (1 character, as per the ICEGATE code list)' },
      { key: 'manfProdCode', label: 'Code *', max: 17, required: true, upper: true, placeholder: 'GSTIN / PAN / IEC' },
      { key: 'manfProdAddress1', label: 'Address 1 *', max: 70, required: true, span: 2 },
      { key: 'manfProdAddress2', label: 'Address 2', max: 35, span: 2 },
      { key: 'manfProdCity', label: 'City *', max: 35, required: true },
      { key: 'manfProdSubDiv', label: 'State / subdivision', max: 35 },
      { key: 'manfProdPin', label: 'PIN', max: 10 },
      { key: 'manfProdCountry', label: 'Country *', max: 2, required: true, upper: true, pattern: /^[A-Z]{2}$/, placeholder: 'IN', country: true },
      { key: 'transitCountry', label: 'Transit country', max: 2, upper: true, pattern: /^[A-Z]{2}$/, country: true },
    ],
  },
  thirdParty: {
    title: 'Third Party Exporter', flag: 'thirdParty', kind: 'form', columns: 4,
    hint: 'Item exported on behalf of another exporter (ICEGATE THIRD PARTY table).',
    fields: [
      // F7 as on iCAFFE's Third Party rows: on IEC the exporters of the Party Master, on Branch Sr No the addresses of that IEC
      { key: 'tpExpIec', label: 'IEC *', max: 10, required: true, upper: true, pattern: /^[A-Z0-9]{10}$/, help: 'iec', placeholder: 'F7', title: 'F7: search the exporters of the Party Master by IEC' },
      { key: 'tpExpBranch', label: 'Branch Sr No *', max: 3, required: true, digits: true, help: 'branch', placeholder: 'F7', title: 'F7: the addresses of this IEC in the Party Master' },
      // picked from the Party Master the exporter brings its IEC, branch, address and GSTIN, as on iCAFFE's Scheme tab
      { key: 'tpExpName', label: 'Exporter name *', max: 50, required: true, upper: true, span: 2, party: 'thirdParty', placeholder: 'TYPE THE NAME - OR PICK IT FROM THE PARTY MASTER' },
      { key: 'tpExpAddress1', label: 'Address 1 *', max: 35, required: true, upper: true, span: 2 },
      { key: 'tpExpAddress2', label: 'Address 2', max: 35, upper: true, span: 2 },
      { key: 'tpExpCity', label: 'City *', max: 35, required: true, upper: true },
      { key: 'tpExpPin', label: 'PIN', max: 6, digits: true, pattern: /^[1-9][0-9]{5}$/ },
      {
        key: 'tpExpGstnType', label: 'GSTN type *', required: true,
        options: [['GSN', 'GSN - GSTIN'], ['GSG', 'GSG - GST Govt'], ['GSD', 'GSD - GST Diplomat'], ['PAN', 'PAN'], ['TAN', 'TAN'], ['PSP', 'PSP - Passport'], ['ADH', 'ADH - Aadhaar']],
      },
      { key: 'tpExpGstnId', label: 'GSTN id *', max: 20, required: true, upper: true },
      { key: 'tpExpValue', label: 'Value of third party (Y/N)', yesNo: true },
    ],
  },
  accessory: {
    title: 'Accessories', flag: 'accessory', kind: 'form', columns: 4,
    hint: 'Accessories sent with this item.',
    fields: [
      // the names of the two statuses are iCAFFE's (its 0 - Not associated is an item with Accessory = N)
      { key: 'accessoryStatus', label: 'Accessory status *', required: true, options: [['1', '1 - Free of cost'], ['2', '2 - Under tariff head']] },
      { key: 'accessoryValue', label: 'Accessories have value (Y/N)', yesNo: true },
      { key: 'accessoryDesc', label: 'Description of accessories *', max: 500, required: true, span: 4, area: true },
    ],
  },
  ar4: {
    title: 'AR4 Details', flag: 'ar4', kind: 'form', columns: 4,
    hint: 'Central excise AR4 of this item (ICEGATE AR4 table); the same boxes as Scheme / DBK > AR4.',
    fields: [
      { key: 'ar4No', label: 'AR4 No *', max: 17, required: true },
      { key: 'ar4Date', label: 'AR4 Date *', date: true, required: true },
      { key: 'commissionerate', label: 'Commissionerate *', max: 20, required: true },
      { key: 'division', label: 'Division *', max: 20, required: true },
      { key: 'ar4Range', label: 'Range *', max: 20, required: true },
      { key: 'ar4Remarks', label: 'Remarks', max: 250, span: 2 },
    ],
  },
  cess: {
    // Cess can be Y with no row: iCAFFE sets it to Y by itself for a cess RITC and saves the item as it is
    // The columns are iCAFFE's: Cess No (the row's number), Cess Serial No, Cess Rate. ICEGATE's CESS table takes the
    // Cess Serial No (the Cess Act code and the item's Sr No in the export tariff, such as 6 or 6.9.1) and the
    // quantity, which it asks for only when the cess is worked out on quantity. The rate is kept and printed.
    title: 'Export Cess', flag: 'cess', kind: 'grid', rowsKey: 'cessRows', maxRows: 99, rowsOptional: true, serialHeader: 'Cess No',
    hint: 'One row for each Act the item pays cess under. Cess Serial No = Cess Act code + the item Sr No of the export tariff (6 or 6.9.1).',
    fields: [
      // F7 as on iCAFFE: the cess directory - the serial numbers the item's RITC has, each with its rate
      { key: 'cessActCode', label: 'Cess Serial No *', max: 10, required: true, upper: true, width: 150, placeholder: 'F7', help: 'cess', title: 'F7: the cess directory. Cess Act code + item Sr No in the export tariff directory (ICEGATE: Cess Serial Number)' },
      { key: 'cessRate', label: 'Cess Rate', max: 20, width: 110, title: 'Kept with the job and printed; the Shipping Bill file has no place for the rate' },
      { key: 'quantity', label: 'Quantity', number: true, width: 120, title: 'Needed when the cess is worked out on quantity (unit as in the cess schedule)' },
      { key: 'itemCessValue', label: 'Cess on value (Y/N)', yesNo: true, width: 140 },
    ],
  },
  str: {
    // iCAFFE's STR Detail (service tax refund): SRNO, Item Code as per STR Dir, Description, Rate. ICEGATE's STR
    // table takes the item code; description and rate are kept and printed.
    title: 'STR Detail', flag: 'str', kind: 'grid', rowsKey: 'strRows', maxRows: 99, serialHeader: 'SRNO',
    hint: 'Service tax refund: the item code of the STR directory for each claim on this item (ICEGATE STR table). The same rows as Scheme / DBK > STR.',
    fields: [
      { key: 'itemCode', label: 'Item Code as per STR Dir *', max: 8, required: true, upper: true, width: 190, help: 'str', title: 'F7: the STR directory' },
      { key: 'description', label: 'Description', max: 100, width: 320 },
      { key: 'rate', label: 'Rate', number: true, width: 110 },
    ],
  },
  swConst: {
    title: 'SW Constituents', flag: 'swConst', kind: 'grid', rowsKey: 'constRows', maxRows: 99,
    hint: 'Constituents of the item (single window: chemicals, food, drugs).',
    fields: [
      { key: 'name', label: 'Element name *', max: 256, required: true, width: 220 },
      { key: 'code', label: 'Element code', max: 17, upper: true, width: 120 },
      { key: 'pct', label: 'Percentage *', number: true, required: true, width: 100 },
      { key: 'yieldPct', label: 'Yield %', number: true, width: 90 },
      { key: 'active', label: 'Active ingredient', yesNo: true, width: 120 },
    ],
  },
  swProd: {
    title: 'SW Production Batches', flag: 'swProd', kind: 'grid', rowsKey: 'prodRows', maxRows: 99,
    hint: 'Production batch details (single window: food, drugs, cosmetics).',
    fields: [
      { key: 'batch', label: 'Batch id *', max: 17, required: true, upper: true, width: 140 },
      { key: 'qty', label: 'Batch qty *', number: true, required: true, width: 100 },
      { key: 'uqc', label: 'UQC *', max: 3, required: true, upper: true, width: 70 },
      { key: 'mfgDate', label: 'Mfg date *', date: true, required: true, width: 130 },
      { key: 'expDate', label: 'Expiry date', date: true, width: 130 },
      { key: 'bestBefore', label: 'Best before', date: true, width: 130 },
    ],
  },
  swCtrl: {
    title: 'SW Control', flag: 'swCtrl', kind: 'grid', rowsKey: 'ctrlRows', maxRows: 99,
    hint: 'Controls / tests done on the item (single window).',
    fields: [
      { key: 'typeCode', label: 'Control type code *', max: 17, required: true, upper: true, width: 140 },
      { key: 'location', label: 'Location', max: 17, upper: true, width: 120 },
      { key: 'startDate', label: 'Start date *', date: true, required: true, width: 130 },
      { key: 'endDate', label: 'End date *', date: true, required: true, width: 130 },
      { key: 'resultCode', label: 'Result code', max: 17, upper: true, width: 110 },
      { key: 'remarks', label: 'Remarks', max: 4000, width: 220 },
    ],
  },
};

export const isBlank = (value) => value === undefined || value === null || String(value).trim() === '';
const plainLabel = (field) => field.label.replace(' *', '');

export function fieldError(field, value) {
  if (isBlank(value)) return field.required ? `${plainLabel(field)} is mandatory` : '';
  if (field.pattern && !field.pattern.test(String(value).trim().toUpperCase())) return `${plainLabel(field)} is not valid`;
  if (field.number && !(parseFloat(value) > 0)) return `${plainLabel(field)} must be more than 0`;
  return '';
}

// count of filled details (shown on the switch)
export function detailCount(key, formData) {
  const detail = DETAIL_WINDOWS[key];
  if (!detail) return 0;
  if (detail.kind === 'grid') return asList(formData[detail.rowsKey]).length;
  return detail.fields.some((field) => field.required && !isBlank(formData[field.key])) ? 1 : 0;
}

// what is missing for a switch set to Y (checked when the item is saved)
export function detailMissing(key, formData) {
  const detail = DETAIL_WINDOWS[key];
  if (!detail || String(formData[detail.flag] || 'N').toUpperCase() !== 'Y') return '';
  if (detail.kind === 'grid') {
    // a row with nothing in it (an empty row of Scheme > STR) is not a row
    const rows = asList(formData[detail.rowsKey]).filter((row) => detail.fields.some((field) => !isBlank(row[field.key])));
    if (!rows.length) return detail.rowsOptional ? '' : `${detail.title}: add at least one row`;
    return rows.some((row) => detail.fields.some((field) => fieldError(field, row[field.key]))) ? `${detail.title}: complete the rows` : '';
  }
  return detail.fields.some((field) => fieldError(field, formData[field.key])) ? `${detail.title}: fill the details` : '';
}
