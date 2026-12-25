// The units a Shipping Bill may carry: Customs' list of 37 (36 since 20.08.2020, MBT added in 2021). An item whose
// Qty Unit or Rate UQC is not one of them is stopped by Validate Job, before the Shipping Bill is made.
//
// The server's copy, with the names of the units and where the list comes from, is CUSTOMS_UNITS of
// node-backend/src/utils/customs/uqcLists.js - keep the two the same (node-backend/tests/uqcLists.test.mjs compares
// them). The UQC master has more units than these: the others are for invoices and e-way bills (GST).
export const CUSTOMS_UNIT_CODES = new Set(
  'CBM CCM CMS CTM DOZ FTS GIF GMS GRS GYD HKS INC KGA KGS KLR KWH LBS LTR MBT MGS MTR MTS NOS PCS PRS QTL SET SQF SQI SQM SQY TBS THD TKW UNT VLS YDS'.split(' '),
);

const codeOf = (unit) => String(unit ?? '').trim().toUpperCase();

/** '' or why this unit cannot go on a Shipping Bill. An empty box is not said here: another check asks for it. */
export function customsUnitProblem(boxName, unit) {
  const code = codeOf(unit);
  if (!code || CUSTOMS_UNIT_CODES.has(code)) return '';
  return `${boxName} "${code}" is not one of the 37 units Customs takes on a Shipping Bill (such as KGS, NOS, PCS, MTR, SET)`;
}
