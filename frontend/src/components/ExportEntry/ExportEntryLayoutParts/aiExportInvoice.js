import { contractFromTerms, DEFAULT_PMV_PERCENT } from '@/utils/exportFob';
import { rateForAmount } from '@/utils/exportShipmentRead';

const ADD_FREIGHT_BY_TERMS = { CIF: 'B', CI: 'I', CF: 'F', FOB: 'N' };
const DAY_FIRST_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/;

const isoDate = (value) => {
  const text = String(value || '').trim();
  const dayFirst = DAY_FIRST_DATE.exec(text);
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}`;
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
};

const amountOf = (value) => {
  const number = parseFloat(String(value ?? '').replace(/,/g, ''));
  return Number.isFinite(number) ? number : 0;
};

const currencyOf = (value) => (/^[A-Z]{3}$/.test(String(value || '').trim().toUpperCase()) ? String(value).trim().toUpperCase() : '');

function itemFromExtract(line, index) {
  const qty = amountOf(line.qty);
  const printedRate = amountOf(line.unitPrice);
  const amount = amountOf(line.amount) || qty * printedRate;
  // the rate that gives the printed amount: 11.4203 x 15 is 171.3045, the invoice says 171.30, so the rate is 11.42
  const rate = rateForAmount(qty, printedRate, amount);
  const unit = String(line.unit || '').toUpperCase().slice(0, 3);
  return {
    id: Date.now() + index + 1, invSr: 1, itemSr: index + 1, scheme: '',
    ritc: String(line.ritc || '').replace(/\D/g, '').slice(0, 8),
    desc: String(line.desc || '').toUpperCase(),
    qty: qty ? String(qty) : '', unit, rateUnit: unit, per: '1', rate: rate ? String(rate) : '',
    totalFc: amount ? amount.toFixed(2) : '', igstPayStatus: 'Select', endUse: '', pmvOption: 'Percentage', pmvPer: DEFAULT_PMV_PERCENT,
  };
}

// The invoice PDF read by AI becomes THE invoice of the job (invoice 1) with its items, under the field names the
// Invoices and Items tabs use.
export function invoiceFromExtract(extract) {
  const items = (Array.isArray(extract.items) ? extract.items : []).map(itemFromExtract);
  const itemsTotal = items.reduce((sum, item) => sum + amountOf(item.totalFc), 0);
  const statedValue = amountOf(extract.totalValue || extract.invoiceValue);
  const freight = amountOf(extract.freight);
  const insurance = amountOf(extract.insurance);
  const terms = contractFromTerms(extract.incoterm || extract.incoterms, { insured: insurance > 0 });
  const currency = String(extract.currency || '').toUpperCase().slice(0, 3);
  // only the charges the terms have inside the price
  const freightIn = ['CIF', 'CF'].includes(terms) && freight > 0;
  const insuranceIn = ['CIF', 'CI'].includes(terms) && insurance > 0;
  const invoice = {
    id: 1,
    no: String(extract.invoiceNo || '').toUpperCase().slice(0, 17),
    date: isoDate(extract.invoiceDate),
    currency,
    value: statedValue ? String(statedValue) : (itemsTotal ? itemsTotal.toFixed(2) : ''),
    contractType: terms,
    natureOfContract: terms,
    addFreight: ADD_FREIGHT_BY_TERMS[terms] || 'N',
    // a charge printed in another currency than the invoice ("Insurance INR 51.32" on a USD invoice) keeps its own
    ...(freightIn ? { freightAmount: String(freight), freightCurr: currencyOf(extract.freightCurrency) || currency } : {}),
    ...(insuranceIn ? { insuranceAmount: String(insurance), insuranceCurr: currencyOf(extract.insuranceCurrency) || currency } : {}),
  };
  const buyerName = extract.buyerName ? String(extract.buyerName).toUpperCase().slice(0, 35) : '';
  return { invoice, items, buyerName };
}
