// iCAFFE's Export Excel files, sheet for sheet and column for column, so a file made for iCAFFE ("Create Job from
// Excel" and the Items "Read Excel") is read here as it is, and our samples can be filled the same way.
//   iCaffeExcel_Export.xls           the whole job: SB_1, INVOICE, Item, License, THIRDPARTY, JOBWORK, AR4, CESS,
//                                    EOU_Details, SB_2, Packing, Container, ESanchit
//   iCaffe_EXCEL_FOR_EXPORT(.._DBK)  the items of a job on Sheet1
import { contractFromTerms, DEFAULT_PMV_PERCENT } from '@/utils/exportFob';
import { indImpOf } from '../Schemes/licenceLines';
import { toIsoDate } from '../Schemes/schemeUtils';

export const ICAFFE_JOB_SHEETS = [
  {
    name: 'SB_1',
    columns: ['Location_Code', 'Govt.Pvt_IEC', 'Exporter_Name', 'IEC_Code', 'Branch Sr_No', 'Exporter_Address_1', 'Exporter_Address_2', 'Exporter_City', 'Exporter_State',
      'Pin_Code', 'NFEI', 'GSTN_Type_Code', 'GSTIN_No', 'Merchant_Manufacturer', 'Class', 'AD_Code', 'Sub_Agent details', 'SubAgent_Name', 'Sub_Agent_Address', 'Consignee_Name',
      'Consignee_Address_1', 'Consignee_Address_2', 'Consignee_Address_3', 'Consignee_Address_4', 'Country_Code', 'Loading_Port_Code', 'CountryOfDestination_Code',
      'Destination_Port_Code', 'CountryOfDischarge_Code', 'Discharge_Port', 'Drawback_A/C_No', 'Forex_Code', 'PAN_No', 'User_Job_No', 'CATEGORY', 'RBI_WVR_NO', 'RBI_WVR_DT', 'EPZ_ICD'],
    sample: [['INDEL4', 'Y', 'EXPORTER NAME', '0123456789', 1, 'EXPORTER ADDRESS 1', 'EXPORTER ADDRESS 2', 'NEW DELHI', 'DELHI', '110037', 'N', 'GSN', '07AAACA1234A1Z5', 'R', 'G',
      '1234567', 'N', '', '', 'CONSIGNEE NAME', 'CONSIGNEE ADDRESS 1', 'CONSIGNEE ADDRESS 2', 'NEW YORK', '', 'US', 'INDEL4', 'US', 'USNYC', 'US', 'USJFK', '1234567890',
      'FOREXCODE1', 'AAACA1234A', '', '', '', '', '']],
  },
  {
    name: 'INVOICE',
    columns: ['Invoice_Sr_No', 'Invoice_No', 'Invoice_Date', 'Invoice_Value', 'Currency_Code', 'Non_Stnd_Currency', 'Nature_Payment', 'Pymt_Period', 'Consignee_and_Buyer_same',
      'Buyer_Name', 'Address_1', 'Address_2', 'Address_3', 'Address_4', 'Nature_of_Contract(CF/CI/CIF/FOB)', 'Add(Freight/Insurance/None/Both)(F/I/N/B)', 'AEO_Code', 'AEO_Country_Code',
      'AEO_Role', 'Term_Place', 'Freight_Rate', 'Freight_Currency_Code', 'Freight_Amount', 'Insurance_Rate', 'Insurance_Currency_Code', 'Insurance_Amount', 'Packing_Misc_Charge_Rate',
      'Packing_Currency_Code', 'Packing_Misc_Charge_Amount', 'Discount_On_Fob_Rate', 'Discount_Currency_Code', 'Discount_On_Fob_Amount', 'Other_Deductions_Rate',
      'Other_Deductions_Currency_Code', 'Other_Deductions_Amount', 'Commission_Rate', 'Commission_Currency_Code', 'Commission_Amount', 'Third_Party_Details', 'Third_Party_Name',
      'ThirdParty_Address_1', 'ThirdParty_Address_2', 'ThirdParty_City', 'ThirdPartyCountry_div_Code', 'ThirdParty_Country_Code', 'ThirdPartyPin_Code'],
    sample: [
      [1, 'EXP/001/26-27', '01-12-2026', 1000, 'USD', 'N', 'DP', 180, 'Y', '', '', '', '', '', 'FOB', 'N', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'N'],
      [2, 'EXP/002/26-27', '01-12-2026', 500, 'USD', 'N', 'DP', 180, 'Y', '', '', '', '', '', 'CIF', 'N', '', '', '', '', '', 'USD', 25, '', 'USD', 5, '', '', '', '', '', '', '', '', '', '', '', '', 'N'],
    ],
  },
  {
    name: 'Item',
    columns: ['Inv Serial No', 'Goods Description1', 'Scheme Code', 'Ritc', 'Quantity', 'Unit of Qty', 'Rate Value', 'Unit of Rate', 'No of Unit (Per)', 'PMV', 'PMVPercent',
      'Accessories', 'Quota', 'Cess', 'Third Party', 'AR4', 'REWARD', 'STR', 'END_USE', 'IGST_PAYMENT_STATUS', 'TAXABLE_VALUE', 'IGST_AMOUNT', 'SOURCE_STATE', 'TRANSIT_CTRY',
      'ACCESSORY_STATUS', 'HAWB_NO', 'TOTAL_PKG', 'MNF_NAME', 'MNF_CODE_TYPE', 'MNF_CODE', 'MNF_ADD1', 'MNF_ADD2', 'MNF_CITY', 'MNF_CTRY_SUBDV', 'MNF_PIN', 'MNF_CTRY', 'SWI_STO',
      'SWI_DOO', 'SWI_EPT', 'SWI_UQC', 'SWI_QTY', 'SWI_GCESS_AMT', 'SWI_GCESS_CUR', 'DBK_SRNO', 'DBK_QUANTITY', 'RODTEP_FLG', 'IDENTIFIERS_INFO_CODE', 'IGST_RATE'],
    sample: [
      [1, 'COTTON KNITTED T-SHIRTS', '00', '61091000', 100, 'PCS', 4.5, 'PCS', 1, '', '', '', '', '', '', '', 'N', 'N', 'GNX100', 'LUT', 0, 0, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '07', '77',
        'NCPTI', 'NOS', 100, 0, 'INR', '', '', 'Y', '', ''],
      [1, 'COTTON KNITTED T-SHIRTS', '19', '61091000', 100, 'PCS', 4.5, 'PCS', 1, '', '', '', '', '', '', '', 'N', 'N', 'GNX100', 'LUT', 0, 0, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '07', '77',
        'NCPTI', 'NOS', 100, 0, 'INR', '6109B', 100, 'Y', '', ''],
      [2, 'STEEL CLAMPS (GALVANISED)', '00', '73269099', 500, 'NOS', 1, 'NOS', 1, '', '', '', '', '', '', '', 'N', 'N', 'GNX100', 'P', 42500, 7650, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '07',
        '77', 'NCPTI', 'NOS', 500, 0, 'INR', '', '', 'Y', '', 18],
    ],
  },
  {
    name: 'License',
    columns: ['INV_SRNO', 'ITM_NO', 'EXP_QTY', 'Sr_No', 'REGN_NO', 'REGN_DT', 'SLNO_E', 'SLNO_C', 'QTY', 'UQC', 'ITEM_DESC', 'TECH_CHAR', 'IND_IMP', 'LIC_NO', 'LIC_DATE', 'LIC_TYPE'],
    sample: [],
  },
  { name: 'THIRDPARTY', columns: ['Sr_No', 'Inv_No', 'Item_No', 'IEC_No', 'Exporter_Name', 'Branch_Sr_No', 'Address_1', 'Address_2', 'City', 'Pin', 'GSTN_Type', 'GSTN_Id'], sample: [] },
  {
    name: 'JOBWORK',
    columns: ['Sr_No', 'Inv_No', 'Item_No', 'Notification_No', 'BE_No', 'Be_Date', 'BE_Inv_No', 'Actual_Inv_No', 'Be_Item_No', 'Port', 'Unit', 'Qty', 'FREIGHT', 'INSURANCE'],
    sample: [],
  },
  { name: 'AR4', columns: ['Sr_No', 'Inv_Sr_No', 'Item_No', 'Ar4_No', 'Ar4_Date', 'Commissionerate', 'Division', 'Range', 'Remarks'], sample: [] },
  { name: 'CESS', columns: ['Sr_No', 'Inv_No', 'Item_No', 'Cess_No', 'Cess_Sr_No', 'Cess_Adv'], sample: [] },
  {
    name: 'EOU_Details',
    columns: ['IEC_Code', 'Inv_Srno', 'Itm_Srno', 'Branch_Sr_No', 'Examin_Date', 'Examiner_name', 'Examiner_designation', 'Supervisior_Name', 'Supervisior_Designation',
      'Commissione_Rate', 'Division', 'Range', 'Seal_No', 'Item_Value_Verified', 'Sample', 'IE_CODE_EOU'],
    sample: [],
  },
  {
    name: 'SB_2',
    columns: ['Sample_Accompanied', 'Factory_Stuffed', 'Nature_Of_Cargo', 'Total_Packages', 'Package_Unit', 'Marks_And _No', 'Total_Loose_Pkgs', 'Gross_Weight', 'Net_Weight',
      'Weight_Unit', 'Seal_Type', 'No_Of_Containers', 'Total_Pkgs_In_MBL', 'TransShipper_Code', 'Gateway_Port', 'Warehouse_Code', 'Sb_Number', 'SB_Date', 'EP_Copy_No',
      'EP_Copy_Date', 'GRN_No', 'PO_No', 'Service_Type', 'Head_Desc', 'Packing Details', 'Container_Details', 'AirlineName', 'MawbNumber', 'Mawb_Date', 'HawbNumber', 'Hawb_Date'],
    sample: [['NO', 'NO', 'P', 10, 'CTN', 'AS PER INVOICE', 0, 250, 240, 'KGS', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'N', 'N', 'AIR INDIA', '09812345675', '01-12-2026', '', '']],
  },
  { name: 'Packing', columns: ['Packing_No_From', 'Packing_No_To', 'Type_Of_Pkts'], sample: [] },
  {
    name: 'Container',
    columns: ['Container_No', 'Size', 'Seal_No', 'Seal_Date', 'No_Of_Pkts_Stuffed', 'Seal_Type', 'Seal_Device_ID', 'Doc_Type', 'Doc_no', 'Equipment_Type', 'Equipment_Qty',
      'Equipment_Qty_Code'],
    sample: [],
  },
  {
    name: 'ESanchit',
    columns: ['INV_SR_NO', 'ITEM_SR_NO', 'FILE_TYPE', 'ICEGATEID', 'IRN', 'DOC_TYPE_CODE', 'DRN', 'DOC_ISSUED_PLACE', 'DOC_ISSUED_DATE', 'DOC_EXPIRY_DATE', 'DOC_ISSUING_PARTY_NAME',
      'DOC_ISSUING_PARTY_CODE', 'DOC_ISSUING_PARTY_ADD1', 'DOC_ISSUING_PARTY_ADD2', 'DOC_ISSUING_PARTY_CITY', 'DOC_ISSUING_PARTY_PIN_CODE', 'DOC_BENEFICIARY_PARTY_NAME',
      'DOC_BENEFICIARY_PARTY_CODE', 'DOC_BENEFICIARY_PARTY_ADD1', 'DOC_BENEFICIARY_PARTY_ADD2', 'DOC_BENEFICIARY_PARTY_CITY', 'DOC_BENEFICIARY_PARTY_PIN_CODE'],
    sample: [],
  },
];

