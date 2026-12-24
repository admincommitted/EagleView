// The unit quantity codes (UQC) that Customs and GST take, to hold the UQC master (Masters > UQC, table Uqcs)
// against. Two lists, because the master serves both sides of EagleView:
//
//   CUSTOMS_UNITS - the 37 units a Bill of Entry or a Shipping Bill may carry. Since 20.08.2020 Customs takes no
//     other ("Streamlining of UQCs in Bills of Entry and Shipping Bills", e.g. Public Notice 47/2020 of ICD
//     Patparganj dated 26.08.2020; DGFT moved its authorisations to the same 36 by Trade Notice 27/2020-21).
//     The 37th, MBT, came later: ICES Advisory 09/2021 (Public Notice 17/2021 of Bengaluru Customs, 06.04.2021).
//   GST_UNITS - the units of the GST lists (e-invoice, e-way bill, GSTR-1), for invoices and e-way bills.
//
// Read on 14-Dec-2026, MBT added on 22-Dec-2026. When Customs or GSTN changes a list, change it here: scripts/uqcMaster.js then shows what the
// master lacks, and adds it when asked.

export const CUSTOMS_UNITS = [
  ['CBM', 'CUBIC METERS'],
  ['CCM', 'CUBIC CENTIMETERS'],
  ['CMS', 'CENTIMETERS'],
  ['CTM', 'CARATS'],
  ['DOZ', 'DOZENS'],
  ['FTS', 'FEET'],
  ['GIF', 'GRAMS OF FISSILE ISOTOPES'],
  ['GMS', 'GRAMS'],
  ['GRS', 'GROSS'],
  ['GYD', 'GROSS YARDS'],
  ['HKS', 'HANKS'],
  ['INC', 'INCHES'],
  ['KGA', 'KILOGRAM ACTIVITY'],
  ['KGS', 'KILOGRAMS'],
  ['KLR', 'KILOLITER'],
  ['KWH', 'KILOWATT HOUR'],
  ['LBS', 'POUNDS'],
  ['LTR', 'LITERS'],
  ['MBT', 'METRIC MILLION BRITISH THERMAL UNIT'],
  ['MGS', 'MILLIGRAMS'],
  ['MTR', 'METERS'],
  ['MTS', 'METRIC TON'],
  ['NOS', 'NUMBERS'],
  ['PCS', 'PIECES'],
  ['PRS', 'PAIRS'],
  ['QTL', 'QUINTAL'],
  ['SET', 'SETS'],
  ['SQF', 'SQUARE FEET'],
  ['SQI', 'SQUARE INCHES'],
  ['SQM', 'SQUARE METERS'],
  ['SQY', 'SQUARE YARDS'],
  ['TBS', 'TABLETS'],
  ['THD', 'THOUSANDS'],
  ['TKW', 'THOUSAND KILOWATT HOURS'],
  ['UNT', 'UNITS'],
  ['VLS', 'VIALS'],
  ['YDS', 'YARDS'],
];

// GGK is the e-invoice list's code for a great gross, GGR the one of GSTR-1 and the e-way bill: both are kept.
export const GST_UNITS = [
  ['BAG', 'BAGS'],
  ['BAL', 'BALE'],
  ['BDL', 'BUNDLES'],
  ['BKL', 'BUCKLES'],
  ['BOU', 'BILLION OF UNITS'],
  ['BOX', 'BOX'],
  ['BTL', 'BOTTLES'],
  ['BUN', 'BUNCHES'],
  ['CAN', 'CANS'],
  ['CBM', 'CUBIC METERS'],
  ['CCM', 'CUBIC CENTIMETERS'],
  ['CMS', 'CENTIMETERS'],
  ['CTN', 'CARTONS'],
  ['DOZ', 'DOZENS'],
  ['DRM', 'DRUMS'],
  ['GGK', 'GREAT GROSS'],
  ['GGR', 'GREAT GROSS'],
  ['GMS', 'GRAMS'],
  ['GRS', 'GROSS'],
  ['GYD', 'GROSS YARDS'],
  ['KGS', 'KILOGRAMS'],
  ['KLR', 'KILOLITER'],
  ['KME', 'KILOMETRE'],
  ['LTR', 'LITERS'],
  ['MLS', 'MILLILITRES'],
  ['MLT', 'MILLILITERS'],
  ['MTR', 'METERS'],
  ['MTS', 'METRIC TON'],
  ['NOS', 'NUMBERS'],
  ['OTH', 'OTHERS'],
  ['PAC', 'PACKS'],
  ['PCS', 'PIECES'],
  ['PRS', 'PAIRS'],
  ['QTL', 'QUINTAL'],
  ['ROL', 'ROLLS'],
  ['SET', 'SETS'],
  ['SQF', 'SQUARE FEET'],
  ['SQM', 'SQUARE METERS'],
  ['SQY', 'SQUARE YARDS'],
  ['TBS', 'TABLETS'],
  ['TGM', 'TEN GROSS'],
  ['THD', 'THOUSANDS'],
  ['TON', 'TONNES'],
  ['TUB', 'TUBES'],
  ['UGS', 'US GALLONS'],
  ['UNT', 'UNITS'],
  ['YDS', 'YARDS'],
];

const codeOf = (value) =>
  String(value ?? '')
    .trim()
    .toUpperCase();
// a raw read gives "in use" as 1 / 0, a model read as true / false; a row without the flag is in use
const isSwitchedOff = (row) => row.isActive === false || row.isActive === 0 || row.isActive === '0';

/**
 * The UQC master held against the two lists. `masterRows` are the rows of Uqcs ({ uqcCode, description, isActive }).
 * Gives back what the master lacks of each list, `toAdd` (those rows once, Customs first), the list codes that are
 * there but switched off, the codes repeated in the master, and the codes it has that are in neither list - those
 * are only shown: they may be in use on saved jobs.
 */
export function uqcMasterReport(masterRows) {
  const rows = (Array.isArray(masterRows) ? masterRows : []).filter((row) => row && codeOf(row.uqcCode));
  const codes = rows.map((row) => codeOf(row.uqcCode));
  const have = new Set(codes);
  const lacking = (list) =>
    list.filter(([code]) => !have.has(code)).map(([code, description]) => ({ code, description }));
  const missingCustoms = lacking(CUSTOMS_UNITS);
  const missingGst = lacking(GST_UNITS);
  const customsCodes = new Set(CUSTOMS_UNITS.map(([code]) => code));
  const listed = new Set([...customsCodes, ...GST_UNITS.map(([code]) => code)]);
  const toAdd = [...missingCustoms, ...missingGst.filter((unit) => !customsCodes.has(unit.code))];
  return {
    total: rows.length,
    inUse: rows.filter((row) => !isSwitchedOff(row)).length,
    missingCustoms,
    missingGst,
    toAdd,
    switchedOff: [
      ...new Set(
        rows.filter((row) => isSwitchedOff(row) && listed.has(codeOf(row.uqcCode))).map((row) => codeOf(row.uqcCode)),
      ),
    ],
    repeated: [...new Set(codes.filter((code, index) => codes.indexOf(code) !== index))],
    notInLists: rows
      .filter((row) => !listed.has(codeOf(row.uqcCode)))
      .map((row) => ({ code: codeOf(row.uqcCode), description: String(row.description ?? '').trim() })),
  };
}
