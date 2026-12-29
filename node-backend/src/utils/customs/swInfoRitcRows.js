// The SW Info row some RITCs carry besides the rows of every item.
//
// iCAFFE keeps these in its "Info Qualifier master": when an item's RITC is one of them, the row is put on the item
// with a starting code, and the operator changes the code to the one that fits the goods. All 14,493 RITCs of the
// Tariff master were looked up there on 24-Dec-2026; these 22 are the ones that have a row.
// The same list as the screen's (frontend/src/utils/swInfoRitcRows.js); a test keeps the two alike.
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

/** The row an item of this RITC carries: { type, qualifier, code }, or null for any other RITC. */
export function ritcInfoRowOf(ritc) {
  const row = RITC_ROWS[String(ritc ?? '').replace(/\D/g, '')];
  return row ? { type: row[0], qualifier: row[1], code: row[2] } : null;
}

/** Every RITC that carries a row, with the row: { ritc: [type, qualifier, code] }. */
export const ritcInfoRows = () => ({ ...RITC_ROWS });