const itemSheetOf = () => ICAFFE_JOB_SHEETS.find((sheet) => sheet.name === 'Item');

// iCAFFE's two item files: the plain one ends at RODTEP_FLG; the DBK one has IGST_RATE after TAXABLE_VALUE and the
// identifiers code at the end
const ITEM_COLUMNS_PLAIN = itemSheetOf().columns.filter((column) => !['IDENTIFIERS_INFO_CODE', 'IGST_RATE'].includes(column));
const ITEM_COLUMNS_DBK = (() => {
  const columns = [...ITEM_COLUMNS_PLAIN, 'IDENTIFIERS_INFO_CODE'];
  columns.splice(columns.indexOf('TAXABLE_VALUE') + 1, 0, 'IGST_RATE');
  return columns;
})();
const itemSampleFor = (columns) => itemSheetOf().sample.map((row) => columns.map((column) => row[itemSheetOf().columns.indexOf(column)] ?? ''));

export const ICAFFE_SAMPLES = [
  {
    kind: 'job', title: 'Export Job Excel', fileName: 'iCaffeExcel_Export.xlsx',
    note: 'For "Create Job from Excel" - iCAFFE\'s 13 sheets: SB_1, INVOICE, Item, License ... SB_2, Packing, Container',
    sheets: ICAFFE_JOB_SHEETS,
  },
  {
    kind: 'items', title: 'Item Excel', fileName: 'iCaffe_EXCEL_FOR_EXPORT.xlsx', note: 'For "Read Excel" in 3. Items: one row per item',
    sheets: [{ name: 'Sheet1', columns: ITEM_COLUMNS_PLAIN, sample: itemSampleFor(ITEM_COLUMNS_PLAIN) }],
  },
  {
    kind: 'items-dbk', title: 'Item Excel (DBK)', fileName: 'iCaffe_EXCEL_FOR_EXPORT_DBK.xlsx', note: 'Items with IGST rate and the identifiers code',
    sheets: [{ name: 'Sheet1', columns: ITEM_COLUMNS_DBK, sample: itemSampleFor(ITEM_COLUMNS_DBK) }],
  },
];

