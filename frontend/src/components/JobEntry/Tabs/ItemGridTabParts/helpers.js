import { PER_100_CURRENCIES } from '../../../../utils/cbicExchange';
import { basisLetterOf } from '../../../../utils/dutyFlags';
import { getItemForm } from './hooks/itemForm';

export { PER_100_CURRENCIES };

export const initialItems = [];

export const FLAG_NAMES = {
  'Scheme Code Category': 'schemeCodCategoryFlag',
  'Licence': 'licenceFlag',
  'Re-Import': 'reImportFlag',
  'RSP Duty': 'rspDutyFlag',
  'NCD Custom Duty': 'ncdCustomDutyFlag',
  'Anti Dumping Duty': 'antiDumpingDutyFlag',
  'Other Duty': 'otherDutyFlag',
  'SW Infotype': 'swInfotypeFlag',
  'SW Constituent': 'swConstituentFlag',
  'SW Production': 'swProductionFlag',
  'SW Control': 'swControlFlag',
  'SW Statement': 'swStatementFlag',
  'Supporting Docs': 'supportingDocsFlag',
  'Customs CVD': 'customsCvdFlag',
};

export const OTHER_DUTY_NAMES = ['Add1(SIA)', 'Add2(S2)', 'Other(TTA)', 'Cess', 'Health', 'Aggregate', 'Safe Guard', 'Infra Cess'];

const FREIGHT_INCLUDED_TERMS = ['CIF', 'CF', 'C&F', 'CFR'];
const INSURANCE_INCLUDED_TERMS = ['CIF', 'CI'];
const DUTY_BASIS_LETTERS = ['S', 'H', 'L', 'B', 'D', 'A'];

const toNumber = (value) => parseFloat(String(value ?? '').replace(/,/g, '')) || 0;
const hasValue = (value) => String(value ?? '').trim() !== '';
const roundToPaisa = (amount) => Math.round(amount * 100) / 100;

const parseJson = (value, fallback) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const asObject = (value) => {
  const parsed = parseJson(value, null);
  return parsed && typeof parsed === 'object' ? parsed : {};
};

