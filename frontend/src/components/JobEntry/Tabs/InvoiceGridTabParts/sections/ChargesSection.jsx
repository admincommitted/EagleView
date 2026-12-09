import { ComboInput, Field, fieldGridClass, FlagInput, Input, NumberInput, Section } from '@/components/ui';

const FREIGHT_INCLUDED_TERMS = ['CIF', 'CF', 'C&F', 'CFR'];
const INSURANCE_INCLUDED_TERMS = ['CIF', 'CI'];
// every charge starts its own line of the grid, so its Amount / Rate % / Cur boxes stay together (a compact screen
// puts four charges on a line instead: three half boxes each)
const NEW_LINE = 'tw:sm:col-start-1';

const rowCountOf = (savedRows) => {
  if (Array.isArray(savedRows)) return savedRows.length;
  if (typeof savedRows !== 'string') return 0;
  try {
    const parsed = JSON.parse(savedRows);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
};

const termsNote = (terms, freightIncluded, insuranceIncluded) => {
  if (!terms) return 'enter the Terms first';
  if (freightIncluded && insuranceIncluded) return `terms ${terms} include freight and insurance`;
  if (freightIncluded) return `terms ${terms} include freight`;
  if (insuranceIncluded) return `terms ${terms} include insurance`;
  return `terms ${terms}: freight and insurance are declared here`;
};

export default function ChargesSection({ ctx }) {
  const { masters, handleInvoiceFieldChange, invoiceFormData } = ctx;
  const form = invoiceFormData || {};
  const setField = (name) => (value) => handleInvoiceFieldChange({ target: { name, value } });
  const terms = String(form.terms || form.termsOfInvoice || '').trim().toUpperCase();
  const freightIncluded = FREIGHT_INCLUDED_TERMS.includes(terms);
  const insuranceIncluded = INSURANCE_INCLUDED_TERMS.includes(terms);
  const invoiceCurrency = String(form.currency || form.invoiceCurrency || '').toUpperCase();
  const includedTitle = `Terms ${terms} already include this charge`;
  const miscRowCount = rowCountOf(form.miscChargeRows);

  // a charge the terms already include is locked empty; one that still holds an amount (typed before the terms were
  // changed and kept) stays open and red, so it can be cleared - ICES refuses the invoice while it has a value
  const numberBox = (name, included, placeholder, title) => {
    const leftOver = included && String(form[name] ?? '').trim() !== '';
    const locked = included && !leftOver;
    return (
      <NumberInput name={name} disabled={locked} aria-invalid={leftOver || undefined} placeholder={locked ? '-' : placeholder}
        title={leftOver ? `${includedTitle} - clear this amount` : locked ? includedTitle : title}
        value={locked ? '' : (form[name] ?? '')} onValueChange={setField(name)} />
    );
  };
  const currencyBox = (name, included) => (
    <ComboInput name={name} upper maxLength={3} disabled={included} placeholder={included ? '-' : (invoiceCurrency || 'CUR')}
      title={included ? includedTitle : `Currency of the amount (blank = invoice currency ${invoiceCurrency})`}
      options={masters?.currencies || []} getValue={(currency) => currency.currencyCode} getLabel={(currency) => currency.currencyName}
      value={included ? '' : (form[name] ?? '')} onValueChange={setField(name)} />
  );
  const chargeFields = (label, amountField, rateField, currencyField, included, note) => [
    <Field half key={amountField} label={`${label} Amt`} className={NEW_LINE}>{numberBox(amountField, included, 'Amount', `${label} amount`)}</Field>,
    <Field half key={rateField} label="Rate %">{numberBox(rateField, included, '%', `${label} as % of the invoice value (amount OR rate)`)}</Field>,
    <Field half key={currencyField} label="Currency" note={note}>{currencyBox(currencyField, included)}</Field>,
  ];

  return (
    <Section
      title="Freight, Insurance & Other Charges"
      actions={<span className="tw:text-[11px] tw:text-muted-foreground">amount OR rate per charge; {termsNote(terms, freightIncluded, insuranceIncluded)}</span>}
      bodyClassName={fieldGridClass()}
    >
      {chargeFields('Freight', 'freightValue', 'freightRate', 'freightCurrency', freightIncluded)}
      {chargeFields('Insurance', 'insuranceValue', 'insuranceRate', 'insuranceCurrency', insuranceIncluded)}
      {chargeFields('Misc.', 'miscCharges', 'miscChargesRate', 'miscCurrency', false,
        miscRowCount ? <span title="The charge-wise rows (brokerage, packing, royalties ...) are in the Misc. Charges [Not Included] popup">{miscRowCount} charge row(s)</span> : null)}
      {chargeFields('Loading', 'loadingAmount', 'loadingRate', 'loadingCurrency', false)}
      {chargeFields('Commission', 'agencyCommAmount', 'agencyCommRate', 'agencyCommCurrency', false)}
      {chargeFields('Discount', 'discountAmount', 'discountRate', 'discountCurrency', false)}
      <Field half label="Discount Nature">
        <Input name="natureOfDiscount" maxLength={35} placeholder="e.g. TRADE DISCOUNT" value={form.natureOfDiscount ?? ''} onChange={handleInvoiceFieldChange} />
      </Field>
      {chargeFields('HSS Load', 'hssLoadAmount', 'hssLoadRate', 'hssCurrency', false)}
      <Field half label={<span title="Y = actual freight amount declared, N = notional (rate / included)">Freight Actual</span>}>
        <FlagInput name="whetherFreightActual" disabled={freightIncluded} value={freightIncluded ? '' : (form.whetherFreightActual || '')} onValueChange={setField('whetherFreightActual')} />
      </Field>
      <Field half label={<span title="Landing charges % (ICEGATE landingRate); blank = the ICES default">Landing %</span>}>
        <NumberInput name="landingRate" placeholder="default" value={form.landingRate ?? ''} onValueChange={setField('landingRate')} />
      </Field>
    </Section>
  );
}