export async function downloadIcaffeSample(sample) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  sample.sheets.forEach(({ name, columns, sample: rows }) => {
    const sheet = XLSX.utils.aoa_to_sheet([columns, ...rows]);
    sheet['!cols'] = columns.map((column) => ({ wch: Math.max(10, column.length + 2) }));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  });
  XLSX.writeFile(workbook, sample.fileName);
}

// ---- reading ----------------------------------------------------------------------------------------------------

// a header as a plain key, so 'Unit of Qty', 'UNIT_OF_QTY' and 'unit of qty' are one column. Long headers such as
// 'Nature_of_Contract(CF/CI/CIF/FOB)' are also found by their start ('Nature_of_Contract').
const plain = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const text = (value) => String(value ?? '').trim();
const upper = (value) => text(value).toUpperCase();
const yesNo = (value) => (/^(y|yes|true|1)$/i.test(text(value)) ? 'Y' : 'N');

// numbers may carry thousands commas; '' stays ''
export const numberText = (value) => {
  const clean = text(value).replace(/,/g, '');
  if (clean === '') return '';
  const number = parseFloat(clean);
  return Number.isFinite(number) ? String(number) : '';
};
// a RITC typed as a number loses its leading zero (03061790 -> 3061790)
export const ritcText = (value) => {
  const digits = text(value).replace(/\D/g, '');
  return digits.length === 7 ? `0${digits}` : digits;
};
// codes typed as numbers lose their leading zeros: state 07, scheme 00 / 03
const code = (value, width) => {
  const raw = text(value);
  return /^\d+$/.test(raw) && raw.length < width ? raw.padStart(width, '0') : raw.toUpperCase();
};
const dateOf = (value) => (text(value) === '' ? '' : toIsoDate(value));

