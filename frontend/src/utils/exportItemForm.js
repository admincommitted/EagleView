// Rules of the Export item form that need no screen: the state of origin, what a detail switch turned to N takes out,
// the check of a typed SW statement, and the item template.

const text = (value) => String(value ?? '').trim();
const isYes = (value) => /^Y/i.test(text(value));
const isNo = (value) => /^N/i.test(text(value));
const listOf = (value) => (Array.isArray(value) ? value : []);

// ---- Source State

/**
 * The states with a GST code. The state list also holds the states of other countries: they have no code, or the
 * code 0 (a country kept as one state named NATIONAL) - 37 of those showed in the list of Indian states.
 */
export const indianStates = (states) => listOf(states).filter((state) => /^\d+$/.test(text(state.taxCode)) && Number(state.taxCode) > 0);

/** The state whose full name was typed; with allowStart also the only state that begins with what was typed. */
export function stateByName(states, typed, allowStart = false) {
  const name = text(typed).toUpperCase();
  if (!name) return null;
  const list = indianStates(states);
  const exact = list.find((state) => text(state.stateName).toUpperCase() === name);
  if (exact || !allowStart) return exact || null;
  const starting = list.filter((state) => text(state.stateName).toUpperCase().startsWith(name));
  return starting.length === 1 ? starting[0] : null;
}

export const stateByCode = (states, code) => (/^\d+$/.test(text(code))
  ? indianStates(states).find((state) => Number(state.taxCode) === Number(code)) || null
  : null);

/** The form with this state; the district stays only when it is one of the state's (districts: [[code, name]]). */
export const withSourceState = (form, state, districts) => ({
  ...form,
  sourceState: state.stateName,
  stateCode: state.taxCode,
  districtCode: listOf(districts).some(([code]) => code === form.districtCode) ? form.districtCode : '',
});

/**
 * A new item with no district yet takes the one set on the exporter's branch in the Party Master, when it is a
 * district of the item's state (districts: [[code, name]]). A district already chosen is never changed.
 */
export function withBranchDistrict(form, branchDistrictCode, districts) {
  const code = text(branchDistrictCode);
  if (!code || text(form.districtCode) || !text(form.stateCode)) return form;
  return listOf(districts).some(([district]) => String(district) === code) ? { ...form, districtCode: code } : form;
}

/**
 * The form while a state name is being typed. The code always belongs to the name in the box: it goes when the name
 * is no state, so the code of the state chosen before can never be filed for another one.
 */
export function withTypedState(form, typed, states, districtsOf) {
  const state = stateByName(states, typed);
  if (state) return { ...withSourceState(form, state, districtsOf(state.taxCode)), sourceState: typed };
  return { ...form, sourceState: typed, stateCode: '', districtCode: '' };
}

/** A new item follows the SB Header's state of origin until the user picks another state. */
export function withHeaderState(form, headerState, lastHeaderCode, districtsOf) {
  if (!headerState) return form;
  const isEmpty = !text(form.stateCode) && !text(form.sourceState);
  const wasFollowing = Boolean(text(lastHeaderCode) && text(form.stateCode)) && Number(form.stateCode) === Number(lastHeaderCode);
  if (!isEmpty && !wasFollowing) return form;
  if (Number(form.stateCode) === Number(headerState.taxCode) && text(form.sourceState)) return form;
  return withSourceState(form, headerState, districtsOf(headerState.taxCode));
}

// ---- Manf. Details, Re-Export and SW Statement: their data goes in the SB file whatever the switch says, so the
// switch shows Y when there is data, and N takes the data out of the item

// box of the window -> the name the same value has on an item read from a file
const MANUFACTURER_KEYS = {
  manfProdName: 'mfgName', manfProdCdType: 'mfgType', manfProdCode: 'mfgCode', manfProdAddress1: 'mfgAddress1', manfProdAddress2: 'mfgAddress2',
  manfProdCity: 'mfgCity', manfProdSubDiv: 'mfgState', manfProdPin: 'mfgPin', manfProdCountry: 'mfgCountry',
};
const hasManufacturer = (item) => ['manfProdCode', 'mfgCode', 'manfProdAddress1', 'mfgAddress1'].some((key) => text(item[key]));