// Assessable value of an item in INR (estimate for the duty boxes): item value x exchange rate, plus the item's share
// of freight / insurance / misc when the invoice terms do not already include them, plus its share of the local agency
// commission and the loading charges, less its share of the discount. A re-imported item also carries the freight and
// insurance of its export (rupees, Re-Import window), as iCAFFE adds them (job 10247).
export function itemAssessableINR({ itemValue, invSrNo, invNo, reimportData }, invoices = [], jobData = {}) {
  const invoiceList = invoices || [];
  const invoice = invoiceList.find((entry) => invNo && entry.invNo === invNo) || invoiceList[(parseInt(invSrNo, 10) || 1) - 1] || {};
  const invoiceCurrency = String(invoice.currency || invoice.invoiceCurrency || '').trim().toUpperCase();
  const exchangeRates = parseJson(jobData._exchangeRates, []);

  const rupeesPerUnit = (currency) => {
    const code = String(currency || invoiceCurrency || '').trim().toUpperCase();
    if (!code || code === 'INR') return 1;
    const notified = (Array.isArray(exchangeRates) ? exchangeRates : []).find((rate) => String(rate.currencyCode || '').toUpperCase() === code);
    if (notified) return toNumber(notified.rate) / (toNumber(notified.unitInRs) || 1);
    // CBIC notifies Schedule II currencies (JPY, KRW) per 100 units, so a rate typed off the notification is per 100
    const typedRate = toNumber(invoice.exRate || invoice.exchangeRate);
    if (code === invoiceCurrency && typedRate) return typedRate / (PER_100_CURRENCIES.includes(code) ? 100 : 1);
    return 0;
  };

  const invoiceRate = rupeesPerUnit(invoiceCurrency);
  // an amount in a currency that has no exchange rate cannot be turned into rupees: it stays out of the estimate
  // and the currency is reported (chargeRatesMissing), so the screen can say why the figure is short
  const ratesMissing = new Set();
  const inRupees = (amount, currency) => {
    const rate = rupeesPerUnit(currency);
    if (!rate && toNumber(amount)) ratesMissing.add(String(currency || invoiceCurrency || '').trim().toUpperCase() || '(no currency)');
    return toNumber(amount) * rate;
  };
  const itemForeignValue = toNumber(itemValue);
  const invoiceForeignValue = toNumber(invoice.value || invoice.invValue || invoice.invoiceValue) || itemForeignValue;
  const itemShare = invoiceForeignValue ? itemForeignValue / invoiceForeignValue : 1;
  const terms = String(invoice.terms || invoice.termsOfInvoice || '').toUpperCase();
  const invoiceInr = invoiceForeignValue * invoiceRate;

  // misc charges come first: a freight / insurance RATE is a % of invoice value + misc charges - discount
  const misc = toNumber(invoice.miscCharges)
    ? inRupees(invoice.miscCharges, invoice.miscCurrency)
    : (toNumber(invoice.miscChargesRate) ? toNumber(invoice.miscChargesRate) / 100 * invoiceInr : 0);
  const ofInvoice = (amount, currency, ratePercent) => (toNumber(amount) ? inRupees(amount, currency) : toNumber(ratePercent) / 100 * invoiceInr);
  const discount = ofInvoice(invoice.discountAmount, invoice.discountCurrency, invoice.discountRate);
  // the FOB every freight / insurance % works on: the discount comes off first, as iCAFFE does it (jobs 10265, 10269)
  const fobInr = invoiceInr + misc - discount;
  const charge = (amount, currency, ratePercent) => (toNumber(amount)
    ? inRupees(amount, currency)
    : (toNumber(ratePercent) ? toNumber(ratePercent) / 100 * fobInr : 0));
  const isAir = /^A/i.test(String(jobData.shipmentMode || jobData.autoField_52 || jobData.transportMode || ''));

  // Customs Valuation Rules, 2007 as ICES applies them: freight not given -> 20 % of FOB, insurance not given ->
  // 1.125 % of FOB, air freight capped at 20 % of FOB. The FOB is the invoice value with its misc charges less its discount, as iCAFFE
  // takes it (job 10345: 2,37,100.80 + misc 71,577.60 -> freight 61,735.68). The flags say which figure is notional
  // (marked on the checklist).
  const notional = {};
  const freightIncluded = FREIGHT_INCLUDED_TERMS.includes(terms);
  let freight = freightIncluded ? 0 : charge(invoice.freightValue, invoice.freightCurrency, invoice.freightRate);
  if (!freightIncluded && !toNumber(invoice.freightValue) && !toNumber(invoice.freightRate)) { freight = fobInr * 0.20; notional.freight = true; }
  // goods back from repair carry their whole freight: iCAFFE does not cap it (jobs 9087, 9519)
  const reimport = asObject(reimportData);
  if (isAir && !freightIncluded && !isBackFromRepair(reimport) && freight > fobInr * 0.20) { freight = fobInr * 0.20; notional.freightCapped = true; }
  const insuranceIncluded = INSURANCE_INCLUDED_TERMS.includes(terms);
  let insurance = insuranceIncluded ? 0 : charge(invoice.insuranceValue, invoice.insuranceCurrency, invoice.insuranceRate);
  if (!insuranceIncluded && !toNumber(invoice.insuranceValue) && !toNumber(invoice.insuranceRate)) { insurance = fobInr * 0.01125; notional.insurance = true; }

  // The other charges of the invoice (11-Dec-2026 - until now they went to ICEGATE but were left out of this
  // estimate): the local agency commission and the loading charges are added, the discount is taken off
  // (Customs Valuation Rules, 2007, rule 10). A rate is a % of the invoice value; a loading rate is a % of the value
  // landed so far - invoice, charges, freight and insurance - as the old 1 % landing charge was.
  const agency = ofInvoice(invoice.agencyCommAmount, invoice.agencyCommCurrency, invoice.agencyCommRate);
  const landed = invoiceInr + misc + agency - discount + freight + insurance;
  const loading = toNumber(invoice.loadingAmount) ? inRupees(invoice.loadingAmount, invoice.loadingCurrency) : toNumber(invoice.loadingRate) / 100 * landed;
  const cif = itemForeignValue * invoiceRate + itemShare * (freight + insurance + misc + agency + loading - discount);

  // the loads ICES adds: high sea sale - HSS load % of the CIF or the HSS amount in rupees shared by value;
  // SVB - the load % on the assessable value from the SVB order, on CIF + HSS load
  const hssRate = toNumber(invoice.hssLoadRate);
  const hssAmount = toNumber(invoice.hssLoadAmount);
  const hss = hssRate ? cif * hssRate / 100 : (hssAmount ? itemShare * hssAmount : 0);
  const svbPercent = toNumber(invoice.svbLoadAssessableValue);
  const svb = svbPercent ? (cif + hss) * svbPercent / 100 : 0;
  const exportCharges = /^N/i.test(String(reimport.type || '')) ? 0 : toNumber(reimport.exportFreight) + toNumber(reimport.exportInsurance);
  const assessableValue = cif + hss + svb + exportCharges;

  return {
    av: roundToPaisa(assessableValue),
    rateFound: invoiceRate > 0,
    currency: invoiceCurrency,
    notional,
    chargeRatesMissing: [...ratesMissing],
    freightInr: roundToPaisa(itemShare * freight),
    insuranceInr: roundToPaisa(itemShare * insurance),
    agencyInr: roundToPaisa(itemShare * agency),
    loadingInr: roundToPaisa(itemShare * loading),
    discountInr: roundToPaisa(itemShare * discount),
    hssInr: roundToPaisa(hss),
    svbInr: roundToPaisa(svb),
  };
}