// a sheet row read by column name: get('Freight_Rate') -> the cell, whatever the exact header spelling / case
export function rowReader(row) {
  const cells = Object.entries(row || {}).map(([header, value]) => [plain(header), value]);
  return (...names) => {
    for (const name of names) {
      const wanted = plain(name);
      // a column of exactly this name answers alone (an empty PMV must not take PMVPercent's value)
      const exact = cells.find(([header]) => header === wanted);
      if (exact) {
        if (text(exact[1]) !== '') return exact[1];
        continue;
      }
      const started = cells.find(([header]) => header.startsWith(wanted));
      if (started && text(started[1]) !== '') return started[1];
    }
    return '';
  };
}

const IGST_STATUS = { NA: 'Not Applicable (NA)', LUT: 'Export Under Bond (LUT)', P: 'Export Against Payment (P)' };
const igstStatusOf = (value) => IGST_STATUS[upper(value).replace(/[^A-Z]/g, '')] || (upper(value) ? text(value) : 'Select');

// PMV and PMV % of an item row. The two headers read the same without their signs ("PMV %" and "PMV"), so the % column is
// told apart by its header as typed: a PMV of 9,500 must never be read as 9,500 %. 0 is no PMV; with neither in the file
// the item gets iCAFFE's default %.
const PMV_PERCENT_HEADER = /pmv.*(%|percent)/i;
function pmvFromRow(row) {
  const cells = Object.entries(row || {});
  const aboveZero = (value) => { const number = numberText(value); return parseFloat(number) > 0 ? number : ''; };
  const pmv = aboveZero(rowReader(Object.fromEntries(cells.filter(([header]) => !PMV_PERCENT_HEADER.test(header))))('PMV'));
  const percent = cells.filter(([header]) => PMV_PERCENT_HEADER.test(header)).map(([, value]) => aboveZero(value)).find(Boolean) || '';
  return { pmv, pmvPer: percent || (pmv ? '' : DEFAULT_PMV_PERCENT) };
}

