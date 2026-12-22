// The shipment mode a customs location stands for, as iCAFFE goes by it (Air or Sea division, ICD = Sea):
//   the Port master's category first   AIR -> AIR, SEA / ICD -> SEA, LAND / BORDER / RAILWAYS -> LAND
//   else the last character of the code   4 -> AIR (INDEL4), 1 -> SEA (INNSA1), 6 -> SEA (ICD, INTKD6), 2 -> LAND (land station)
// An ICD stays SEA on the job; only the BE file says L there (IcegateJsonBuilder). A code that says nothing (not an
// Indian location, or another last character) leaves the mode as it is.
// The same rules are in frontend/src/utils/portMode.js; keep the two alike.
import { Port } from '../../models/index.js';

const BY_CATEGORY = { AIR: 'AIR', AIRPORT: 'AIR', SEA: 'SEA', ICD: 'SEA', LAND: 'LAND', BORDER: 'LAND', RAILWAYS: 'LAND' };
const BY_LAST_CHARACTER = { 4: 'AIR', 1: 'SEA', 6: 'SEA', 2: 'LAND' };
const INDIAN_LOCATION = /^IN[A-Z0-9]{4}$/;
const MODE_CODE = { AIR: 'A', SEA: 'S', LAND: 'L' };

const upper = (value) => String(value ?? '').trim().toUpperCase();

/** AIR, SEA, LAND, or '' when the location does not tell. */
export function modeOfPort(code, category) {
  const location = upper(code);
  if (!INDIAN_LOCATION.test(location)) return '';
  return BY_CATEGORY[upper(category)] || BY_LAST_CHARACTER[location.slice(-1)] || '';
}

/** The mode of a customs location, reading its category from the Port master (by the code when not there). */
export async function modeOfLocation(code) {
  const location = upper(code);
  if (!INDIAN_LOCATION.test(location)) return '';
  let category = '';
  try {
    const port = await Port.findOne({ where: { portCode: location }, attributes: ['category'], raw: true });
    category = port ? port.category : '';
  } catch {
    // the master can not be read: the code alone decides
  }
  return modeOfPort(location, category);
}

/**
 * Puts the shipment mode of a job to what its customs location says, before the job is checked, numbered and
 * written, so the job number series and the saved mode always match the location. Returns the mode set, or ''.
 * Export: customsPortCode; import: portCode (autoField_2), whose mode code is also kept in autoField_52.
 */
export async function alignModeWithLocation(payload, side) {
  if (!payload) return '';
  const code = side === 'IMPORT' ? payload.portCode || payload.autoField_2 : payload.customsPortCode;
  const mode = await modeOfLocation(code);
  if (!mode) return '';
  payload.shipmentMode = mode;
  if (side === 'IMPORT' && payload.autoField_52 !== undefined) payload.autoField_52 = MODE_CODE[mode];
  return mode;
}