const listOf = (value) => {
  const parsed = parseJson(value, []);
  return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
};

const SCRIP = /RODTEP|ROSCTL/i;

// What a licence / scrip exempts, from the "Scheme exemption" rows of the item (a file) or the Exemption Notn of its
// Licence window: a RoDTEP / RoSCTL scrip pays the BCD only; a duty exemption notification (021/2023 Advance, 026/2023
// EPCG, 052/2003 EOU) covers every customs duty. iCAFFE gives the scrip its BCD relief also when the row says exemption
// "N" (jobs 8965, 7596, 8839, 7230); for a notification "N" means no exemption. A licence without an exemption (restricted goods) exempts nothing.
const exemptionOf = (item) => {
  const notifications = [
    ...listOf(item.depbData).filter((row) => SCRIP.test(String(row.bcdNotification || '')) || !/^N/i.test(String(row.whetherExemption || 'Y'))).map((row) => row.bcdNotification),
    ...listOf(item.licenceData).map((row) => row.exemptionNotn),
  ].map((notification) => String(notification || '').trim().toUpperCase()).filter(Boolean);
  if (!notifications.length) return '';
  return notifications.every((notification) => SCRIP.test(notification)) ? 'BCD' : 'ALL';
};

// Goods imported on lease / for re-export under 072/2017 pay the Aggregate rate (5 %) of the BCD, not the whole of it
const PART_DUTY_NOTIFICATION = /^0?72\/2017/;
// Re-import of exported goods: the duty is what was availed at the export (drawback, IGST refund), not the tariff duty
const REIMPORT_NOTIFICATION = /^0?45\/2017/;
const isUnderReimportNotification = (reimport) =>
  REIMPORT_NOTIFICATION.test(String(reimport.notificationNo || '').trim()) && !/^N/i.test(String(reimport.type || ''));
// S.No 1 (1A, 1C, 1D ...) and 5 pay only what was availed, so nothing when nothing was; goods back from repair (S.No 2)
// pay the tariff duty on the cost of the repair with the freight and insurance of both ways (iCAFFE 9998, 8751, 9006)
const PAYS_ONLY_AVAILED = /^0?[15](?!\d)/;
const isBackFromRepair = (reimport) => isUnderReimportNotification(reimport) && /^0?2(?!\d)/.test(String(reimport.notificationSrNo || '').trim());

