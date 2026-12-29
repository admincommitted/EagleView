// The parts of the S/B checklist that only some jobs have: containers, packing, AR4, cess, third party, re-export and so
// on. They are read from the Shipping Bill the server builds (CACHE01), so the checklist shows exactly what will be
// filed, and a part without rows is left out. The screen, the print and the Excel file all use these lists.
import { toDashDate } from './checklistData';
import { rowsOf } from '../../../../utils/exportSchemeParts';

// the Shipping Bill writes numbers as "33.300000" - on paper 33.3 is enough
const plainNumber = (value) => {
  const text = String(value ?? '').trim();
  return /^-?\d+\.\d+$/.test(text) ? text.replace(/\.?0+$/, '') : text;
};
const pairOf = (row) => `${row.invoiceSerialNumber} / ${row.itemSerialNumberInvoice ?? row.itemSerialNumber}`;
const joined = (values, separator = ', ') => values.map((value) => String(value ?? '').trim()).filter(Boolean).join(separator);

const PARTS = [
  {
    table: 'containerModel', title: 'Container Details',
    headings: ['Container No', 'Size', 'Seal No', 'Seal Dt', 'Seal Type', 'Seal Device Id', 'Mov. Doc Type', 'Mov. Doc No', 'Equipment', 'Eqp. Qty'],
    cells: (row) => [row.containerNumber, row.containerSize, row.exciseSealNo, toDashDate(row.sealDate), row.sealTypeIndicator, row.sealDeviceID,
      row.movementDocumentType, row.movementDocumentNumber, row.eqmntType, joined([plainNumber(row.eqmntQty), row.eqmntQtyCode], ' ')],
  },
  {
    table: 'packingListModel', title: 'Packing Details', headings: ['Package No From', 'Package No To', 'Package Code'],
    cells: (row) => [plainNumber(row.packingNumberFrom), plainNumber(row.packingNumberTo), row.packingCode],
  },
  {
    table: 'thirdPartyModel', title: 'Third Party Exporter Details',
    headings: ['Inv No/Item No', 'IEC', 'Branch', 'Exporter Name', 'Address', 'GSTN Type', 'GSTN Id', 'Value (Y/N)'],
    cells: (row) => [pairOf(row), row.iec, plainNumber(row.branchSerialNo), row.exporterName,
      joined([row.exporterAddress1, row.exporterAddress2, row.city, plainNumber(row.pin)]), row.gstnType, row.gstnId, row.itemThirdPartyValue],
  },
  {
    table: 'ar4Model', title: 'AR4 Details', headings: ['Inv No/Item No', 'AR4 No', 'AR4 Dt', 'Commissionerate', 'Division', 'Range', 'Remarks'],
    cells: (row) => [pairOf(row), row.ar4Number, toDashDate(row.ar4Date), row.commissionerate, row.division, row.range, row.remarks],
  },
  {
    table: 'cessModel', title: 'Cess Details', headings: ['Inv No/Item No', 'Cess No', 'Cess Serial No', 'Quantity', 'On Value (Y/N)'],
    cells: (row) => [pairOf(row), row.srno, row.cessActCode, plainNumber(row.quantity), row.itemCessValue],
  },
  {
    table: 'jobWorkModel', title: 'Job Work Details',
    headings: ['Inv No/Item No', 'BE No', 'BE Dt', 'BE Port', 'BE Inv Sno', 'BE Invoice No', 'BE Item No', 'Qty Used', 'Unit'],
    cells: (row) => [pairOf(row), plainNumber(row.beNumber), toDashDate(row.beDate), row.bePortCode, plainNumber(row.beInvoiceSerialNo), row.beInvoiceNumber,
      plainNumber(row.beItemNumber), plainNumber(row.beQtyUsed), row.qtyUnits],
  },
  {
    table: 'reexport', title: 'Re-Export Details',
    headings: ['Inv No/Item No', 'BE Site', 'BE No / Dt', 'BE Inv / Item', 'Manual BE', 'Description', 'BE Qty', 'Qty Utilised', 'Assessed Value', 'Value Claimed', 'Duty Paid / Dt', 'Other Parameter',
      'Used / Permission / Input Credit / Personal / Modvat Availed / Repaid'],
    cells: (row) => [pairOf(row), row.beSite, joined([plainNumber(row.beNo), toDashDate(row.beDate)], ' / '), `${plainNumber(row.beInvoiceNo)} / ${plainNumber(row.beItem)}`, row.manualBe,
      row.beItemDescription, joined([plainNumber(row.beQty), row.beUqc], ' '), plainNumber(row.beQuantityUtilised), plainNumber(row.beAssessedValue),
      plainNumber(row.beAssessableValueClaimed), joined([plainNumber(row.beDutyPaid), toDashDate(row.beDutyPaymentDate)], ' / '), row.beOtherIdentifiableParameter,
      [row.beItemUsed, row.commisionerPermission, row.inputCredit, row.personalUse, row.modvaAvailed, row.modvatRepaid].map((answer) => answer || '-').join(' / ')],
  },
  {
    table: 'eouModel', title: 'EOU Details',
    headings: ['IEC', 'Branch', 'Exam. Dt', 'Examining Officer', 'Supervising Officer', 'Commissionerate', 'Division', 'Range', 'Seal No', 'Value Verified', 'Sample Fwd.'],
    cells: (row) => [row.ieCodeOfTheEOU, plainNumber(row.branchSrNumberOfIE), toDashDate(row.examinationDate), joined([row.examiningOfficerName, row.examiningOfficerDesignation]),
      joined([row.supervisingOfficerName, row.supervisingOfficerDesignation]), row.commissionerate, row.division, row.range, row.sealNo,
      row.itemValuesVerifiedByExaminingOfficer, row.sampleForwarded],
  },
  {
    table: 'constituentFinal', title: 'Single Window Constituents',
    headings: ['Inv No/Item No', 'Element Name', 'Element Code', 'Percentage', 'Yield %', 'Active Ingredient'],
    cells: (row) => [pairOf(row), row.constituentElementName, row.constituentElementCode, plainNumber(row.constituentPercentage),
      plainNumber(row.constituentYieldPercentage), row.activeIngredient],
  },
  {
    table: 'production', title: 'Single Window Production', headings: ['Inv No/Item No', 'Batch Id', 'Batch Qty', 'Unit', 'Mfg Dt', 'Expiry Dt', 'Best Before'],
    cells: (row) => [pairOf(row), row.productionBatchIdentifier, plainNumber(row.productionBatchQuantity), row.unitQuantityCode, toDashDate(row.dateOfManufacturing),
      toDashDate(row.dateOfExpiry), toDashDate(row.bestBefore)],
  },
  {
    table: 'controlType', title: 'Single Window Control',
    headings: ['Inv No/Item No', 'Control Type', 'Location', 'Start Dt', 'End Dt', 'Result Code', 'Remarks'],
    cells: (row) => [pairOf(row), row.controlTypeCode, row.controlLocation, toDashDate(row.controlStartDate), toDashDate(row.controlEndDate), row.controlResultCode,
      row.controlResultRemarks],
  },
];

