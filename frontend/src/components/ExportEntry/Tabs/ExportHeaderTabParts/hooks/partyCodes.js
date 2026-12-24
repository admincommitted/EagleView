import { branchRegistration } from '@/utils/partyBranch';

// Party master values -> SB codes. Merchant / Manufacturer: Manufacturer [F], Merchant [M], Merchant Exporter Courier [C],
// Manufacturer Exporter Courier [D]. Class: Private [P], Government [G], Warehouse Shipping Bill [W].
export function partyMerc(value) {
  const text = String(value || '').toUpperCase();
  if (!text) return '';
  if (/COURIER/.test(text)) return /MANUF/.test(text) ? 'D' : 'C';
  if (/\[D\]$/.test(text) || text === 'D') return 'D';
  if (/\[C\]$/.test(text) || text === 'C') return 'C';
  if (/MANUF/.test(text) || text === 'F') return 'F';
  if (/MERCH/.test(text) || text === 'M' || text === 'R') return 'M';
  return '';
}

export function partyClass(value) {
  const text = String(value || '').toUpperCase();
  if (!text) return '';
  if (/WAREHOUSE|\[W\]/.test(text) || text === 'W') return 'W';
  if (/^GOV/.test(text) || text === 'G') return 'G';
  if (/^PRIV/.test(text) || text === 'P') return 'P';
  return '';
}

export const normalized = (value) => String(value || '').trim().toUpperCase();

// ICEGATE's letter -> the GSTN Type of the export header. TIN has no place there.
const GSTN_TYPE_OF_CODE = { G: 'GSTIN', P: 'PAN', A: 'AADHAAR', I: 'PASSPORT', V: 'VAT', C: 'CST', S: 'STR', O: 'GST GOVERNMENT', D: 'GST DIPLOMAT' };

/** GSTIN No and GSTN Type of the exporter's branch: always the two together (ICEGATE rejects a PAN sent as GSTIN). */
export function gstnFieldsOf(branch, party) {
  const { number, code } = branchRegistration(branch, party);
  return { shipperGstin: number, shipperGstinType: GSTN_TYPE_OF_CODE[code] || 'GSTIN' };
}
