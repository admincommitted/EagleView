// The rules each accounting master checks on Save, the way the iCAFFE screens check them (their own slips left out).
import { refuse } from './masterRow.js';

const GST_HEADS = [
  'sgstInLedgerId',
  'cgstInLedgerId',
  'igstInLedgerId',
  'sgstLedgerId',
  'cgstLedgerId',
  'igstLedgerId',
];
const isBlank = (value) => value === null || value === undefined || value === '';

/** GST Charges: a reimbursable charge carries no GST; a switched-off charge is not offered anywhere. */
export function gstChargeRules(row) {
  if (row.chargeType === 'Reimbursable') {
    for (const head of GST_HEADS) row[head] = null;
    row.gstRate = 0;
  } else if (Number(row.gstRate) < 0) {
    throw refuse('GST Rate % cannot be less than zero');
  }
  row.isActive = row.disabled ? 0 : 1;
}

export function chargeRuleRules(row) {
  if (!(Number(row.rate) > 0)) throw refuse('Rate must be more than zero');
  if (
    !isBlank(row.minAmount) &&
    !isBlank(row.maxAmount) &&
    Number(row.maxAmount) &&
    Number(row.minAmount) > Number(row.maxAmount)
  ) {
    throw refuse('Minimum cannot be more than Maximum');
  }
}

/** TDS Party: a rate is a must; each lower-rate certificate needs its limits in order, both dates, and a section only once. */
export function tdsPartyRules(row) {
  if (!Number(row.rate)) throw refuse('TDS Rate cannot be zero');
  const seen = new Set();
  (row.certificates || []).forEach((certificate, index) => {
    const at = 'Certificate row ' + (index + 1) + ': ';
    if (!isBlank(certificate.upperLimit) && Number(certificate.invoiceLimit) > Number(certificate.upperLimit)) {
      throw refuse(at + 'Invoice Limit cannot be more than Upper Limit');
    }
    if (certificate.effectFrom > certificate.effectTo) throw refuse(at + 'Effect From cannot be after Effect To');
    const section = String(certificate.tdsNatureId ?? '');
    if (seen.has(section)) throw refuse(at + 'this TDS Section is already in the list');
    seen.add(section);
  });
}

export function awbChargeRules(row) {
  row.isActive = row.disabled ? 0 : 1;
}
