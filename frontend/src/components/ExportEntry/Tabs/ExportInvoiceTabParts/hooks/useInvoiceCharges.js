import { useEffect } from 'react';
import { toNotation } from '@/utils/cbicExchange';
import { amountFromPercent, chargeRate, contractOf, invoiceFobInr, invoiceRate } from '@/utils/exportFob';
import { currencyByCode } from '@/utils/nameAndCode';
import { FREIGHT_CONTRACTS, INSURANCE_CONTRACTS } from '../invoiceRules';

const PERCENT_CHARGES = ['packing', 'discount', 'other'];

/**
 * Charges and FOB (the rule itself is in utils/exportFob.js). A rate % gives the amount in the charge's own currency.
 * Commission on CIF is a % of the invoice value, on FOB a % of the FOB; it is never taken out of the FOB. Charges the
 * nature of contract does not have are cleared.
 */
function chargeUpdates(formData, natureOfContract, currencies) {
  const updates = {};
  const latest = (key) => (updates[key] !== undefined ? updates[key] : formData[key]);
  const amountFromRate = (charge, base) => {
    const percent = String(formData[`${charge}Rate`] ?? '').trim();
    if (percent === '' || isNaN(parseFloat(percent))) return;
    const currency = formData[`${charge}Curr`] || formData.currency;
    const amount = amountFromPercent(formData, percent, currency, currencies, base).toFixed(2);
    if (amount !== String(formData[`${charge}Amount`] || '')) updates[`${charge}Amount`] = amount;
    if (!formData[`${charge}Curr`] && formData.currency) updates[`${charge}Curr`] = formData.currency;
  };
  const clearCharge = (charge) => ['Rate', 'Amount', 'Curr'].forEach((part) => { if (formData[charge + part]) updates[charge + part] = ''; });

  if (FREIGHT_CONTRACTS.includes(natureOfContract)) amountFromRate('freight');
  else clearCharge('freight');
  if (INSURANCE_CONTRACTS.includes(natureOfContract)) amountFromRate('insurance');
  else clearCharge('insurance');
  PERCENT_CHARGES.forEach((charge) => amountFromRate(charge));

  const fob = invoiceFobInr({ ...formData, ...updates, contractType: natureOfContract }, currencies);
  const fobText = fob === null ? '' : fob.toFixed(2);
  if (fobText !== String(formData.invFobInr || '')) updates.invFobInr = fobText;

  const fobFc = fob !== null && invoiceRate(formData) ? fob / invoiceRate(formData) : null;
  amountFromRate('commission', latest('commType') === 'FOB' && fobFc !== null ? fobFc : undefined);
  return updates;
}

/**
 * An invoice that did not go through the form (copied from another job, read from a sheet) with its amounts, FOB and
 * commission worked out the way the form does it for a typed one.
 */
export function withChargesWorkedOut(invoice, currencies) {
  const contract = contractOf(invoice);
  let worked = invoice;
  for (let pass = 0; pass < 4; pass += 1) {
    const updates = chargeUpdates(worked, contract, currencies);
    if (!Object.keys(updates).length) break;
    worked = { ...worked, ...updates };
  }
  return worked;
}

/**
 * The rate of the Currency master as it is today, which a newly typed invoice would get; a Non-std rate and a
 * currency the master does not have are left as they came.
 */
export function withMasterRate(invoice, currencies) {
  if (invoice.nonStandardCurr === 'Y') return invoice;
  const master = currencyByCode(currencies, String(invoice.currency || '').toUpperCase());
  if (!master) return invoice;
  const notation = toNotation(master.currencyCode, master.exportRate);
  return { ...invoice, exchRate: notation.rate, exchangeRate: notation.rate, unitInRs: notation.unitInRs };
}

/** An invoice that came from outside the form, as the form would have left it: today's rate, charges and FOB. */
export function invoiceAsTyped(invoice, currencies) {
  const worked = withChargesWorkedOut(withMasterRate(invoice, currencies), currencies);
  return { ...worked, exchangeRate: worked.exchRate };
}

export default function useInvoiceCharges({ formData, setFormData, natureOfContract, currencies }) {
  useEffect(() => {
    const updates = chargeUpdates(formData, natureOfContract, currencies);
    if (Object.keys(updates).length > 0) setFormData((previous) => ({ ...previous, ...updates }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.value, formData.exchRate, formData.unitInRs, formData.currency, formData.freightRate, formData.insuranceRate, formData.packingRate, formData.discountRate, formData.otherRate, formData.commissionRate,
    formData.freightAmount, formData.insuranceAmount, formData.commissionAmount, formData.discountAmount, formData.otherAmount, formData.packingAmount, formData.commType,
    formData.freightCurr, formData.insuranceCurr, formData.commissionCurr, formData.discountCurr, formData.otherCurr, formData.packingCurr, natureOfContract, currencies.length]);

  return { rateOf: (currency) => chargeRate(formData, currency, currencies) || 0 };
}