// Duty estimate for one item (checklist only; ICEGATE computes the real duty), added up the way ICES does:
//   BCD = AV x rate; Health cess = AV x rate
//   SAPTA / APTA rate (050/2018 ...) = the concession, a % taken off the BCD and the AIDC, not a duty of its own:
//   BCD 10 % with a rate of 5 is 9.5 % (iCAFFE job 10260), BCD 20 % + AIDC 7.5 % with 43 is 11.4 % + 4.275 % (8028)
//   SWS = 10 % of BCD + AIDC + Health cess (iCAFFE jobs 10197, 10347), nil when a notification exempts it
//   CVD / Addl CVD / Anti-dumping / other duties (AIDC = "Infra Cess") = AV x their %
//   (a typed Duty Amount is used when there is no %)
//   IGST and Compensation cess = rate x (AV + every customs duty above)
//   Totals are kept to the paisa per item; the BE total is rounded to the rupee (totalRounded).
export function computeItemDuty(item, invoices = [], jobData = {}) {
  // ICES values the item as qty x unit price; the "Total Amount" box is only used when qty or price is missing
  const itemValue = toNumber(item.qty || item.quantity) * toNumber(item.price || item.unitPrice) || toNumber(item.value);
  const valuation = itemAssessableINR({ itemValue, invSrNo: item.invSrNo, invNo: item.invNo, reimportData: item.reimportData }, invoices, jobData);
  const av = valuation.av;
  const percentOrAmount = (rate, amount) => (hasValue(rate) ? av * toNumber(rate) / 100 : toNumber(amount));

  // A specific rate is rupees x quantity in the UQC the tariff states it in. When that is not the item's own unit the
  // operator gives the quantity in that unit (specQty); with that box empty nothing is guessed.
  const itemQty = toNumber(item.qty || item.quantity);
  const itemUqc = String(item.unit || item.uqc || '').trim().toUpperCase();
  const specificUnitsFor = (uqc) => {
    const specificUqc = String(uqc || '').trim().toUpperCase();
    const typedQty = toNumber(item.specQty);
    if (typedQty) return typedQty;
    if (!specificUqc || specificUqc === itemUqc) return itemQty;
    return null;
  };

  // one duty line: the percentage side, the specific side, and which of them the tariff says to apply
  // (basis S = specific, H = whichever higher, L = whichever lower, B = both added, D = the rate less the specific
  // amount, A = ad valorem). The flag may come as its letter, its word or iCAFFE's sign: "+" is B and "-" is D - read
  // by its first letter, "SUM" was taken for Specific and "+" for whichever is higher.
  const dutyLine = (percent, specificRate, specificUqc, basisCode, typedAmount) => {
    const basisLetter = basisLetterOf(basisCode);
    const adValorem = hasValue(percent) ? av * toNumber(percent) / 100 : null;
    // a specific rate of Rs 0 is no specific rate
    const hasSpecific = hasValue(specificRate) && toNumber(specificRate) > 0;
    const units = hasSpecific ? specificUnitsFor(specificUqc) : null;
    const specific = hasSpecific && units !== null ? toNumber(specificRate) * units : null;
    const needQty = hasSpecific && units === null;
    const basis = DUTY_BASIS_LETTERS.includes(basisLetter)
      ? basisLetter
      : (specific !== null && adValorem !== null ? 'H' : specific !== null ? 'S' : 'A');
    let amount = null;
    let applied = basis;
    if (basis === 'S') {
      amount = specific;
    } else if (basis === 'B') {
      amount = (adValorem || 0) + (specific || 0);
    } else if (basis === 'D') {
      // the specific amount comes off the duty by rate; a duty is never less than nothing
      amount = Math.max((adValorem || 0) - (specific || 0), 0);
    } else if (basis === 'H' || basis === 'L') {
      if (adValorem !== null && specific !== null) {
        const higher = basis === 'H';
        amount = higher ? Math.max(adValorem, specific) : Math.min(adValorem, specific);
        applied = (higher ? specific > adValorem : specific < adValorem) ? 'S' : 'A'; // a tie reads as the percentage
      } else {
        amount = adValorem !== null ? adValorem : specific;
        applied = adValorem !== null ? 'A' : 'S';
      }
    } else {
      amount = adValorem;
    }
    if (amount === null) amount = toNumber(typedAmount);
    return { amount, adv: adValorem, spec: specific, applied, needQty, units };
  };

  const bcdUqc = item.bcdSpecUqc || item.bcdUnit || item.specUqc;
  let bcdLine;
  if (hasValue(item.bcdRate) || hasValue(item.bcdSpecAmount)) bcdLine = dutyLine(item.bcdRate, item.bcdSpecAmount, bcdUqc, item.bcdRateBasis, item.bcdAmount);
  else bcdLine = { amount: toNumber(item.bcdAmount), adv: null, spec: null, applied: 'A', needQty: false, units: null };

  // every duty line is rounded to the paisa before it is added up or used as the IGST base, as ICES does
  const toPaisa = (amount) => Math.round((Number(amount) || 0) * 100 + (amount >= 0 ? 1e-7 : -1e-7)) / 100;
  const reimport = asObject(item.reimportData);
  const underReimportNotification = isUnderReimportNotification(reimport);
  const reimportDuty = underReimportNotification
    ? { customs: toNumber(reimport.customsDuty), igst: toNumber(reimport.exciseDuty) } : { customs: 0, igst: 0 };
  // no amount typed: nil under S.No 1 and 5, else the tariff duty applies
  const paysReimportDuty = reimportDuty.customs + reimportDuty.igst > 0
    || (underReimportNotification && PAYS_ONLY_AVAILED.test(String(reimport.notificationSrNo || '').trim()));

  const otherDuty = asObject(item.otherDutyData);
  const partDutyNotification = String(otherDuty.Aggregate_notnNo || item.aggregateDutyNotn || '').trim();
  // a BCD typed as an amount only is already what is payable
  const bcdWorkedOut = bcdLine.adv !== null || bcdLine.spec !== null;
  const partDutyPercent = bcdWorkedOut && PART_DUTY_NOTIFICATION.test(partDutyNotification) ? toNumber(otherDuty.Aggregate_rate) : 0;
  // the concession works on a rate; an amount typed without one is already what is payable
  const concession = paysReimportDuty ? 0 : Math.min(Math.max(toNumber(item.saptaRate), 0), 100) / 100;
  const tariffBcd = toPaisa(bcdLine.amount);
  const fullBcd = bcdWorkedOut && concession ? toPaisa(bcdLine.amount * (1 - concession)) : tariffBcd;
  const bcd = toPaisa(paysReimportDuty ? reimportDuty.customs : partDutyPercent ? fullBcd * partDutyPercent / 100 : fullBcd);
  const tariffDuty = (rate, amount) => (paysReimportDuty ? 0 : toPaisa(percentOrAmount(rate, amount)));
  const health = tariffDuty(item.healthCessRate, item.healthCessAmount);
  const cvd = tariffDuty(item.cvdRate, item.cvdAmount);
  const adlCvd = tariffDuty(item.adlCvdRate, item.adlCvdAmount);
  const antiDumping = asObject(item.addData);
  const add = toPaisa(hasValue(antiDumping.rate) ? av * toNumber(antiDumping.rate) / 100 : toNumber(antiDumping.amount));
  // a line marked foregone (exempted) is shown but neither paid nor in the IGST base
  const aidcRate = otherDuty['Infra Cess_rate'];
  const tariffAidc = hasValue(aidcRate) && !paysReimportDuty ? av * toNumber(aidcRate) / 100 : 0;
  const saptaRelief = toPaisa(tariffBcd - fullBcd + tariffAidc * concession); // for the screen and the checklist only
  const otherLines = (paysReimportDuty ? [] : OTHER_DUTY_NAMES.filter((dutyName) => !(partDutyPercent && dutyName === 'Aggregate'))).map((dutyName) => ({
    name: dutyName === 'Infra Cess' ? 'AIDC' : dutyName,
    foregone: /^Y/i.test(String(otherDuty[dutyName + '_foregone'] || '')),
    amount: toPaisa(hasValue(otherDuty[dutyName + '_rate']) ? av * toNumber(otherDuty[dutyName + '_rate']) / 100 * (dutyName === 'Infra Cess' ? 1 - concession : 1) : toNumber(otherDuty[dutyName + '_dutyAmount'])),
  })).filter((line) => line.amount);
  const other = otherLines.reduce((sum, line) => sum + (line.foregone ? 0 : line.amount), 0);
  const aidc = (otherLines.find((line) => line.name === 'AIDC') || {}).amount || 0;
  // SWS is 10 % unless a notification is given without a rate - that is the exemption (e.g. 011/2018)
  const swsPercent = paysReimportDuty ? 0 : hasValue(item.swsRate) ? toNumber(item.swsRate) : (hasValue(item.swsNotificationNo) ? 0 : 10);
  const swsOnOther = otherLines.filter((line) => !line.foregone && ['AIDC', 'Health'].includes(line.name)).reduce((sum, line) => sum + line.amount, 0);
  const sws = toPaisa((bcd + health + swsOnOther) * swsPercent / 100);
  if (partDutyPercent) {
    const full = fullBcd + toPaisa((fullBcd + health + swsOnOther) * swsPercent / 100);
    otherLines.push({ name: 'Aggregate', foregone: true, amount: toPaisa(full - bcd - sws) }); // the part 072/2017 lets off
  }
  const customsDuties = bcd + sws + health + cvd + adlCvd + add + other;

  const igst = asObject(item.igstData);
  const igstBase = toPaisa(av) + customsDuties;
  // an IGST exemption notification (igstData or the item's G/I duty row) without an effective rate (igstData.exmpRate)
  // is a full exemption
  const dutyRows = parseJson(item.dutyRows, null);
  const igstDutyRow = (Array.isArray(dutyRows) ? dutyRows : []).find((row) => row && row.dutyType === 'G' && row.addlDutyFlag === 'I') || {};
  const igstExempt = String(igst.exmpNotnNo ?? '').trim() !== '' || String(igstDutyRow.exmpNotificationNo ?? '').trim() !== '';
  const exemption = paysReimportDuty ? '' : exemptionOf(item);
  // under a duty exemption licence the exempted IGST is worked out and shown as foregone with the other duties
  const igstForegone = exemption === 'ALL' && igstExempt && !hasValue(igst.exmpRate);
  const igstAmount = paysReimportDuty ? toPaisa(reimportDuty.igst) : toPaisa(igstExempt && !igstForegone
    ? (hasValue(igst.exmpRate) ? igstBase * toNumber(igst.exmpRate) / 100 : 0)
    : (hasValue(igst.rate) ? igstBase * toNumber(igst.rate) / 100 : toNumber(igst.amount)));
  const compCess = paysReimportDuty ? 0 : toPaisa(hasValue(igst.cessRate) ? igstBase * toNumber(igst.cessRate) / 100 : toNumber(igst.cessAmount));

  // duty foregone (BCD debited to a licence / scrip, or every duty of an EOU / exempted item) stays in the IGST base
  // and the SWS but is not payable
  const gross = bcd + sws + health + cvd + adlCvd + add + other + igstAmount + compCess;
  const exempted = exemption === 'BCD' ? bcd : exemption === 'ALL' ? customsDuties - add + (igstForegone ? igstAmount : 0) : 0;
  const foregone = Math.min(hasValue(item.dutyForegone) ? toNumber(item.dutyForegone) : exempted, gross);
  const total = gross - foregone;

  return {
    bcdBasis: {
      applied: bcdLine.applied,
      adv: bcdLine.adv === null ? null : roundToPaisa(bcdLine.adv),
      spec: bcdLine.spec === null ? null : roundToPaisa(bcdLine.spec),
      needQty: bcdLine.needQty,
      units: bcdLine.units,
      uqc: String(bcdUqc || '').toUpperCase(),
    },
    rateFound: valuation.rateFound,
    currency: valuation.currency,
    notional: valuation.notional || {},
    chargeRatesMissing: valuation.chargeRatesMissing || [],
    itemValue: roundToPaisa(itemValue),
    av: roundToPaisa(av),
    bcd: roundToPaisa(bcd),
    sws: roundToPaisa(sws),
    health: roundToPaisa(health),
    cvd: roundToPaisa(cvd),
    adlCvd: roundToPaisa(adlCvd),
    saptaRelief: roundToPaisa(saptaRelief),
    add: roundToPaisa(add),
    other: roundToPaisa(other),
    aidc: roundToPaisa(aidc),
    otherLines,
    igstBase: roundToPaisa(igstBase),
    igst: roundToPaisa(igstAmount),
    compCess: roundToPaisa(compCess),
    foregone: roundToPaisa(foregone),
    total: roundToPaisa(total),
    totalRounded: Math.round(total),
  };
}

