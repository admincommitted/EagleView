// Export FOB in one place, also for a job read from a file / Excel / AI PDF that never had the invoice open.
//
// Rule, checked against 383 export invoices of iCAFFE (22-Dec-2026):
//   FOB (INR) = invoice value x rate - freight (CIF / CF) - insurance (CIF / CI) - discount - other deductions + packing
// each charge converted with the rate of its own currency (blank currency = the invoice currency, INR = 1, other
// currencies = Currency master export rate). Commission is shown and sent to ICEGATE but never taken out of FOB
// (iCAFFE job 16518: commission USD 223, FOB Rs 21,14,825.00 = value - freight).
// An item gets its share of the invoice FOB in proportion to its value; with packing the FOB is more than the value
// (job 32721: item USD 9,043.20, packing USD 4,176, item FOB USD 13,219.20).
import { perUnit, normCur } from './cbicExchange.js';

const num = (v) => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(x) ? x : 0; };
const pick = (o, ...keys) => { for (const k of keys) { const v = o && o[k]; if (v !== undefined && v !== null && String(v).trim() !== '') return v; } return ''; };

// ICEGATE (and iCAFFE) know four natures of contract only. The other Incoterms go to the one that has the same charges
// inside the price: EXW / FCA / FAS none, CPT the freight, CIP freight and insurance. The delivered terms (DAP, DPU,
// DAT, DDP) carry the freight, and the insurance too when the invoice gives one.
const CONTRACT_OF_TERM = [
  [/^(EXW|EXWORKS?|FCA|FAS|FOB|FOR)/, 'FOB'], [/^(CIF|CIP|CANDFANDI)/, 'CIF'], [/^(CFR|CNF|CPT|CANDF|CF)/, 'CF'], [/^(CI$|CANDI)/, 'CI'],
];
const DELIVERED_TERM = /^(DAP|DPU|DAT|DDP|DDU)/;

/** CIF / CF / CI / FOB of any Incoterm ("C&F", "C.I.F. DUBAI", "EXW", "DAP" ...). A term not known comes back as typed. */
export const contractFromTerms = (terms, { insured = false } = {}) => {
  const typed = String(terms || '').trim().toUpperCase();
  const plain = typed.replace(/&/g, 'AND').replace(/[^A-Z]/g, '');
  if (!plain) return 'FOB';
  if (DELIVERED_TERM.test(plain)) return insured ? 'CIF' : 'CF';
  const known = CONTRACT_OF_TERM.find(([pattern]) => pattern.test(plain));
  return known ? known[1] : typed;
};

// What a commission % is taken of. On an invoice that carries freight iCAFFE takes it of the invoice value - jobs
// 33401, 33403, 33406, 33409 and 33411 of 28-Dec-2026, all CIF: 5.3% of USD 4,035.52 = 213.88, where the FOB
// (2,412.43) would have given 127.86. On a FOB invoice it is the FOB, as before.
export const commissionBasisFor = (contract) => (['CIF', 'CF', 'CI'].includes(String(contract ?? '').trim().toUpperCase()) ? 'CIF' : 'FOB');

export const contractOf = (inv) => contractFromTerms(pick(inv, 'contractType', 'natureOfContract', 'incoterm'), {
  insured: num(pick(inv, 'insuranceAmount', 'insAmt')) > 0 || num(inv && inv.insuranceRate) > 0,
});

// rupees for one unit of the invoice currency
export const invoiceRate = (inv) => perUnit(inv && inv.currency, inv && (inv.exchRate || inv.exchangeRate), inv && inv.unitInRs);

const packingOf = (inv) => [pick(inv, 'packingAmount'), pick(inv, 'packingCurr')];

// the charges between the invoice value and the FOB, as [amount, currency, sign]
const chargesOf = (inv) => {
  const c = contractOf(inv);
  const list = [];
  if (c === 'CIF' || c === 'CF') list.push([pick(inv, 'freightAmount', 'freightAmt'), pick(inv, 'freightCurr', 'freightCurrency'), -1]);
  if (c === 'CIF' || c === 'CI') list.push([pick(inv, 'insuranceAmount', 'insAmt'), pick(inv, 'insuranceCurr', 'insuranceCurrency'), -1]);
  list.push([pick(inv, 'discountAmount'), pick(inv, 'discountCurr'), -1]);
  list.push([pick(inv, 'otherAmount', 'otherDeductionsAmount'), pick(inv, 'otherCurr', 'otherDeductionsCurr'), -1]);
  list.push([...packingOf(inv), 1]);
  return list.filter(([a]) => num(a) !== 0);
};

