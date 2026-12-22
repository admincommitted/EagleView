// The shipment mode a customs location stands for, as iCAFFE goes by it (Air or Sea division, ICD = Sea):
//   the Port master's category first   AIR -> AIR, SEA / ICD -> SEA, LAND / BORDER / RAILWAYS -> LAND
//   else the last character of the code   4 -> AIR (INDEL4), 1 -> SEA (INNSA1), 6 -> SEA (ICD, INTKD6), 2 -> LAND (land station)
// The job screens set the mode from the location and lock it; the server does the same before saving
// (node-backend/src/utils/customs/portMode.js - keep the two alike).
const BY_CATEGORY = { AIR: 'AIR', AIRPORT: 'AIR', SEA: 'SEA', ICD: 'SEA', LAND: 'LAND', BORDER: 'LAND', RAILWAYS: 'LAND' };
const BY_LAST_CHARACTER = { 4: 'AIR', 1: 'SEA', 6: 'SEA', 2: 'LAND' };
const INDIAN_LOCATION = /^IN[A-Z0-9]{4}$/;

const upper = (value) => String(value ?? '').trim().toUpperCase();

/** AIR, SEA, LAND, or '' when the location does not tell. */
export function modeOfPort(code, category) {
  const location = upper(code);
  if (!INDIAN_LOCATION.test(location)) return '';
  return BY_CATEGORY[upper(category)] || BY_LAST_CHARACTER[location.slice(-1)] || '';
}

/** The mode of a location picked from a port list ({ portCode, category } rows). */
export const modeOfLocationIn = (ports, code) => {
  const location = upper(code);
  const port = (ports || []).find((row) => upper(row.portCode) === location);
  return modeOfPort(location, port ? port.rawCategory ?? port.category : '');
};

/** The mode options of a job: AIR and SEA, LAND only when the location is a land station or the job has it. */
export const shipmentModeOptions = (current, locationMode) => ['AIR', 'SEA', ...(current === 'LAND' || locationMode === 'LAND' ? ['LAND'] : [])];
