// The Item Excel of the Items tab (iCAFFE's "Read Excel" and "Validate Excel"): every line of the sheet is an item.
// A line is checked the way an item typed in the form is checked before Save - and it must also carry a unit that
// Customs takes. A line that fails is not taken; it is listed with what is wrong. Here are those checks, kept free
// of the screen so the tests can run them. `item` is a line as itemFromIcaffeRow (icaffeExportExcel.js) reads it.
import { customsUnitProblem } from './customsUnits.js';
import { nfeiSchemeProblem, rodtepItemProblem } from './exportSchemeParts.js';

const text = (value) => String(value ?? '').trim();
const isAboveZero = (value) => parseFloat(text(value).replace(/,/g, '')) > 0;
const isYes = (value) => /^y/i.test(text(value));
// the IGST payment status as the item form keeps it
const IGST_STATUSES = ['Not Applicable (NA)', 'Export Under Bond (LUT)', 'Export Against Payment (P)'];

/**
 * What stops this line ([] = it can be taken). job: the job on the screen; invoiceCount: its invoices; schemeCodes:
 * the codes of the scheme list (a Set; empty = the list is not read, so the code is not held against it).
 */
export function sheetItemProblems(item, { job, invoiceCount = 0, schemeCodes } = {}) {
  const problems = [];
  const invSr = parseInt(item.invSr, 10) || 1;
  if (!invoiceCount) problems.push('the job has no invoice yet (Invoices tab)');
  else if (invSr > invoiceCount) problems.push(`Inv Serial No ${invSr}: the job has ${invoiceCount} invoice(s)`);

  const scheme = text(item.scheme).split(/[\s-]/)[0];
  if (!scheme) problems.push('Scheme Code is empty');
  else if (!/^\d{2}$/.test(scheme)) problems.push(`Scheme Code "${scheme}" must be 2 digits`);
  else if (schemeCodes && schemeCodes.size && !schemeCodes.has(scheme)) problems.push(`Scheme Code ${scheme} is not in the scheme list`);
  else {
    const schemeProblem = nfeiSchemeProblem(item, job) || rodtepItemProblem(item, job);
    if (schemeProblem) problems.push(schemeProblem);
  }

  if (!/^\d{8}$/.test(text(item.ritc))) problems.push('Ritc must be 8 digits');
  if (!text(item.desc)) problems.push('Goods Description1 is empty');
  if (!isAboveZero(item.qty)) problems.push('Quantity must be more than 0');
  if (!isAboveZero(item.rate)) problems.push('Rate Value must be more than 0');
  if (!isAboveZero(item.per)) problems.push('No of Unit (Per) must be more than 0');
  [customsUnitProblem('Unit of Qty', item.unit), customsUnitProblem('Unit of Rate', item.rateUnit)].filter(Boolean).forEach((problem) => problems.push(problem));

  if (!text(item.endUse)) problems.push('END_USE is empty (such as GNX100)');
  const igst = text(item.igstPayStatus);
  if (!igst || igst === 'Select') problems.push('IGST_PAYMENT_STATUS is empty (NA, LUT or P)');
  else if (!IGST_STATUSES.includes(igst)) problems.push(`IGST_PAYMENT_STATUS "${igst}" must be NA, LUT or P`);
  else if (/\(P\)/.test(igst) && !(isAboveZero(item.taxableValue) && isAboveZero(item.igstAmt))) problems.push('IGST paid (P): TAXABLE_VALUE and IGST_AMOUNT must be more than 0');

  // the state and the district of origin go with every item (SW info ORC / STO and ORC / DOO)
  if (!text(item.stateCode) && !text(job && job.stateOriginCode)) problems.push('SWI_STO (state of origin) is empty');
  if (!text(item.districtCode)) problems.push('SWI_DOO (district of origin) is empty');
  return problems;
}

/** What the operator still has to do on a line that is taken: the sheet has no place for these details. */
export function sheetItemNotes(item) {
  const flags = [['Third Party', item.thirdParty], ['AR4', item.ar4], ['STR', item.str], ['Cess', item.cess]].filter(([, value]) => isYes(value)).map(([name]) => name);
  return flags.length ? [`${flags.join(', ')} = Y: give the details on the item`] : [];
}

/**
 * Every line of the sheet with its verdict. entries: [{ rowNo, item }] - rowNo is the row of the Excel sheet.
 * Gives back [{ rowNo, item, problems, notes }].
 */
export function checkedSheetItems(entries, context) {
  return (Array.isArray(entries) ? entries : []).map(({ rowNo, item }) => {
    const problems = sheetItemProblems(item, context);
    return { rowNo, item, problems, notes: problems.length ? [] : sheetItemNotes(item) };
  });
}

/** A line of the result list: where the line is in the sheet, which item it is, and what is said about it. */
export const sheetLineText = (row, said) => `Row ${row.rowNo} (Inv ${parseInt(row.item.invSr, 10) || 1}, ${text(row.item.ritc) || 'no RITC'}): ${said.join('; ')}`;