// rate of a charge currency; null when the currency is not the invoice's / INR and the master has no rate (yet)
export const chargeRate = (inv, cur, currencies) => {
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
  for (const [amt, cur, sign] of chargesOf(inv)) {
    const r = chargeRate(inv, cur, currencies);
    if (r === null) return null;
    fob += sign * num(amt) * r;
  }
  return Math.round(fob * 100) / 100;
};

// The invoice value as iCAFFE and Logi-Sys print it: what the buyer pays. The box "Invoice Value" of the Invoices tab
// holds the value of the goods; the packing is added to it and the discount and other deductions are taken off
// (Logi-Sys, 27-Dec-2026: goods 1028.20, packing 82, other deduction 205, discount 10 -> invoice value 895.20; iCAFFE
// job 33300: goods 974.52, packing 82, other deduction 205 -> Inv. Val 851.52). Commission changes nothing, and freight
// and insurance stay inside it. In the invoice currency; null when there is no value, or a charge is in a currency
// whose rate is not known here - the caller then shows the box as typed.
export const invoicePayableFc = (inv, currencies) => {
  const value = num(pick(inv, 'value', 'invoiceValue'));
  if (!value) return null;
  const adjustments = [
    [pick(inv, 'discountAmount'), pick(inv, 'discountCurr'), -1],
    [pick(inv, 'otherAmount', 'otherDeductionsAmount'), pick(inv, 'otherCurr', 'otherDeductionsCurr'), -1],
    [...packingOf(inv), 1],
  ].filter(([amount]) => num(amount) !== 0);
  if (!adjustments.length) return value;
  const own = invoiceRate(inv);
  let payable = value;
  for (const [amount, currency, sign] of adjustments) {
    const rate = chargeRate(inv, currency, currencies);
    if (!own || rate === null) return null;
    payable += sign * num(amount) * rate / own;
  }
  return Math.round(payable * 100) / 100;
};

// amount of a charge given as a % of the invoice value (or of `base`, in the invoice currency), in the charge's own
// currency: 1% of USD 1,000 with the charge in INR is 10 x the rate, as iCAFFE does for freight and insurance
export const amountFromPercent = (inv, percent, cur, currencies, base) => {
  const amount = num(base ?? pick(inv, 'value', 'invoiceValue')) * num(percent) / 100;
  const own = invoiceRate(inv), other = chargeRate(inv, cur, currencies);
  return own > 0 && other > 0 ? amount * own / other : amount;
};

// item value in the invoice currency: qty x rate / per in full (the total box is rounded to 2 decimals, which moves
// the rupee figures); a total that is not qty x rate (an invoice rounded by the exporter) is taken as it is
export const itemValueFc = (it) => {
  const total = num(it && (it.totalFc || it.total));
  const worked = num(it && it.qty) * num(it && (it.rate ?? it.price)) / (num(it && it.per) || 1);
  return total && Math.abs(total - worked) > 0.0051 ? total : worked || total;
};

// the part of the invoice value that is FOB (more than 1 when packing is added); 1 when the FOB is not known yet
const fobShareOf = (inv) => {
  const value = num(pick(inv, 'value', 'invoiceValue')) * invoiceRate(inv), fob = num(inv && inv.invFobInr);
  return value > 0 && fob > 0 ? fob / value : 1;
};

// item FOB (INR) as text, from its invoice; null when it cannot be worked out
export const itemFobFromInvoice = (it, inv) => {
  const ex = invoiceRate(inv);
  const tot = itemValueFc(it);
  if (!ex || !tot) return null;
  return (tot * ex * fobShareOf(inv)).toFixed(2);
};

