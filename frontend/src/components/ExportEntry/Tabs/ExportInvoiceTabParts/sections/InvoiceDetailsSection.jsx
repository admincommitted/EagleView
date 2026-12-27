import toast from 'react-hot-toast';
import { Badge, Button, ComboInput, DateInput, Field, Input, NumberInput, SelectBox } from '@/components/ui';
import { perUnit, rateText, toNotation, unitsOf, PER_100_CURRENCIES } from '@/utils/cbicExchange';
import FormPanel from './FormPanel';
import SegmentedChoice from './SegmentedChoice';
import { ADD_FLAG_OF_CONTRACT } from '../invoiceRules';
import { SB_INVOICE_LIMITS, sbLimit } from '../../../sbTextLimits';
import { exportEntryApi } from '../../../exportEntryApi';
import { currencyByCode } from '@/utils/nameAndCode';

const LABEL_WIDTH = '92px';
const STANDARD_RATE_OPTIONS = [{ value: 'N', label: 'Std' }, { value: 'Y', label: 'Non-std' }];
// the names are the ones of iCAFFE's list (DP is "Direct Payment" there, not "Delivery against Payment")
const PAYMENT_NATURE_OPTIONS = [
  { value: 'DP', label: 'DP - Direct Payment' },
  { value: 'DA', label: 'DA - Delivery against Acceptance' },
  { value: 'AP', label: 'AP - Advance Payment' },
  { value: 'LC', label: 'LC - Letter of Credit' },
  { value: 'NA', label: 'NA - Not Applicable' },
];
const CONSIGNEE_IS_BUYER_OPTIONS = [{ value: 'Y', label: 'Y - Same' }, { value: 'N', label: 'N - Different' }];
const ADD_FLAG_OPTIONS = [{ value: 'F', label: 'F - Freight' }, { value: 'I', label: 'I - Insurance' }, { value: 'N', label: 'N - None' }, { value: 'B', label: 'B - Both' }];

const currencyMatches = (currency, query) => {
  const text = query.toLowerCase();
  return currency.currencyCode?.toLowerCase().includes(text) || currency.currencyName?.toLowerCase().includes(text);
};

const currencyOption = (currency) => (
  <span className="tw:flex tw:flex-col">
    <b className="tw:text-[11px] tw:text-primary">{currency.currencyCode}</b>
    <span className="tw:text-[10px] tw:text-muted-foreground">{currency.currencyName}</span>
  </span>
);

const titled = (label, title) => <span title={title}>{label}</span>;

const countryMatches = (country, query) => {
  const text = query.toLowerCase();
  return String(country.name || '').toLowerCase().includes(text) || String(country.code || '').toLowerCase().includes(text);
};
const countryOption = (country) => (
  <span className="tw:flex tw:flex-col">
    <b className="tw:text-[11px] tw:text-primary">{country.name}</b>
    <span className="tw:text-[10px] tw:text-muted-foreground">Code: {country.code}</span>
  </span>
);

// iCAFFE reminds the operator once for every invoice number typed; the last number reminded for is kept here
let gstReminderFor = '';