export const LICENCE_HEADINGS = ['Lic Type', 'Reg No', 'Reg Dt', 'Inv Sno', 'Itm Sno', 'SlNo in C', 'SlNo in E', 'Export Item Details', 'Exp. Qty', 'Import Item Details', 'Qty', 'Unit', 'Imp/Ind'];
export const licenceCells = (licence) => [
  licence.licType || '', licence.regNo || '', toDashDate(licence.regDate), licence.invNo || '', licence.itemNo || '', licence.snC || '', licence.snE || '',
  licence.expDesc || '', licence.expQty || '', licence.impDesc || '', licence.qty || '', licence.uqc || '', licence.indImp || '',
];
// the licence rows of the screen (the saved copy in exportData misses changes made since the last save)
export const licencesOf = (licenseItems, exportData) => (licenseItems?.length ? licenseItems : (exportData?.licenseItems || []));

export function extraSectionsOf(cache01) {
  const master = cache01?.master || {};
  return PARTS
    .map(({ table, title, headings, cells }) => ({ title, headings, rows: (Array.isArray(master[table]) ? master[table] : []).map((row) => cells(row).map((value) => value ?? '')) }))
    .filter((section) => section.rows.length > 0);
}

const EXPORTER_CLASSES = { P: 'PRIVATE', G: 'GOVERNMENT', U: 'UNDERTAKING', O: 'OTHERS', W: 'WAREHOUSE SHIPPING BILL' };
export const exporterClassText = (job) => {
  const code = String(job?.shipperClass || 'P').toUpperCase();
  return EXPORTER_CLASSES[code] ? `${code} - ${EXPORTER_CLASSES[code]}` : code;
};