const LIVE_DUTY_FIELDS = ['value', 'qty', 'price', 'invNo', 'bcdRate', 'bcdAmount', 'bcdUnit', 'bcdSpecAmount', 'bcdRateBasis', 'specQty', 'swsRate', 'swsAmount', 'healthCessRate', 'healthCessAmount', 'cvdRate', 'cvdAmount', 'adlCvdRate', 'adlCvdAmount', 'saptaRate', 'saptaAmount'];

// IGST / cess base read live from the item form (the popup recalculates while typing): AV + every customs duty line
export function igstBaseFromForm(form, selectedItem, invoices = [], jobData = {}) {
  const liveItem = { ...(selectedItem || {}) };
  LIVE_DUTY_FIELDS.forEach((name) => { if (form && form.elements[name]) liveItem[name] = form.elements[name].value; });
  return computeItemDuty(liveItem, invoices, jobData);
}

const rupees = (amount) => '₹ ' + Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });

// What the duty estimate actually applied, in words the operator can check against the tariff page
export function dutyBasisText(basis, saptaRelief = 0) {
  const parts = [bcdBasisText(basis), saptaRelief ? 'SAPTA concession ' + rupees(saptaRelief) + ' taken off the BCD / AIDC' : ''];
  return parts.filter(Boolean).join('. ');
}