/** How many details an N on this switch takes out (0 = nothing to say). */
export function detailsLostWithN(field, item) {
  if (field === 'manfDetails') return hasManufacturer(item) ? 1 : 0;
  if (field === 'reExport') return listOf(item.reExports).length;
  if (field === 'swStatement') return listOf(item.swStatements).length;
  if (field === 'suppDocs') return listOf(item.eSanchitList).length;
  return 0;
}

/** An item as the form opens it: the switches say what the item really holds. */
export function withTrueSwitches(item) {
  const manufacturer = hasManufacturer(item)
    ? Object.fromEntries(Object.entries(MANUFACTURER_KEYS).map(([key, fileKey]) => [key, text(item[key]) || text(item[fileKey])]))
    : {};
  const next = { ...item, ...manufacturer };
  ['manfDetails', 'reExport', 'swStatement', 'suppDocs'].forEach((field) => { if (detailsLostWithN(field, item)) next[field] = 'Y'; });
  return next;
}

/** The item as it is kept: the details of a switch at N are gone. */
export function withoutRefusedDetails(item) {
  const next = { ...item };
  if (isNo(item.manfDetails) && hasManufacturer(item)) {
    Object.entries(MANUFACTURER_KEYS).forEach(([key, fileKey]) => { next[key] = ''; next[fileKey] = ''; });
    next.manfProdState = '';
    next.transitCountry = '';
  }
  if (isNo(item.reExport)) next.reExports = [];
  if (isNo(item.swStatement)) next.swStatements = [];
  // only the item's own documents go: those of the whole SB are kept on the job, not on the item
  if (isNo(item.suppDocs) && listOf(item.eSanchitList).length) next.eSanchitList = [];
  return next;
}

// ---- Qty Unit and Rate UQC

/**
 * Is the unit one of the unit list? iCAFFE empties the Qty Unit box when it is left with a unit its list does not
 * have ("Invalid Quantity Unit!"). Here the list is the UQC master (a Set of upper-case codes); an empty box is
 * nobody's mistake, and while the master is not read nothing is refused.
 */
export function isListedUnit(unit, unitCodes) {
  const code = text(unit).toUpperCase();
  return !code || !unitCodes || !unitCodes.size || unitCodes.has(code);
}

// ---- SW Info and SW Statement

// the measure and unit are the whole content of these two rows: the filed Shipping Bills leave their code empty
const ROWS_WITHOUT_CODE = ['DTY/GCESS', 'CHR/SQC'];
export const infoCodeNeeded = (row) => !ROWS_WITHOUT_CODE.includes(`${text(row.swInfoField1).toUpperCase()}/${text(row.swInfoField2).toUpperCase()}`);

const chosen = (value) => (text(value) === 'Select' ? '' : text(value));

/**
 * "Statement For" of an SW statement, as iCAFFE's list has it: the statement stands on the whole Shipping Bill, on the
 * invoice of the item, or on the item itself. [value kept with the statement, name in the list].
 */
export const STATEMENT_FOR = [['SB', 'SB'], ['INVOICE', 'Invoice'], ['I', 'Item']];
/**
 * 'SB' | 'INVOICE' | 'ITEM' - a statement saved before the list had three choices is one of the item. iCAFFE's own
 * codes for the three (M = SB, N = Invoice, I = Item) are read the same way.
 */
export function statementLevelOf(statementFor) {
  const level = text(statementFor).toUpperCase();
  if (level === 'SB' || level === 'M') return 'SB';
  return level === 'N' || level.startsWith('INV') ? 'INVOICE' : 'ITEM';
}
export const isBlankStatement = (draft) => !chosen(draft?.typeCode) && !chosen(draft?.statementCode) && !text(draft?.text);

/** '' or why this statement cannot be added. */
export function statementProblem(draft, statements) {
  const type = chosen(draft?.typeCode).toUpperCase();
  const code = chosen(draft?.statementCode).toUpperCase();
  if (!type) return 'Choose the Type Code first';
  if (type === 'DEC' && !code) return 'Choose the Statement Code';
  if (!code && !text(draft.text)) return 'Give the Statement Code or the Statement Text';
  const level = statementLevelOf(draft.statementFor);
  const isSame = (row) => chosen(row.typeCode).toUpperCase() === type && chosen(row.statementCode).toUpperCase() === code && text(row.text) === text(draft.text);
  if (code && listOf(statements).some((row) => isSame(row) && statementLevelOf(row.statementFor) === level)) {
    return `Statement ${code} is already in the list`;
  }
  return '';
}

// ---- Add In Middle