// The SW info columns of an item row as rows of the item's SW Info window. Only what the sheet gives is made: the
// preference code (SWI_EPT), the statistical quantity (SWI_QTY in SWI_UQC) and the cess amount (SWI_GCESS_AMT in
// SWI_GCESS_CUR). The state and the district go on the item itself; the other rows are made as for any item.
function swInfoRowsFromSheet(get) {
  const rows = [];
  const info = (type, qualifier, code, measure, unit) => rows.push({ swInfoField1: type, swInfoField2: qualifier, swInfoField3: code, swInfoField4: '', swInfoField5: measure, swInfoField6: unit });
  if (text(get('SWI_EPT'))) info('ORC', 'EPT', upper(get('SWI_EPT')), '', '');
  if (numberText(get('SWI_QTY'))) info('CHR', 'SQC', '', numberText(get('SWI_QTY')), upper(get('SWI_UQC')));
  if (numberText(get('SWI_GCESS_AMT'))) info('DTY', 'GCESS', '', numberText(get('SWI_GCESS_AMT')), upper(get('SWI_GCESS_CUR')) || 'INR');
  return rows;
}

// one iCAFFE item row as the Items tab keeps an item (invSr / itemSr are given by the caller)
export function itemFromIcaffeRow(row) {
  const get = rowReader(row);
  const qty = numberText(get('Quantity', 'Qty'));
  const rate = numberText(get('Rate Value', 'Rate', 'Price'));
  const per = numberText(get('No of Unit', 'Per')) || '1';
  const unit = upper(get('Unit of Qty', 'Unit', 'UQC')) || 'NOS';
  const totalFc = parseFloat(qty) > 0 && parseFloat(rate) > 0 ? ((parseFloat(qty) * parseFloat(rate)) / (parseFloat(per) || 1)).toFixed(2) : '';
  const { pmv, pmvPer } = pmvFromRow(row);
  const manufacturer = upper(get('MNF_NAME'));
  const sourceState = text(get('SOURCE_STATE'));
  return {
    invSr: parseInt(numberText(get('Inv Serial No', 'InvSr', 'Inv Sr', 'Invoice Sr')), 10) || 1,
    desc: upper(get('Goods Description', 'Description', 'Desc')),
    scheme: code(get('Scheme Code', 'Scheme'), 2),
    ritc: ritcText(get('Ritc', 'RITC', 'HS Code', 'HSN', 'CTH')),
    qty, unit, rate, rateUnit: upper(get('Unit of Rate', 'Rate Unit')) || unit, per, totalFc,
    pmvOption: !pmvPer && pmv ? 'Manual' : 'Percentage', pmvPer, pmv,
    accessoryDesc: text(get('Accessories')), accessory: text(get('Accessories')) ? 'Y' : 'N',
    cess: yesNo(get('Cess')), thirdParty: yesNo(get('Third Party')), ar4: yesNo(get('AR4')), reward: yesNo(get('REWARD')), str: yesNo(get('STR')),
    endUse: upper(get('END_USE', 'End Use')),
    igstPayStatus: igstStatusOf(get('IGST_PAYMENT_STATUS', 'IGST Status')),
    taxableValue: numberText(get('TAXABLE_VALUE')) || '0', igstRate: numberText(get('IGST_RATE')) || '0', igstAmt: numberText(get('IGST_AMOUNT')) || '0',
    // iCAFFE's SOURCE_STATE may be the code (07) or the name; the SW info state code wins for the code
    sourceState: /^\d+$/.test(sourceState) ? '' : sourceState.toUpperCase(),
    stateCode: code(get('SWI_STO') || (/^\d+$/.test(sourceState) ? sourceState : ''), 2),
    districtCode: code(get('SWI_DOO'), 2),
    transitCountry: upper(get('TRANSIT_CTRY')), accessoryStatus: text(get('ACCESSORY_STATUS')),
    hawb: upper(get('HAWB_NO')), totalPkgs: numberText(get('TOTAL_PKG')),
    manfDetails: manufacturer ? 'Y' : 'N', manfProdName: manufacturer, manfProdCdType: upper(get('MNF_CODE_TYPE')), manfProdCode: upper(get('MNF_CODE')),
    manfProdAddress1: upper(get('MNF_ADD1')), manfProdAddress2: upper(get('MNF_ADD2')), manfProdCity: upper(get('MNF_CITY')), manfProdSubDiv: upper(get('MNF_CTRY_SUBDV')),
    manfProdPin: text(get('MNF_PIN')), manfProdCountry: upper(get('MNF_CTRY')),
    drawbackSrNo: upper(get('DBK_SRNO')), dbkQty: numberText(get('DBK_QUANTITY')),
    rodtep: text(get('RODTEP_FLG')) ? yesNo(get('RODTEP_FLG')) : 'N',
    identifiersInfoCode: upper(get('IDENTIFIERS_INFO_CODE')),
    swInfos: swInfoRowsFromSheet(get),
  };
}