// ----- PMV of an export item -----
// Rule, checked against iCAFFE's own PMV calculation on 1,093 items of 504 air jobs (22-Dec-2026):
//   total PMV = item FOB without the packing x PMV %,  PMV per unit = total PMV / quantity x "Per" of the rate
// (rate per 100 -> PMV per 100). iCAFFE takes the packing off as a bare number (USD 116 as Rs 116); that is not copied.
// the PMV % of an item that comes without a PMV, iCAFFE's own default; without it the SB would file the bare FOB as PMV
export const DEFAULT_PMV_PERCENT = '110';

const toPaisa = (amount) => Math.round(amount * 100 + 1e-6) / 100;

// The part of the invoice value the PMV % works on: the value less freight, insurance, discount and other deductions,
// worked out from the charges themselves. The FOB rounded to the paisa would put the PMV a paisa off iCAFFE's, and the
// packing is simply not in it, whatever its currency. null when a charge currency has no rate.
const pmvShareOf = (inv, currencies) => {
  const value = num(pick(inv, 'value', 'invoiceValue')) * invoiceRate(inv);
  if (!(value > 0)) return 1; // no invoice value yet, so nothing to share out
  let left = value;
  for (const [amount, currency, sign] of chargesOf(inv)) {
    if (sign > 0) continue; // the packing
    const rate = chargeRate(inv, currency, currencies);
    if (rate === null) return null;
    left += sign * num(amount) * rate;
  }
  return left / value;
};

// currencies = the Currency master, for a charge in a currency that is neither the invoice's nor INR. null = not worked
// out here (typed by hand, no %, a rate is missing, charges above the value): the item keeps the PMV it has.
export const itemPmvFor = (it, inv, currencies) => {
  const percent = num(it && it.pmvPer);
  const manual = it && (it.pmvOption ? it.pmvOption !== 'Percentage' : it.pmvType === 'M');
  if (manual || !(percent > 0)) return null;
  const total = itemValueFc(it) * invoiceRate(inv) * (pmvShareOf(inv, currencies) || 0) * percent / 100;
  if (!(total > 0)) return null;
  return { totalPmv: toPaisa(total), pmv: toPaisa(total * (num(it.per) || 1) / (num(it.qty) || 1)) };
};

// the item with its PMV in line with its quantity, rate and invoice (the same object when nothing changes)
export const withItemPmv = (it, inv, currencies) => {
  const worked = it && inv ? itemPmvFor(it, inv, currencies) : null;
  if (!worked || (num(it.totalPmv) === worked.totalPmv && num(it.pmv) === worked.pmv)) return it;
  return { ...it, ...worked, unitPmv: worked.pmv };
};

// ----- IGST of an export item (11-Dec-2026) -----
// The invoice says what the IGST is worked out on ("IGST Based On" on the Invoices tab): CIF = the item's value as
// invoiced, FOB = the item's FOB, MANUAL = the operator types the taxable value. Until now the choice was only
// saved: the taxable value was always the FOB, and it stayed as it was when the quantity or the rate changed later.
// An invoice without the choice is taken as CIF, the choice the invoice form starts with.
export const paysIgst = (status) => /\(P\)|^P$/i.test(String(status || '').trim());

export const igstBasisOf = (inv) => {
  const basis = String((inv && inv.igstBasedOn) || '').trim().toUpperCase();
  if (basis === 'MAN') return 'MANUAL'; // iCAFFE's word for it
  return basis === 'FOB' || basis === 'MANUAL' ? basis : 'CIF';
};

// "IGST Based On" of an invoice that came without it (a file, iCAFFE's Excel): read from the taxable values its items
// already have, so a typed value is never worked out again by itself. '' = nothing to read it from yet.
export const igstBasisFromItems = (inv, invoiceItems) => {
  const ex = invoiceRate(inv);
  const paying = (invoiceItems || []).filter((it) => paysIgst(it.igstPayStatus || it.igstPaymentStatus) && num(it.taxableValue) > 0);
  if (!ex || !paying.length || !num(inv && inv.invFobInr)) return '';
  const all = (valueOf) => paying.every((it) => Math.abs(num(it.taxableValue) - valueOf(it)) <= 1);
  if (all((it) => itemValueFc(it) * ex)) return 'CIF';
  return all((it) => num(itemFobFromInvoice(it, inv))) ? 'FOB' : 'MANUAL';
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
