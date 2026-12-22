// iCAFFE's item SAVE checks (ImpItem.js): brand, model, end use and country of origin on every item, and for goods
// FSSAI clears (from the Agencywise CTH master) also the manufacturer (name and address), source country and transit country.
// An ex-bond item is the warehouse BE's own and is not checked here.

const filled = (value) => String(value ?? '').trim() !== '';

const PARTICULARS = [
  ['brandName', 'Please enter Brand (N.A. when none)'],
  ['model', 'Please enter Model (N.A. when none)'],
  ['endUse', 'Please enter End Use (e.g. GNX200)'],
];

const FSSAI_PARTICULARS = [
  ['manufacturer', 'Manufacturer Name is mandatory for FSSAI'],
  ['itemManufacturerAddress1', 'Manufacturer Address is mandatory for FSSAI'],
  ['itemManufacturerCity', 'Manufacturer City is mandatory for FSSAI'],
  ['itemManufacturerCountry', 'Manufacturer Country is mandatory for FSSAI'],
  ['sourceCountry', 'Source Country is mandatory for FSSAI'],
  ['transitCountry', 'Transit Country is mandatory for FSSAI'],
];

export const isFssaiAgency = (agencies) => Array.isArray(agencies) && agencies.some((agency) => /FSSAI/i.test(String(agency)));

// the first thing missing, or '' when the item may be saved
export function itemParticularsProblem(fields, { headerOrigin = '', fssai = false } = {}) {
  const missing = PARTICULARS.find(([name]) => !filled(fields[name]));
  if (missing) return missing[1];
  if (!filled(fields.countryOfOrigin) && !filled(headerOrigin)) return 'Please enter Country of Origin (on the item or the Job Header)';
  const country = String(fields.itemManufacturerCountry || '').trim();
  if (country && !/^[A-Za-z]{2}$/.test(country)) return 'Manufacturer Country must be a 2-letter code (e.g. CN)';
  if (fssai) {
    const fssaiMissing = FSSAI_PARTICULARS.find(([name]) => !filled(fields[name]));
    if (fssaiMissing) return fssaiMissing[1];
  }
  return '';
}