/** The item lines of a sheet with the row each stands on (row 1 is the headings); an empty line is no item. */
export const sheetItemEntries = (rows) => (rows || [])
  .map((row, index) => ({ rowNo: index + 2, item: itemFromIcaffeRow(row) }))
  .filter(({ item }) => item.ritc || item.desc);

// items numbered 1, 2, 3 ... per invoice after `lastSerial` (invoice -> last item no); rows of an invoice the job does
// not have are skipped
export function itemsFromIcaffeRows(rows, invoiceCount, lastSerial = {}) {
  const next = { ...lastSerial };
  const items = [];
  const skipped = [];
  rows.forEach((row, index) => {
    const item = itemFromIcaffeRow(row);
    if (!item.ritc && !item.desc) return;
    if (item.invSr > Math.max(1, invoiceCount || 0)) { skipped.push(`row ${index + 2} (Inv ${item.invSr})`); return; }
    next[item.invSr] = (next[item.invSr] || 0) + 1;
    items.push({ ...item, id: Date.now() + index, itemSr: next[item.invSr] });
  });
  return { items, skipped };
}

// iCAFFE's codes as the SB Header's lists keep them: Merchant R is our M, the GSTN types are kept by name
const MERCHANT_CODES = { R: 'M' };
const GSTN_TYPES = { GSN: 'GSTIN', GSG: 'GST GOVERNMENT', GSD: 'GST DIPLOMAT', PSP: 'PASSPORT', ADH: 'AADHAAR' };

// air port codes end in 4 (INDEL4), sea ports in 1, ICDs in 6
const modeOfPort = (port) => (/4$/.test(port) ? 'AIR' : /[16]$/.test(port) ? 'SEA' : 'AIR');

export function headerFromSb1(row) {
  const get = rowReader(row);
  const loadingPort = upper(get('Loading_Port_Code'));
  const customsPort = upper(get('Location_Code')) || loadingPort;
  const pan = upper(get('PAN_No'));
  const iec = text(get('IEC_Code'));
  const subAgent = yesNo(get('Sub_Agent details'));
  return {
    shipmentMode: modeOfPort(customsPort || loadingPort),
    customsPortCode: customsPort, loadingPortCode: loadingPort || customsPort,
    govtIec: upper(get('Govt.Pvt_IEC')) === 'G' ? 'G' : upper(get('Govt.Pvt_IEC')) || 'P',
    shipperName: upper(get('Exporter_Name')), shipperIec: /^\d{1,9}$/.test(iec) ? iec.padStart(10, '0') : iec.toUpperCase(),
    shipperBranchSrNo: text(get('Branch Sr_No')),
    shipperAddress1: upper(get('Exporter_Address_1')), shipperAddress2: upper(get('Exporter_Address_2')), shipperCity: upper(get('Exporter_City')),
    shipperState: upper(get('Exporter_State')), shipperPin: text(get('Pin_Code')),
    nfeiFlag: yesNo(get('NFEI')) === 'Y' ? 'Yes' : 'No', shipperGstinType: GSTN_TYPES[upper(get('GSTN_Type_Code'))] || upper(get('GSTN_Type_Code')),
    shipperGstin: upper(get('GSTIN_No')), mercManuf: MERCHANT_CODES[upper(get('Merchant_Manufacturer'))] || upper(get('Merchant_Manufacturer')), shipperClass: upper(get('Class')), adCode: text(get('AD_Code')),
    subAgentFlag: subAgent, ...(subAgent === 'Y' ? { subAgentName: upper(get('SubAgent_Name')), subAgentAddress1: upper(get('Sub_Agent_Address')) } : {}),
    consigneeName: upper(get('Consignee_Name')),
    consigneeAddress1: upper(get('Consignee_Address_1')), consigneeAddress2: upper(get('Consignee_Address_2')),
    consigneeAddress3: upper(get('Consignee_Address_3')), consigneeAddress4: upper(get('Consignee_Address_4')),
    consigneeCountryCode: upper(get('Country_Code')),
    destCountryCode: upper(get('CountryOfDestination_Code')), destPortCode: upper(get('Destination_Port_Code')),
    discCountryCode: upper(get('CountryOfDischarge_Code')), discPortCode: upper(get('Discharge_Port')),
    drawbackAcNo: text(get('Drawback_A/C_No')), forexCode: upper(get('Forex_Code')),
    autoField_12: pan, panNo: pan, autoField_13: text(get('User_Job_No')), category: upper(get('CATEGORY')),
    rbiNo: upper(get('RBI_WVR_NO')), rbiWaiverDate: dateOf(get('RBI_WVR_DT')), autoField_11: upper(get('EPZ_ICD')),
  };
}

