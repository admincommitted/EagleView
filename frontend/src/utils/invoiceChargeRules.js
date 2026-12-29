// Invoice tab: two rules of iCAFFE's invoice form that decide what the Shipping Bill says.
//
// 1. A charge has a currency. iCAFFE puts the invoice currency in the currency box of a charge as soon as the box is
//    entered, and will not save a charge that has a rate or an amount but no currency. Here an empty currency box
//    already reads as the invoice currency when the FOB is worked out; the same currency is now written on the
//    invoice, so the file never carries an amount with no currency beside it.
// 2. The nature of payment is chosen by the operator (iCAFFE: "Enter Payment Of Nature."). It is not guessed.

const text = (value) => String(value ?? '').trim();
const number = (value) => parseFloat(text(value).replace(/,/g, '')) || 0;

/** The charges of the invoice form: the names of their rate, currency and amount boxes begin with these. */
export const INVOICE_CHARGES = ['freight', 'insurance', 'packing', 'discount', 'other', 'commission'];

/** Is the charge used: a rate or an amount more than 0? */
export const isChargeUsed = (form, charge) => number(form?.[`${charge}Rate`]) > 0 || number(form?.[`${charge}Amount`]) > 0;

/** The invoice with the invoice currency on every used charge whose currency box was left empty. */
export function withChargeCurrencies(form) {
  const currency = text(form?.currency).toUpperCase();
  if (!currency) return form;
  const filled = {};
  INVOICE_CHARGES.forEach((charge) => {
    if (isChargeUsed(form, charge) && !text(form[`${charge}Curr`])) filled[`${charge}Curr`] = currency;
  });
  return Object.keys(filled).length ? { ...form, ...filled } : form;
}

export const PAYMENT_NATURE_CODES = ['DP', 'AP', 'LC', 'DA', 'NA'];

/** '' or what is wrong with the nature of payment of an invoice. */
export function paymentNatureProblem(nature) {
  const code = text(nature).slice(0, 2).toUpperCase();
  if (!code) return 'Payment Nature is mandatory - choose DP, DA, AP, LC or NA';
  return PAYMENT_NATURE_CODES.includes(code) ? '' : 'Payment nature must be DP, AP, LC, DA or NA';
}
