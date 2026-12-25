// The SW Info row some RITCs carry besides the rows of every item.
//
// iCAFFE keeps these in its "Info Qualifier master": when an item's RITC is one of them, the row is put on the item
// with a starting code, and the operator changes the code to the one that fits the goods. All 14,493 RITCs of the
// Tariff master were looked up there on 24-Dec-2026; these 22 are the ones that have a row.
const RITC_ROWS = {
  // Ayush medicines: which system of medicine the formulation belongs to
  30039011: ['CTG', 'AAF', 'AVDN001'],
  30039012: ['CTG', 'AUF', 'UNNN001'],
  30039013: ['CTG', 'ASF', 'SDHN001'],
  30039014: ['CTG', 'AHF', 'HMPN001'],
  30049011: ['CTG', 'AAF', 'AVDM001'],
  30049012: ['CTG', 'AUF', 'UNNM001'],
  30049013: ['CTG', 'ASF', 'SDHM001'],
  30049014: ['CTG', 'AHF', 'HMPM001'],
  // medicinal plants: the botanical name of the plant, by the part exported
  12119019: ['PNM', 'MPX', 'MPS1348'],
  12119029: ['PNM', 'MPX', 'MPL1348'],
  12119039: ['PNM', 'MPX', 'MPB1348'],
  12119049: ['PNM', 'MPX', 'MPR1348'],
  12119059: ['PNM', 'MPX', 'MPW1348'],
  12119090: ['PNM', 'MPX', 'MPO1348'],
  // machinery of headings 8414 and 8419: the special material it is made of
  84141010: ['CHR', 'SMC', 'SMC999'],
  84195011: ['CHR', 'SMC', 'SMC999'],
  84195012: ['CHR', 'SMC', 'SMC999'],
  84195013: ['CHR', 'SMC', 'SMC999'],
  84195019: ['CHR', 'SMC', 'SMC999'],
  84198912: ['CHR', 'SMC', 'SMC999'],
  84198914: ['CHR', 'SMC', 'SMC999'],
  84198916: ['CHR', 'SMC', 'SMC999'],
};

const digitsOf = (value) => String(value ?? '').replace(/\D/g, '');

/** The row this RITC carries: { type, qualifier, code, kind: "CTG/AAF" }, or null for any other RITC. */
export function ritcInfoRowOf(ritc) {
  const row = RITC_ROWS[digitsOf(ritc)];
  return row ? { type: row[0], qualifier: row[1], code: row[2], kind: `${row[0]}/${row[1]}` } : null;
}

/** Every RITC that carries a row, with the row: { ritc: [type, qualifier, code] }. */
export const ritcInfoRows = () => ({ ...RITC_ROWS });

/**
 * The codes the row of this RITC can take, as [[code, name]], out of the lists file (swRitcCodeLists.json): the
 * formulations of an Ayush medicine RITC, or the medicinal plants - one list of names for every part of the plant,
 * the code being the three letters of the RITC's part (MPS seed, MPL leaf ...) and the plant's number.
 * [] for a RITC without a row, and for the machinery RITCs, whose few codes are in swCodes.js.
 */
export function ritcCodesFrom(file, ritc) {
  const code = digitsOf(ritc);
  const row = ritcInfoRowOf(code);
  if (!file || !row) return [];
  if (file.ritc && file.ritc[code]) return file.ritc[code];
  if (row.kind !== 'PNM/MPX') return [];
  const part = row.code.slice(0, 3);
  return (file.plants || []).map(([number, name]) => [`${part}${number}`, name]);
}

/** Does the row of this RITC have a long code list in the lists file? */
export const hasLongCodeList = (ritc) => ['CTG', 'PNM'].includes(ritcInfoRowOf(ritc)?.type);