const ADD_FREIGHT_BY_TERMS = { CIF: 'B', CI: 'I', CF: 'F', FOB: 'N' };

export function invoiceFromIcaffeRow(row, index, header, rateFor) {
  const get = rowReader(row);
  const currency = upper(get('Currency_Code', 'Currency'));
  const insured = ['Insurance_Rate', 'Insurance_Amount'].some((column) => parseFloat(numberText(get(column))) > 0);
  const terms = contractFromTerms(get('Nature_of_Contract', 'Terms'), { insured });
  const masterRate = rateFor(currency);
  const sameAsConsignee = text(get('Consignee_and_Buyer_same')) ? yesNo(get('Consignee_and_Buyer_same')) : 'Y';
  const charge = (name, label) => {
    const rate = numberText(get(`${label}_Rate`));
    const amount = numberText(get(`${label}_Amount`));
    return { [`${name}Rate`]: rate, [`${name}Amount`]: amount, [`${name}Curr`]: rate || amount ? upper(get(`${label}_Currency_Code`)) || currency : '' };
  };
  const thirdParty = yesNo(get('Third_Party_Details'));
  return {
    id: index + 1, no: upper(get('Invoice_No')), date: dateOf(get('Invoice_Date')), currency, value: numberText(get('Invoice_Value')),
    nonStandardCurr: yesNo(get('Non_Stnd_Currency')), pymtNature: upper(get('Nature_Payment')), pymtPeriod: numberText(get('Pymt_Period')),
    contractType: terms, natureOfContract: terms, addFreight: upper(get('Add(Freight')) || ADD_FREIGHT_BY_TERMS[terms] || 'N',
    exchRate: masterRate ? String(masterRate.rate) : '', unitInRs: masterRate ? masterRate.unitInRs : (['JPY', 'KRW'].includes(currency) ? 100 : 1),
    consigneeSame: sameAsConsignee,
    ...(sameAsConsignee === 'Y'
      ? { buyer: header.consigneeName, buyerName: header.consigneeName, buyerAddress1: header.consigneeAddress1, buyerAddress2: header.consigneeAddress2,
        buyerAddress3: header.consigneeAddress3, buyerAddress4: header.consigneeAddress4 }
      : { buyer: upper(get('Buyer_Name')), buyerName: upper(get('Buyer_Name')), buyerAddress1: upper(get('Address_1')), buyerAddress2: upper(get('Address_2')),
        buyerAddress3: upper(get('Address_3')), buyerAddress4: upper(get('Address_4')) }),
    aeoCode: upper(get('AEO_Code')), aeoCountry: upper(get('AEO_Country_Code')), aeoRole: upper(get('AEO_Role')), termPlace: upper(get('Term_Place')),
    ...charge('freight', 'Freight'), ...charge('insurance', 'Insurance'), ...charge('packing', 'Packing_Misc_Charge'),
    ...charge('discount', 'Discount_On_Fob'), ...charge('other', 'Other_Deductions'), ...charge('commission', 'Commission'),
    thirdParty,
    ...(thirdParty === 'Y'
      ? { tpName: upper(get('Third_Party_Name')), tpAddress1: upper(get('ThirdParty_Address_1')), tpAddress2: upper(get('ThirdParty_Address_2')),
        tpCity: upper(get('ThirdParty_City')), tpCntryDiv: upper(get('ThirdPartyCountry_div_Code')), tpCntr2: upper(get('ThirdParty_Country_Code')),
        tpPin: text(get('ThirdPartyPin_Code')) }
      : {}),
  };
}