/** '' or why the new item cannot go before item no `before` (serials: the item numbers of the invoice). */
export function addInMiddleProblem(before, serials) {
  if (!text(before)) return '';
  if (serials.some((serial) => Number(serial) === Number(before))) return '';
  return `Add In Middle: this invoice has no item ${before}`;
}

// ---- Item template (iCAFFE's list: scheme, RITC, description, end use and the switches), kept in Masters > Item Template

const TEMPLATE_FIELDS = ['scheme', 'ritc', 'desc', 'chkDesc', 'unit', 'rateUnit', 'endUse', 'igstPayStatus', 'rodtep', 'reward'];
const TEMPLATE_DETAILS = {
  accessory: ['accessoryStatus', 'accessoryValue', 'accessoryDesc'],
  cess: ['cessRows'],
  thirdParty: ['tpExpIec', 'tpExpBranch', 'tpExpName', 'tpExpAddress1', 'tpExpAddress2', 'tpExpCity', 'tpExpPin', 'tpExpGstnType', 'tpExpGstnId', 'tpExpValue'],
};

export function templateFromItem(item) {
  const keys = [...TEMPLATE_FIELDS, ...Object.entries(TEMPLATE_DETAILS).flatMap(([flag, fields]) => (isYes(item[flag]) ? [flag, ...fields] : []))];
  return Object.fromEntries(keys.filter((key) => item[key] !== undefined && item[key] !== null && item[key] !== '').map((key) => [key, item[key]]));
}

/** What a saved template puts in the form; anything else its text may hold is left out. */
export function fieldsFromTemplate(jsonPayload) {
  let saved;
  try {
    saved = JSON.parse(jsonPayload || '{}');
  } catch {
    return null;
  }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
  const known = new Set([...TEMPLATE_FIELDS, ...Object.keys(TEMPLATE_DETAILS), ...Object.values(TEMPLATE_DETAILS).flat()]);
  const fields = Object.fromEntries(Object.entries(saved).filter(([key]) => known.has(key)));
  return Object.keys(fields).length ? fields : null;
}

// the Shipping Bill takes 120 characters of an item's description
export const ITEM_DESCRIPTION_LENGTH = 120;
export const ARRANGED_TEXT_LENGTH = 250;

/**
 * iCAFFE's "Arrange Desc": one long text of an item is cut into what goes to customs and what does not. The first 120
 * characters are the description of the Shipping Bill; anything after them is kept for the checklist only. The lines
 * of a pasted text are joined with one space. `chkDesc` is empty when the text fits the description.
 */
export function arrangeItemDescription(typed) {
  const whole = text(typed).replace(/\s*[\r\n]+\s*/g, ' ');
  return {
    desc: whole.slice(0, ITEM_DESCRIPTION_LENGTH).trim(),
    chkDesc: whole.slice(ITEM_DESCRIPTION_LENGTH).trim(),
  };
}

/**
 * The Rate a typed Total FC gives, as iCAFFE works it back: total x per / quantity, kept whole (not rounded), so that
 * quantity x rate / per is the typed total again. Empty when there is no quantity or no total to work from.
 */
export function rateForTotal(totalFc, qty, per) {
  const total = Number(text(totalFc).replace(/,/g, ''));
  const quantity = Number(text(qty).replace(/,/g, ''));
  const perUnits = Number(text(per).replace(/,/g, '')) || 1;
  if (!(total > 0) || !(quantity > 0)) return '';
  return String((total * perUnits) / quantity);
}

/**
 * PMV typed by hand (PMV option "Manual"), as iCAFFE keeps the pair: leaving one of the two boxes fills the other when
 * that one is still empty or 0 - Total PMV = PMV per unit x qty / per, PMV per unit = Total PMV / (qty / per). A box
 * that has a figure is never changed, and without a quantity nothing is worked out. Answers the boxes to change.
 */
export function manualPmvFill(form) {
  const amount = (value) => Number(text(value).replace(/,/g, '')) || 0;
  const units = amount(form && form.qty) / (amount(form && form.per) || 1);
  if (!(units > 0)) return {};
  const perUnit = amount(form.pmv), total = amount(form.totalPmv);
  if (!(perUnit > 0) && total > 0) return { pmv: (total / units).toFixed(2) };
  if (!(total > 0) && perUnit > 0) return { totalPmv: (perUnit * units).toFixed(2) };
  return {};
}
