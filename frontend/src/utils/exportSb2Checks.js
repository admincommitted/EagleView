// What iCAFFE checks before it saves the SB2 tab, for the SB2 Details boxes of the SB Header:
//   - Total Packages given -> the package Unit is needed, and it has to be a package code (PKG, BOX, CTN ...)
//   - Gross and Net Wt. given -> the weight Unit is needed, and it has to be a unit code (UQC)
//   - a MAWB / MBL or HAWB / HBL number and its date go together: neither is kept without the other
// These boxes are office record and checklist, not part of the Shipping Bill file, so nothing else catches them later.
// No imports from the app (no "@" alias): the node checks read this file too.
import { PACKAGE_CODES } from './packageCodes.js';

const text = (value) => String(value ?? '').trim();
const number = (value) => Number(text(value).replace(/,/g, '')) || 0;

// the names the two transport documents go by on the screen, per shipment mode
const DOCUMENT_NAMES = {
  AIR: { master: 'MAWB', house: 'HAWB' },
  SEA: { master: 'MBL', house: 'HBL' },
};

function numberAndDate(job, numberKey, dateKey, name, problems) {
  const no = text(job[numberKey]);
  const date = text(job[dateKey]);
  if (!no && date) problems.push(`${name} Date is given: enter the ${name} No (SB2 Details)`);
  if (no && !date) problems.push(`${name} No is given: enter the ${name} Date with it (SB2 Details)`);
}

/**
 * The SB2 Details problems that stop a save, in screen order (an empty list when all is well).
 * `uqcCodes` is the unit master as a Set of codes; without it (the list could not be read) a typed weight unit is
 * taken as it is.
 */
export function sb2Problems(job, { uqcCodes } = {}) {
  const problems = [];
  if (!job) return problems;

  const packageUnit = text(job.pkgsUnit).toUpperCase();
  if (!packageUnit && number(job.autoField_14) !== 0)
    problems.push('Total Packages are given: enter their Unit - PKG, BOX, CTN ... (SB2 Details)');
  if (packageUnit && !PACKAGE_CODES.some(([code]) => code === packageUnit))
    problems.push(`Package Unit "${packageUnit}" is not a package code - pick one from the list (SB2 Details)`);

  const weightUnit = text(job.grWtUnit).toUpperCase();
  if (!weightUnit && number(job.autoField_18) > 0 && number(job.autoField_19) > 0)
    problems.push('Gross Wt. and Net Wt. are given: enter the weight Unit - KGS, MTS ... (SB2 Details)');
  if (weightUnit && uqcCodes && uqcCodes.size && !uqcCodes.has(weightUnit))
    problems.push(`Weight Unit "${weightUnit}" is not a unit code - pick one from the list (SB2 Details)`);

  const names = DOCUMENT_NAMES[text(job.shipmentMode).toUpperCase()];
  if (names) {
    numberAndDate(job, 'autoField_22', 'autoField_23', names.master, problems);
    numberAndDate(job, 'autoField_24', 'autoField_25', names.house, problems);
  }
  return problems;
}

/** "Net Wt. is greater than Gross Wt." while the two are being typed, as iCAFFE says it; empty when they are fine. */
export function netWeightProblem(job) {
  const net = number(job && job.autoField_19);
  return net > 0 && net > number(job && job.autoField_18) ? 'Net Wt. is greater than Gross Wt.' : '';
}