export function sb2FromRow(row) {
  const get = rowReader(row);
  const sbNo = text(get('Sb_Number'));
  const sbDate = dateOf(get('SB_Date'));
  const value = (name) => text(get(name));
  return Object.fromEntries(Object.entries({
    autoField_32: value('Sample_Accompanied') ? (yesNo(value('Sample_Accompanied')) === 'Y' ? 'Yes' : 'No') : '',
    factoryStuffed: value('Factory_Stuffed') ? (yesNo(value('Factory_Stuffed')) === 'Y' ? 'Y' : 'N') : '',
    natureOfCargo: upper(get('Nature_Of_Cargo')), autoField_14: numberText(get('Total_Packages')), pkgsUnit: upper(get('Package_Unit')),
    autoField_16: upper(get('Marks_And')), autoField_17: numberText(get('Total_Loose_Pkgs')), autoField_18: numberText(get('Gross_Weight')),
    autoField_19: numberText(get('Net_Weight')), grWtUnit: upper(get('Weight_Unit')), sealType: upper(get('Seal_Type')),
    autoField_20: numberText(get('No_Of_Containers')), autoField_21: numberText(get('Total_Pkgs_In_MBL')), transshipperCode: upper(get('TransShipper_Code')),
    gatewayPort: upper(get('Gateway_Port')), warehouseCode: upper(get('Warehouse_Code')),
    sbNumber: sbNo, sbNo, autoField_26: sbDate, sbDate, epCopyNo: upper(get('EP_Copy_No')), autoField_27: dateOf(get('EP_Copy_Date')),
    grnNo: upper(get('GRN_No')), poNo: upper(get('PO_No')), serviceType: upper(get('Service_Type')), headDesc: upper(get('Head_Desc')),
    carrierName: upper(get('AirlineName')), autoField_22: upper(get('MawbNumber')), autoField_23: dateOf(get('Mawb_Date')),
    autoField_24: upper(get('HawbNumber')), autoField_25: dateOf(get('Hawb_Date')),
  }).filter(([, cell]) => cell !== ''));
}

export const packingFromRows = (rows) => rows.map(rowReader)
  .map((get) => ({ PackingNumberFrom: numberText(get('Packing_No_From')), PackingNumberTo: numberText(get('Packing_No_To')), PackingCode: upper(get('Type_Of_Pkts')) }))
  .filter((row) => row.PackingNumberFrom || row.PackingNumberTo);

export const containersFromRows = (rows) => rows.map(rowReader)
  .map((get) => ({
    ContainerNumber: upper(get('Container_No')), ContainerSize: text(get('Size')), ContainerType: '', ExciseSealNo: upper(get('Seal_No')), SealDate: dateOf(get('Seal_Date')),
    SealTypeIndicator: upper(get('Seal_Type')), SealDeviceID: upper(get('Seal_Device_ID')), NoOfPktsStuffed: numberText(get('No_Of_Pkts_Stuffed')), VGM: '',
    MovementDocumentType: upper(get('Doc_Type')), MovementDocumentNumber: upper(get('Doc_no')), EqmntType: upper(get('Equipment_Type')),
    EqmntQty: numberText(get('Equipment_Qty')), EqmntQtyCode: upper(get('Equipment_Qty_Code')),
  }))
  .filter((row) => row.ContainerNumber);

export const licencesFromRows = (rows) => rows.map(rowReader)
  .map((get) => ({
    invNo: text(get('INV_SRNO')) || '1', itemNo: text(get('ITM_NO')) || '1', expQty: numberText(get('EXP_QTY')), regNo: upper(get('REGN_NO')), regDate: dateOf(get('REGN_DT')),
    snE: text(get('SLNO_E')), snC: text(get('SLNO_C')), qty: numberText(get('QTY')), uqc: upper(get('UQC')), itemDesc: upper(get('ITEM_DESC')), techChar: upper(get('TECH_CHAR')),
    indImp: indImpOf(get('IND_IMP')), licNo: upper(get('LIC_NO')), licDt: dateOf(get('LIC_DATE')), licType: upper(get('LIC_TYPE')),
  }))
  .filter((row) => row.regNo || row.licNo);

// DBK rows of the Scheme tab for the items that carry a DBK Sr No
export const dbkRowsFromItems = (items) => items
  .filter((item) => item.drawbackSrNo)
  .map((item) => ({
    invNo: String(item.invSr), itemNo: String(item.itemSr), dbkNo: item.drawbackSrNo, dbkQty: item.dbkQty || item.qty, accUnit: item.unit,
    dbkRtAdv: '', dbkRtSpe: '', dbkCap: '', dbkVal: '', drawbackAvailable: 'Y', dbkQtyAuto: !item.dbkQty || item.dbkQty === item.qty,
  }));

// the sheets of the job file EagleView does not read yet: their rows are reported, nothing is dropped silently
export const SHEETS_NOT_READ = ['THIRDPARTY', 'JOBWORK', 'AR4', 'CESS', 'EOU_Details', 'ESanchit'];
