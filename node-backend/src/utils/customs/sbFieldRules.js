// Dates and numbers of the Shipping Bill file that ICEGATE could not take.
//
// A date typed or imported wrongly (31 February, "abc") and a figure longer than its field used to go into the file
// without a word. The largest values are those of the SB CACHE01 JSON schema v1.2; the flat file takes the same or a
// little less.
const AMOUNT = 9999999999.99;
const RATE_PERCENT = 999.99999;
const PACKAGES = 99999999;
const WEIGHT = 9999999999.999;
const QUANTITY = 99999999.999;
const LONG_QUANTITY = 9999999999.999999;
const ITEM_TAX = 99999999999999.99;
const BE_NUMBER = 9999999;

const LARGEST = {
  sbModel: {
    grossWeight: WEIGHT,
    netWeight: WEIGHT,
    totalNumberOfPackages: PACKAGES,
    numberOfLoosePackets: PACKAGES,
    numberOfContainers: 99,
  },
  invoiceModel: {
    freightAmount: AMOUNT,
    insuranceAmount: AMOUNT,
    commissionAmount: AMOUNT,
    discountAmount: AMOUNT,
    otherDeductionsAmount: AMOUNT,
    packingCharges: AMOUNT,
    insuranceRate: RATE_PERCENT,
    commissionRate: RATE_PERCENT,
    discountOnFOB: RATE_PERCENT,
    otherDeductions: RATE_PERCENT,
  },
  exchangeModel: { unitInRs: 99999.99, rate: 99999.9999 },
  itemModel: {
    itemSerialNumberInvoice: 9999,
    quantity: QUANTITY,
    unitPrice: 99999999999.99999,
    noOfUnit: PACKAGES,
    presentMarketValue: 9999999999999.99,
    totalPackage: PACKAGES,
    taxableValue: ITEM_TAX,
    igstAmount: ITEM_TAX,
  },
  dbkModel: { drawbackQuantity: QUANTITY },
  licenceModel: { quantity: WEIGHT, exportQuantity: WEIGHT },
  cessModel: { quantity: QUANTITY },
  production: { productionBatchQuantity: LONG_QUANTITY },
  containerModel: { eqmntQty: PACKAGES },
  packingListModel: { packingNumberFrom: 99999, packingNumberTo: 99999 },
  rotationModel: { rotationNumber: 9999999 },
  eouModel: { branchSrNumberOfIE: 999 },
  thirdPartyModel: { branchSerialNo: 999 },
  jobWorkModel: { beNumber: BE_NUMBER, beInvoiceSerialNo: 99, beItemNumber: 9999, beQtyUsed: 99999999.999999 },
  reexport: {
    beNo: BE_NUMBER,
    beInvoiceNo: 99999,
    beItem: 9999,
    beQuantityUtilised: LONG_QUANTITY,
    beQty: LONG_QUANTITY,
    beAssessedValue: LONG_QUANTITY,
    beDutyPaid: LONG_QUANTITY,
    beAssessableValueClaimed: LONG_QUANTITY,
  },
};

const DATE_FIELD = /date/i;
const isDateField = (key) => DATE_FIELD.test(key) || key === 'bestBefore';
// these dates have a check of their own in icegateValidate.js
const CHECKED_ELSEWHERE = new Set([
  'invoiceModel.invoiceDate',
  'containerModel.sealDate',
  'supportingDocs.documentIssueDate',
]);

/**
 * The wrong dates and too large numbers of a built Shipping Bill: [{ model, key, row, index, problem }].
 * validDate says whether a YYYYMMDD text is a real day.
 */
export function fieldProblemsOf(master, validDate) {
  const problems = [];
  for (const [model, rows] of Object.entries(master || {})) {
    if (!Array.isArray(rows)) continue;
    const largest = LARGEST[model] || {};
    rows.forEach((row, index) => {
      for (const [key, value] of Object.entries(row || {})) {
        const text = String(value ?? '').trim();
        if (!text) continue;
        if (isDateField(key)) {
          if (!CHECKED_ELSEWHERE.has(`${model}.${key}`) && !validDate(text))
            problems.push({ model, key, row, index, problem: `"${text}" is not a valid date` });
        } else if (largest[key] && Number(text) > largest[key]) {
          problems.push({
            model,
            key,
            row,
            index,
            problem: `${text} is too large (the Shipping Bill takes up to ${largest[key]})`,
          });
        }
      }
    });
  }
  return problems;
}