export default function InvoiceDetailsSection({ ctx }) {
  const {
    invoices, currencies, countries, exportData, formData, setFormData, setField, selectedId, natureOfContract, handleNatureOfContractChange,
    addFreightInsurance, setAddFreightInsurance, igstBasedOn, setIgstBasedOn, consigneeSame, handleConsigneeSameChange, buyerDetails, setShowBuyerModal,
  } = ctx;
  const currency = String(formData.currency || '').trim().toUpperCase();
  const manualRate = formData.nonStandardCurr === 'Y';
  const usualAddFlag = ADD_FLAG_OF_CONTRACT[natureOfContract];
  const rateReading = formData.exchRate && formData.currency
    ? `Read as ${rateText(formData.currency, formData.exchRate, formData.unitInRs)} = Rs ${perUnit(formData.currency, formData.exchRate, formData.unitInRs).toFixed(4)} for one ${currency}`
    : '';
  const serial = invoices.findIndex((invoice) => invoice.id === selectedId) + 1;
  // iCAFFE warns when the exporter already used this invoice no in this financial year; it does not stop the save
  const checkInvoiceNo = async () => {
    const no = String(formData.no || '').trim();
    if (no && gstReminderFor !== no) {
      gstReminderFor = no;
      toast('Please ensure the GST Invoice No. is entered correctly to process the GST refund.', { icon: 'ℹ️', duration: 5000 });
    }
    if (!no || !exportData || !(exportData.shipperIec || exportData.shipperId)) return;
    try {
      const reply = await exportEntryApi.invoiceNoCheck({
        no, iec: exportData.shipperIec, shipperId: exportData.shipperId, jobId: exportData.id, financialYearId: exportData.financialYearId, jobDate: exportData.jobDate,
      });
      const jobs = Array.isArray(reply && reply.data) ? reply.data : [];
      if (jobs.length) {
        toast(`This Invoice No. already exists for the current financial year - job ${jobs.map((job) => job.jobNo || '?').join(', ')}`, { icon: '⚠️', duration: 7000 });
      }
    } catch {
      // the check is only a warning; a failed read stays quiet
    }
  };

  // the master holds the rate for ONE unit; it is put into CBIC notation here (x100 for JPY / KRW)
  const pickCurrency = (master) => {
    const notation = toNotation(master.currencyCode, master.exportRate);
    setFormData((previous) => ({ ...previous, currency: master.currencyCode, exchRate: notation.rate, unitInRs: notation.unitInRs, nonStandardCurr: 'N' }));
  };
  // a code typed in full is taken as picked. Any other text is another currency than the rate in the box was for, so
  // the rate goes: the rupee figures must never be worked out with the rate of the currency chosen before
  const typeCurrency = (typed) => {
    const code = String(typed || '').toUpperCase();
    const master = currencyByCode(currencies, code);
    if (master) {
      pickCurrency(master);
      return;
    }
    setFormData((previous) => (String(previous.currency || '').toUpperCase() === code ? previous : { ...previous, currency: code, exchRate: '', unitInRs: unitsOf(code) }));
  };
  // Std means the rate of the Currency master (CBIC); Non-std lets the operator type one. Going back from Non-std
  // to Std puts the master's rate back. Before, the typed rate stayed in the box, now locked, and the invoice went
  // out as a standard currency with a rate that was not CBIC's. A currency the master does not have has no
  // standard rate, so it stays Non-std.
  const changeRateKind = (answer) => {
    if (answer === 'Y') {
      setField('nonStandardCurr', 'Y');
      return;
    }
    const master = currencyByCode(currencies, currency);
    if (!master) {
      if (!currency) setField('nonStandardCurr', 'N');
      else if (!currencies.length) toast.error('The Currency master could not be read - the rate stays Non-std');
      else toast.error(`${currency} is not in the Currency master, so it has no standard rate - it stays Non-std`);
      return;
    }
    const masterRate = toNotation(master.currencyCode, master.exportRate).rate;
    if (formData.exchRate && Number(formData.exchRate) !== Number(masterRate)) {
      toast(`Std takes the rate of the Currency master: ${masterRate}. The rate typed under Non-std (${formData.exchRate}) was replaced.`, { icon: 'ℹ️', duration: 9000 });
    }
    pickCurrency(master);
  };
  const checkCurrency = () => {
    if (!currency || !currencies.length || currencyByCode(currencies, currency) || formData.exchRate) return;
    toast.error(`${currency} is not in the Currency master - pick the currency from the list (or set Non-std to type its rate)`);
  };

  return (
    <FormPanel
      title="Invoice Details"
      note={selectedId ? `editing invoice ${serial || ''} (${formData.no || ''}) - Save / Modify keep the changes (Clear for a new one)` : 'new invoice - Save adds it'}
      noteClassName={selectedId ? 'tw:text-warning' : 'tw:text-success'}
    >
      {/* a blank form for a new invoice is not marked for its empty must-fill boxes until it is begun */}
      <div data-missing-quiet={!selectedId && !String(formData.no || '').trim() && !String(formData.value || '').trim() ? '' : undefined}
        className="tw:grid tw:grid-cols-1 tw:items-center tw:gap-x-3 tw:gap-y-1.5 tw:md:grid-cols-2 tw:lg:grid-cols-4">
        <Field label="Invoice No" required labelWidth={LABEL_WIDTH}>
          <Input data-allow-text="" required {...sbLimit(SB_INVOICE_LIMITS.no, formData.no || '')} value={formData.no || ''} onChange={(event) => setField('no', event.target.value.toUpperCase())} onBlur={checkInvoiceNo} />
        </Field>
        <Field label="Invoice Date" required labelWidth={LABEL_WIDTH}>
          <DateInput required value={formData.date} onValueChange={(date) => setField('date', date)} />
        </Field>
        <Field label="Inv. Value" required labelWidth={LABEL_WIDTH}>
          <NumberInput required align="right" className="tw:font-bold" value={formData.value || ''} onValueChange={(value) => setField('value', value)} />
        </Field>
        <Field label="Curr / Rate" required labelWidth={LABEL_WIDTH}>
          <ComboInput upper required placeholder="Curr" className="tw:w-[70px] tw:flex-none" listClassName="tw:min-w-56"
            options={currencies} getValue={(master) => master.currencyCode} getLabel={(master) => master.currencyName}
            filter={currencyMatches} renderOption={currencyOption}
            value={formData.currency} onValueChange={typeCurrency} onSelect={pickCurrency} onBlur={checkCurrency} />
          <NumberInput align="right" placeholder="Rate" readOnly={!manualRate} tabIndex={manualRate ? 0 : -1}
            title={(manualRate ? 'Manual entry enabled. ' : 'Rate of the currency master (CBIC). Set Non-std = Y to type it. ') + rateReading}
            value={formData.exchRate || ''} onValueChange={(rate) => setField('exchRate', rate)} />
          {PER_100_CURRENCIES.includes(currency) && (
            <Badge variant="warning" className="tw:shrink-0" title={`CBIC notifies ${currency} in Schedule II - rupees per 100 units. Type the notification figure as it is.`}>per 100</Badge>
          )}
          <SelectBox name="nonStandardCurr" className="tw:w-[74px] tw:flex-none" options={STANDARD_RATE_OPTIONS}
            value={manualRate ? 'Y' : 'N'} onValueChange={changeRateKind} />
        </Field>

        <Field label="Pymt. Nature" required labelWidth={LABEL_WIDTH}>
          <SelectBox name="pymtNature" required clearable clearLabel="Select" placeholder="Select" options={PAYMENT_NATURE_OPTIONS}
            value={String(formData.pymtNature || '').slice(0, 2).toUpperCase()} onValueChange={(nature) => setField('pymtNature', nature)} />
        </Field>
        <Field label="Pymt. Period" labelWidth={LABEL_WIDTH}>
          <NumberInput name="pymtPeriod" decimals={0} maxLength={3} align="right" placeholder="days (e.g. 180)"
            value={formData.pymtPeriod || ''} onValueChange={(days) => setField('pymtPeriod', days.slice(0, 3))} />
        </Field>
        <Field label="Contract No." labelWidth={LABEL_WIDTH}>
          <Input name="contractNo" data-allow-text="" {...sbLimit(SB_INVOICE_LIMITS.contractNo, formData.contractNo || '')} value={formData.contractNo || ''} onChange={(event) => setField('contractNo', event.target.value)} />
        </Field>
        <Field label={titled('Cons = Buyer', 'Is Consignee and Buyer same [Y/N]? Y = consignee of the SB Header goes as buyer')} labelWidth={LABEL_WIDTH}>
          <SelectBox className="tw:w-[130px] tw:flex-none" options={CONSIGNEE_IS_BUYER_OPTIONS} value={consigneeSame} onValueChange={handleConsigneeSameChange} />
          <span className="tw:min-w-0 tw:flex-1 tw:truncate tw:text-[11px] tw:font-semibold tw:text-foreground" title="Buyer sent in the SB">
            {consigneeSame === 'Y' ? (exportData.consigneeName || '(consignee of SB Header)') : (buyerDetails.name || formData.buyer || '-')}
          </span>
          {consigneeSame === 'N' && <Button variant="secondary" size="sm" onClick={() => setShowBuyerModal(true)}>Edit</Button>}
        </Field>

        <Field label="Contract" labelWidth={LABEL_WIDTH}>
          <SegmentedChoice value={natureOfContract} options={['FOB', 'CI', 'CIF', 'CF']} onChange={handleNatureOfContractChange} title="Nature of contract (CF / CI / CIF / FOB)" />
        </Field>
        <Field label={titled('Add F/I/N/B', 'Unit price includes: Freight / Insurance / None / Both (ICEGATE: CIF = B, CI = I, CF = F, FOB = N)')} labelWidth={LABEL_WIDTH}>
          {/* the letter goes with the contract, as in iCAFFE where the box is shut; it opens only to put right one that does not */}
          <SelectBox className="tw:w-[120px] tw:flex-none" options={ADD_FLAG_OPTIONS} value={addFreightInsurance} onValueChange={setAddFreightInsurance}
            disabled={addFreightInsurance === usualAddFlag} />
          {addFreightInsurance !== usualAddFlag && (
            <span className="tw:whitespace-nowrap tw:text-[10px] tw:text-warning" title="ICEGATE advisory: CIF-B, CI-I, CF-F, FOB-N">⚠ usually {usualAddFlag}</span>
          )}
        </Field>
        <Field label="Inv FOB ₹" labelWidth={LABEL_WIDTH}>
          <Input name="invFobInr" readOnly tabIndex={-1} className="tw:text-right tw:font-bold" value={formData.invFobInr || ''} title="Invoice FOB in INR, worked out from value, rate and charges" />
        </Field>
        <Field label="IGST Based On" labelWidth={LABEL_WIDTH}>
          <SegmentedChoice value={igstBasedOn} options={['CIF', 'FOB', 'MANUAL']} onChange={setIgstBasedOn} title="Value the IGST is worked out on" />
        </Field>

        <Field label="AEO Code" labelWidth={LABEL_WIDTH}>
          <Input name="aeoCode" data-allow-text="" {...sbLimit(SB_INVOICE_LIMITS.aeoCode, formData.aeoCode || '')} value={formData.aeoCode || ''} onChange={(event) => setField('aeoCode', event.target.value)} />
        </Field>
        <Field label="AEO Country" labelWidth={LABEL_WIDTH}>
          <ComboInput name="aeoCountry" placeholder="country name" options={countries || []} getValue={(country) => country.name} filter={countryMatches} renderOption={countryOption}
            value={formData.aeoCountry || ''} onValueChange={(name) => setField('aeoCountry', name)}
            onSelect={(country) => setFormData((previous) => ({ ...previous, aeoCountry: country.name, aeoCountryCode: String(country.code || '').toUpperCase(), aeoRoleCntr: '' }))} />
          <Input name="aeoCountryCode" maxLength={2} placeholder="CC" title="Country code (2 letters)" className="tw:w-11 tw:flex-none tw:text-center"
            value={formData.aeoCountryCode || formData.aeoRoleCntr || ''}
            onChange={(event) => setFormData((previous) => ({ ...previous, aeoCountryCode: event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2), aeoRoleCntr: '' }))} />
        </Field>
        <Field label="AEO Role" labelWidth={LABEL_WIDTH}>
          <Input name="aeoRole" data-allow-text="" {...sbLimit(SB_INVOICE_LIMITS.aeoRole, formData.aeoRole || '')} value={formData.aeoRole || ''} onChange={(event) => setField('aeoRole', event.target.value)} />
        </Field>
        <Field label="Term Place" labelWidth={LABEL_WIDTH}>
          <Input name="termPlace" data-allow-text="" {...sbLimit(SB_INVOICE_LIMITS.termPlace, formData.termPlace || '')} value={formData.termPlace || ''} onChange={(event) => setField('termPlace', event.target.value)} />
        </Field>
      </div>
    </FormPanel>
  );
}
