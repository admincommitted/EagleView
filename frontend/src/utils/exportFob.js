// Export FOB in one place, also for a job read from a file / Excel / AI PDF that never had the invoice open.
//
// Rule (same as the Invoices tab form): FOB (INR) = invoice value x rate - freight (CIF / CF) - insurance (CIF / CI),
// each charge converted with the rate of its own currency (blank currency = the invoice currency, INR = 1, other
// currencies = Currency master export rate). An item gets its share of the invoice FOB in proportion to its value.
// Commission, discount and other deductions are shown and sent to ICEGATE but not taken out of
// FOB - iCAFFE does not take them out (job 16518: commission USD 223 -> FOB Rs 21,14,825.00 = value - freight;
// job 38962: other deduction EUR 740 -> FOB = invoice value).
import { perUnit, normCur } from './cbicExchange';

const num = (v) => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(x) ? x : 0; };
const pick = (o, ...keys) => { for (const k of keys) { const v = o && o[k]; if (v !== undefined && v !== null && String(v).trim() !== '') return v; } return ''; };

export const contractOf = (inv) => {
  const c = String(pick(inv, 'contractType', 'natureOfContract', 'incoterm') || 'FOB').trim().toUpperCase().replace(/\s+/g, '');
  if (c === 'C&F' || c === 'CFR' || c === 'CNF') return 'CF';
  return c;
};

// rupees for one unit of the invoice currency
export const invoiceRate = (inv) => perUnit(inv && inv.currency, inv && (inv.exchRate || inv.exchangeRate), inv && inv.unitInRs);

// the charges taken out of the invoice value, as [amount, currency]
const chargesOf = (inv) => {
  const c = contractOf(inv);
  const list = [];
  if (c === 'CIF' || c === 'CF') list.push([pick(inv, 'freightAmount', 'freightAmt'), pick(inv, 'freightCurr', 'freightCurrency')]);
  if (c === 'CIF' || c === 'CI') list.push([pick(inv, 'insuranceAmount', 'insAmt'), pick(inv, 'insuranceCurr', 'insuranceCurrency')]);
  return list.filter(([a]) => num(a) !== 0);
};

// rate of a charge currency; null when the currency is not the invoice's / INR and the master has no rate (yet)
const chargeRate = (inv, cur, currencies) => {
  const c = normCur(cur);
  if (!c || c === normCur(inv && inv.currency)) return invoiceRate(inv);
  if (c === 'INR') return 1;
  const m = (currencies || []).find((x) => normCur(x.currencyCode || x.code) === c);
  const r = m ? num(m.exportRate) : 0;
  return r > 0 ? r : null;
};

// invoice FOB in INR (number), or null when it cannot be worked out yet
export const invoiceFobInr = (inv, currencies) => {
  const value = num(pick(inv, 'value', 'invoiceValue'));
  const ex = invoiceRate(inv);
  if (!value || !ex) return null;
  let fob = value * ex;
  for (const [amt, cur] of chargesOf(inv)) {
    const r = chargeRate(inv, cur, currencies);
    if (r === null) return null;
    fob -= num(amt) * r;
  }
  return Math.round(fob * 100) / 100;
};

// item value in the invoice currency
export const itemValueFc = (it) => num(it && (it.totalFc || it.total)) || (num(it && it.qty) * num(it && (it.rate ?? it.price)) / (num(it && it.per) || 1));

// item FOB (INR) as text, from its invoice; null when it cannot be worked out
export const itemFobFromInvoice = (it, inv) => {
  const ex = invoiceRate(inv);
  const tot = itemValueFc(it);
  if (!ex || !tot) return null;
  const v = num(pick(inv, 'value', 'invoiceValue')), f = num(inv && inv.invFobInr);
  const share = v > 0 && f > 0 ? Math.min(1, f / (v * ex)) : 1;
  return (tot * ex * share).toFixed(2);
};

// ----- IGST of an export item (11-Dec-2026) -----
// The invoice says what the IGST is worked out on ("IGST Based On" on the Invoices tab): CIF = the item's value as
// invoiced, FOB = the item's FOB, MANUAL = the operator types the taxable value. Until now the choice was only
// saved: the taxable value was always the FOB, and it stayed as it was when the quantity or the rate changed later.
// An invoice without the choice is taken as CIF, the choice the invoice form starts with.
export const paysIgst = (status) => /\(P\)|^P$/i.test(String(status || '').trim());

export const igstBasisOf = (inv) => {
  const basis = String((inv && inv.igstBasedOn) || '').trim().toUpperCase();
  return basis === 'FOB' || basis === 'MANUAL' ? basis : 'CIF';
};

// taxable value of the item in INR by the invoice's choice; null when it is not worked out here (MANUAL, or the
// item / the exchange rate is not there yet). itemFob: the item FOB to use instead of the one kept on the item.
export const itemIgstTaxable = (it, inv, itemFob) => {
  const basis = igstBasisOf(inv);
  if (basis === 'MANUAL') return null;
  const ex = invoiceRate(inv);
  const tot = itemValueFc(it);
  if (!ex || !tot) return null;
  const value = basis === 'FOB' ? num(itemFob ?? (it && it.itemFob)) : tot * ex;
  return value > 0 ? Math.round(value * 100) / 100 : null;
};

// the item with its taxable value and IGST amount in line with its quantity, rate and invoice. It comes back as it
// is (the same object) when it pays no IGST, when the taxable value is typed (MANUAL) or when nothing changes.
export const withItemIgst = (it, inv) => {
  if (!it || !inv || !paysIgst(it.igstPayStatus || it.igstPaymentStatus)) return it;
  const taxable = itemIgstTaxable(it, inv);
  if (taxable === null) return it;
  const rate = num(it.igstRate);
  const igstAmt = rate > 0 ? (Math.round(taxable * rate) / 100).toFixed(2) : it.igstAmt;
  if (num(it.taxableValue) === taxable && num(it.igstAmt) === num(igstAmt)) return it;
  return { ...it, taxableValue: taxable.toFixed(2), igstAmt };
};

// invoice FOB in the invoice currency (for the checklist)
export const invoiceFobFc = (inv) => { const ex = invoiceRate(inv), f = num(inv && inv.invFobInr); return ex && f ? (f / ex).toFixed(2) : ''; };