const APPLIED_TEXT = { S: 'specific applied', A: 'rate applied', B: 'both added', D: 'specific taken off the rate' };

function bcdBasisText(basis) {
  if (!basis) return '';
  if (basis.needQty) return 'Specific rate is per ' + basis.uqc + ' - put the quantity in ' + basis.uqc + ' in "Qty in duty unit", else only the % is applied';
  if (basis.adv !== null && basis.spec !== null) return 'BCD: ' + rupees(basis.adv) + ' by rate, ' + rupees(basis.spec) + ' at the specific rate - ' + (APPLIED_TEXT[basis.applied] || 'rate applied');
  if (basis.spec !== null) return 'BCD: specific rate only - ' + rupees(basis.spec) + ' on ' + basis.units + ' ' + basis.uqc;
  return '';
}

const REFRESH_DUTY_FIELDS = ['value', 'qty', 'price', 'uqc', 'unit', 'invNo', 'bcdRate', 'bcdAmount', 'bcdUnit', 'bcdSpecAmount', 'bcdRateBasis', 'specQty', 'saptaRate', 'swsNotificationNo', 'swsRate', 'healthCessRate', 'healthCessAmount'];

// Re-fills the item form's duty boxes from what is typed in it. Every box is read and written through the item form
// itself (#item-form), never through the page: name="qty", "rate", "flag" and "uqc" also exist in the popups.
export function refreshItemDutyBoxes(selectedItem, invoices = [], jobData = {}) {
  if (typeof document === 'undefined') return null;
  const form = getItemForm();
  if (!form) return null;
  const field = (name) => form.elements[name];
  const fieldValue = (name) => (field(name) ? field(name).value : '');
  const percentOr = (name, fallback) => { const percent = parseFloat(fieldValue(name)); return isNaN(percent) ? fallback : percent; };

  const liveItem = { ...(selectedItem || {}) };
  REFRESH_DUTY_FIELDS.forEach((name) => { if (field(name)) liveItem[name] = fieldValue(name); });
  const valuation = itemAssessableINR({ itemValue: liveItem.value, invNo: liveItem.invNo, invSrNo: liveItem.invSrNo, reimportData: liveItem.reimportData }, invoices, jobData);
  const hint = document.getElementById('item-av-hint');
  if (hint) {
    hint.textContent = valuation.rateFound
      ? `Ass. value ₹ ${valuation.av.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (estimate)`
      : `Exchange rate for ${valuation.currency || 'the invoice currency'} is missing`;
  }
  if (!valuation.rateFound) return valuation;

  const duty = computeItemDuty(liveItem, invoices, jobData);
  if (field('bcdAmount') && (fieldValue('bcdRate') !== '' || fieldValue('bcdSpecAmount') !== '')) field('bcdAmount').value = duty.bcd.toFixed(2);
  if (field('saptaAmount')) field('saptaAmount').value = duty.saptaRelief ? duty.saptaRelief.toFixed(2) : '';
  const note = document.getElementById('item-bcd-basis-note');
  if (note) note.textContent = dutyBasisText(duty.bcdBasis, duty.saptaRelief);
  if (field('swsAmount')) field('swsAmount').value = duty.sws.toFixed(2);
  if (field('healthCessAmount') && fieldValue('healthCessRate') !== '') field('healthCessAmount').value = (valuation.av * percentOr('healthCessRate', 0) / 100).toFixed(2);
  return valuation;
}