// "EOU Details" of the checklist, as iCAFFE prints it under the shipment facts when an item goes under an EOU scheme
// (21, or 49 Drawback and EOU): the IEC and branch of the job's EOU Detail row (Scheme > EOU) - which the screen
// fills with the exporter's own - and the exporter's name and address. A job without such a row shows the exporter's.
const EOU_SCHEMES = ['21', '49'];
const schemeCodeOfText = (text) => String(text ?? '').trim().split(/[\s-]/)[0];
/** [label, value] rows of that block, or [] when no item of the job is under an EOU scheme. schemes: "21 - EOU/..." */
export const eouUnitRowsOf = (exportData, schemes, exporter = {}) => {
  const job = exportData || {};
  if (!(schemes || []).some((scheme) => EOU_SCHEMES.includes(schemeCodeOfText(scheme)))) return [];
  // an address line often ends in a comma of its own
  const address = joined([joined([job.shipperAddress1, job.shipperAddress2], ' '), joined([job.shipperCity, job.shipperState, job.shipperPin], ' ')], ', ').replace(/,\s*,/g, ',');
  const unit = rowsOf(job.eouRows).find((row) => row && !row.isGone && String(row.iecCode ?? '').trim()) || {};
  const text = (value) => String(value ?? '').trim();
  return [
    ['IEC Code', text(unit.iecCode) || exporter.iec || job.shipperIec || ''],
    ['Br. Code', text(unit.branchSrNo) || (exporter.branch ?? job.shipperBranchSrNo ?? '')],
    ['Name', job.shipperName || ''],
    ['Address', address],
  ];
};

// SB Header boxes most jobs leave empty: [label, value], only the filled ones
export const headerExtrasOf = (exportData) => {
  const job = exportData || {};
  const rotation = joined([job.rotationNo, toDashDate(job.rotationDate)], ' / ');
  return [
    ['NFEI Category', joined([job.nfeiCategoryCode, job.nfeiCategory], ' - ')], ['EPZ / ICD Code', job.autoField_11 || job.epzCode],
    ['Seal Type', job.sealType], ['Rotation No / Dt', rotation],
  ].filter(([, value]) => String(value || '').trim());
};

export const sampleAccompanied = (job) => (/^Y/i.test(String(job?.autoField_32 || job?.sampleAccompanied || '')) ? 'YES' : 'NO');

// invoice boxes most jobs leave empty
export const invoiceExtrasOf = (invoice) => [
  ['Terms Place', invoice.termPlace || invoice.termsPlace],
  ['AEO Code / Country / Role', joined([invoice.aeoCode, invoice.aeoCountryCode || invoice.aeoRoleCntr || invoice.aeoCountry, invoice.aeoRole], ' / ')],
].filter(([, value]) => String(value || '').trim());

export const thirdPartyLinesOf = (invoice) => [
  invoice.tpAddress1, invoice.tpAddress2, joined([invoice.tpCity, invoice.tpCntryDiv || invoice.tpCntr1 || invoice.tpState, invoice.tpPin, invoice.tpCntry || invoice.tpCntr2]),
].filter(Boolean);
