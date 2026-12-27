import { useState } from 'react';
import toast from 'react-hot-toast';
import { RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, ComboInput, DateInput, Field, Input, Section, SelectBox } from '@/components/ui';
import { CustomsPortSelect, PartySelect, TextField, WarningText } from '../helpers';
import { FIELD_ROW, HALF_ROW, includesText, LEFT_LABEL, RIGHT_LABEL } from '../headerLists';
import { isNfeiJob } from '@/utils/exportSchemeParts';
import { BRANCH_LIST_CLASS, branchSelectOptions, stateOfExporter } from '@/utils/partyBranch';
import { SB_HEADER_LIMITS, sbLimit } from '../../../sbTextLimits';
import ExporterDgftWindow, { jobFieldsOfDgftBranch } from './ExporterDgftWindow';

const YES_NO = ['Y', 'N'];
const NO_YES = ['No', 'Yes'];
const GSTN_TYPES = [
  { value: 'GSTIN', label: 'GSTIN' },
  { value: 'GST GOVERNMENT', label: 'GST - Government' },
  { value: 'GST DIPLOMAT', label: 'GST - Diplomatic' },
  { value: 'PAN', label: 'PAN' },
  { value: 'TAN', label: 'TAN' },
  { value: 'PASSPORT', label: 'Passport' },
  { value: 'AADHAAR', label: 'AADHAAR' },
  { value: 'VAT', label: 'VAT' },
  { value: 'CST', label: 'CST' },
  { value: 'STR', label: 'Sales Tax Registration No' },
];
const MERC_MANUF = [
  { value: 'F', label: 'Manufacturer [F]' },
  { value: 'M', label: 'Merchant [M]' },
  { value: 'C', label: 'Merchant Exporter Courier [C]' },
  { value: 'D', label: 'Manufacturer Exporter Courier [D]' },
];
// iCAFFE's list: Private, Government, Undertaking, Others and Warehouse Shipping Bill
const EXPORTER_CLASSES = [
  { value: 'P', label: 'Private [P]' }, { value: 'G', label: 'Government [G]' }, { value: 'U', label: 'Undertaking [U]' },
  { value: 'O', label: 'Others [O]' }, { value: 'W', label: 'Warehouse Shipping Bill [W]' },
];
const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
// 7 digits, or 5 digits and 2 letters / digits as some branches have (02403W3)
const AD_CODE_PATTERN = /^[0-9]{5}[0-9A-Z]{2}$/;
// a bank name typed to search is not a code: the code starts with a digit
const typedAdCode = (typed) => {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[0-9]/.test(code) ? code : '';
};
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

const chaFields = (cha) => ({
  chaName: cha?.chaName || '', chaAddress: cha?.chaAddress || '', chaCity: cha?.chaCity || '', chaPin: cha?.chaPin || '',
  chaGstin: cha?.chaGstin || '', chaPhone: cha?.chaPhone || '', chaEmail: cha?.chaEmail || '',
});

function chaOptions(chas, exportData) {
  const options = [...new Map(chas.map((cha) => [cha.chaCode, { value: cha.chaCode, label: `${cha.chaCode} - ${cha.chaName}` }])).values()];
  // a CHA of the job that is not in the CHA master (e.g. read from a file) is still shown
  if (exportData.chaNo && !chas.some((cha) => cha.chaCode === exportData.chaNo)) {
    options.push({ value: exportData.chaNo, label: `${exportData.chaNo}${exportData.chaName ? ` - ${exportData.chaName}` : ''} (not in CHA master)` });
  }
  return options;
}

// The number must fit the chosen type (GSTIN 15, PAN 10; the others have no fixed form); the PAN inside a GSTIN must be
// the IEC's PAN, and its first two digits are normally the exporter's state (iCAFFE asks when they differ)
function gstinCheck(exportData, states) {
  const number = String(exportData.shipperGstin || '').toUpperCase();
  const type = exportData.shipperGstinType || 'GSTIN';
  const isGst = type === 'GSTIN';
  const invalid = Boolean(number) && (isGst ? !GSTIN_PATTERN.test(number) : type === 'PAN' && !PAN_PATTERN.test(number));
  const iec = String(exportData.shipperIec || '').toUpperCase();
  const panMismatch = !invalid && type === 'GSTIN' && number.length === 15 && PAN_PATTERN.test(iec) && number.slice(2, 12) !== iec;
  // only the Indian states: the short codes of the world list repeat (AR is Arunachal Pradesh and also Arizona)
  const state = stateOfExporter(states, exportData.shipperState, '');
  const stateMismatch = isGst && number.length === 15 && !invalid && Boolean(state?.taxCode) && Number(number.slice(0, 2)) !== Number(state.taxCode);
  return { number, iec, isGst, invalid, panMismatch, stateMismatch, stateName: state?.stateName };
}

function GstinField({ exportData, setField, states }) {
  const { number, iec, isGst, invalid, panMismatch, stateMismatch, stateName } = gstinCheck(exportData, states);
  let warning = null;
  if (invalid) warning = <WarningText>Not a valid {isGst ? 'GSTIN (15 characters)' : 'PAN (10 characters)'}</WarningText>;
  else if (panMismatch) warning = <WarningText>PAN in GSTIN ({number.slice(2, 12)}) is not the IEC ({iec}) - ICEGATE rejects this</WarningText>;
  else if (stateMismatch) warning = <WarningText>GSTIN state {number.slice(0, 2)} is not {stateName} - check</WarningText>;
  return (
    <Field label="GSTIN No" required note={warning} className="tw:flex-1">
      <Input required maxLength={15} aria-invalid={invalid || panMismatch} value={exportData.shipperGstin || ''}
        onChange={(event) => setField('shipperGstin')(event.target.value.toUpperCase().replace(/\s/g, ''))} />
    </Field>
  );
}

function IecField({ exportData, setField }) {
  const iec = exportData.shipperIec || '';
  const warning = iec.length > 0 && iec.length !== 10 ? <WarningText>IEC must be exactly 10 characters ({iec.length}/10)</WarningText> : null;
  return (
    <Field label="IEC Code" note={warning} labelWidth={RIGHT_LABEL} className="tw:md:w-[260px]">
      <Input maxLength={10} placeholder="e.g. AABCP1234Q" className={cn('tw:uppercase', iec.length === 10 && 'tw:border-success')} value={iec}
        onChange={(event) => setField('shipperIec')(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
    </Field>
  );
}

// The AD code of the bank has 7 characters. What is typed in the box also searches the exporter's AD codes by bank name;
// only what starts with a digit is kept as the code, and the box says so while it is not a full one. A code picked
// from the Party Master is taken as it is kept there: a wrong one shows up here instead of hiding.
function AdCodeField({ exportData, setField, shipperAdCodes }) {
  const adCode = String(exportData.adCode || '');
  const invalid = adCode.length > 0 && !AD_CODE_PATTERN.test(adCode);
  return (
    <Field label="AD Code" className="tw:md:w-[220px]" note={invalid ? <WarningText>AD Code is 7 characters, first 5 digits ({adCode.length} now)</WarningText> : null}>
      <ComboInput placeholder="AD CODE" aria-invalid={invalid} options={shipperAdCodes} getValue={(row) => row.adCode} getLabel={(row) => row.bankName}
        filter={(row, query) => includesText(row.adCode, query) || includesText(row.bankName, query)}
        value={adCode} onValueChange={(typed) => setField('adCode')(typedAdCode(typed))} onSelect={(row) => setField('adCode')(row.adCode)} />
    </Field>
  );
}

function NfeiFields({ exportData, setField, setIsCategoryModalOpen }) {
  return (
    <div className={FIELD_ROW}>
      <Field label="Category" required labelWidth={LEFT_LABEL} className="tw:flex-1">
        <Input name="category" required readOnly placeholder="CATEGORY" className="tw:cursor-pointer" title="F7 (or a click): the NFEI categories" value={exportData.nfeiCategory || ''} onClick={() => setIsCategoryModalOpen(true)}
          onKeyDown={(event) => { if (event.key === 'F7') { event.preventDefault(); setIsCategoryModalOpen(true); } }} />
        <Button variant="ghost" size="icon-sm" title="Select NFEI Category" aria-label="Select NFEI Category" onClick={() => setIsCategoryModalOpen(true)}><Search /></Button>
      </Field>
      <div className={HALF_ROW}>
        <Field label="RBI No" labelWidth={RIGHT_LABEL} className="tw:flex-1">
          <Input {...sbLimit(SB_HEADER_LIMITS.rbiNo, exportData.rbiNo || '')} value={exportData.rbiNo || ''} onChange={(event) => setField('rbiNo')(event.target.value)} />
        </Field>
        <Field label="RBI Date" className="tw:md:w-[190px]">
          <DateInput value={exportData.rbiWaiverDate || ''} onValueChange={setField('rbiWaiverDate')} />
        </Field>
      </div>
    </div>
  );
}

export default function ExporterDetailsSection({ ctx }) {
  const {
    exportData, setExportData, setField, handleChange, chas, cities, searchCities, states, customsPorts, parties,
    selectedShipper, shipperBranches, shipperAdCodes, selectShipperBranch, fromParty, setIsCategoryModalOpen, changeNfei,
  } = ctx;
  const nfei = isNfeiJob(exportData);
  // iCAFFE: 'Enter Correct Exporter State!!' - the state must be one of the State master (by code or name)
  const typedState = String(exportData.shipperState || '').trim().toUpperCase();
  const stateUnknown = Boolean(typedState) && states.length > 0
    && !states.some((state) => String(state.stateCode || '').trim().toUpperCase() === typedState || String(state.stateName || '').trim().toUpperCase() === typedState);
  const selectCha = (chaNo) => setExportData((prev) => ({ ...prev, chaNo, ...chaFields(chas.find((cha) => cha.chaCode === chaNo)) }));
  const changeMoowr = (value) => setExportData((prev) => ({ ...prev, autoField_31: value, ...(value === 'Yes' ? { exBondJob: 'Y' } : {}) }));
  // "DGFT": the IEC looked up at DGFT (the operator types the captcha) and one of its branches put on the job
  const [isDgftOpen, setIsDgftOpen] = useState(false);
  const canAskDgft = String(exportData.shipperIec || '').length === 10 && String(exportData.shipperName || '').trim().length >= 3;
  const putDgftBranch = (branch, result) => {
    setExportData((prev) => ({ ...prev, ...jobFieldsOfDgftBranch(branch) }));
    setIsDgftOpen(false);
    const status = result?.details?.['IEC Status'] || '';
    toast.success(`Branch ${jobFieldsOfDgftBranch(branch).shipperBranchSrNo} of DGFT is on the job${status ? ` (IEC ${status})` : ''} - check the address and GSTIN`, { duration: 7000 });
  };
  const branchPlaceholder = !selectedShipper ? '-- select exporter --' : shipperBranches.length ? '-- SELECT --' : '-- no branch in Party Master --';

  return (
    <Section variant="panel" title="Exporter Details">
      {isDgftOpen && (
        <ExporterDgftWindow
          iec={exportData.shipperIec} name={exportData.shipperName} savedBranches={shipperBranches}
          printed={{ branchCode: exportData.shipperBranchSrNo, gstin: exportData.shipperGstin, pinCode: exportData.shipperPin, address: [exportData.shipperAddress1, exportData.shipperAddress2, exportData.shipperCity].filter(Boolean).join(' ') }}
          onUse={putDgftBranch} onClose={() => setIsDgftOpen(false)}
        />
      )}
      <div className={FIELD_ROW}>
        <Field label="Location (Port)" required labelWidth={LEFT_LABEL} className="tw:flex-1">
          <CustomsPortSelect ports={customsPorts} exportData={exportData} setExportData={setExportData} className="tw:w-[110px] tw:flex-none" />
          <Input readOnly aria-label="Port Name" title="Port Name" placeholder="PORT NAME" value={exportData.customsPortName || ''} />
        </Field>
        <Field label="CHA No." required labelWidth={RIGHT_LABEL} className="tw:flex-1">
          <SelectBox required clearable clearLabel="-- SELECT CHA --" placeholder="-- SELECT CHA --" className="tw:w-full"
            options={chaOptions(chas, exportData)} value={exportData.chaNo || ''} onValueChange={selectCha} />
        </Field>
      </div>

      <div className={FIELD_ROW}>
        <Field label="Exporter (Master)" required labelWidth={LEFT_LABEL} className="tw:flex-1">
          <PartySelect parties={parties} type="SHIPPER" exportData={exportData} setExportData={setExportData} />
          <Button variant="ghost" size="icon-sm" disabled={!selectedShipper} onClick={() => fromParty(true)} aria-label="Fill again from the Party Master"
            title={selectedShipper ? 'Take branch, address, GSTIN, Merchant / Manufacturer, Class, AD Code again from the Party Master' : 'Exporter not found in the Party Master'}>
            <RefreshCw />
          </Button>
        </Field>
        <div className={HALF_ROW}>
          <IecField exportData={exportData} setField={setField} />
          <Button size="sm" disabled={!canAskDgft} onClick={() => setIsDgftOpen(true)}
            title={canAskDgft ? 'Look this IEC up at DGFT: its status and branches (you type the DGFT captcha)' : 'Enter the exporter name and the 10 character IEC first'}>
            DGFT
          </Button>
          <Field label="Branch Sr. No" className="tw:flex-1">
            <SelectBox clearable clearLabel={branchPlaceholder} placeholder={branchPlaceholder} className="tw:w-full" contentClassName={BRANCH_LIST_CLASS}
              options={branchSelectOptions(shipperBranches, exportData.shipperBranchSrNo, exportData.shipperAddress1)} value={exportData.shipperBranchSrNo || ''} onValueChange={selectShipperBranch} />
          </Field>
        </div>
      </div>

      <div className={FIELD_ROW}>
        <TextField label="Address 1" name="shipperAddress1" required labelWidth={LEFT_LABEL} className="tw:flex-1" exportData={exportData} onChange={handleChange} />
        <TextField label="Address 2" name="shipperAddress2" labelWidth={RIGHT_LABEL} className="tw:flex-1" exportData={exportData} onChange={handleChange} />
      </div>

      <div className={FIELD_ROW}>
        <div className={HALF_ROW}>
          <Field label="City" labelWidth={LEFT_LABEL} className="tw:flex-1">
            <ComboInput placeholder="CITY" {...sbLimit(SB_HEADER_LIMITS.shipperCity, exportData.shipperCity || '')} options={cities} getValue={(city) => city.cityName} getLabel={() => ''} filter={(city, query) => includesText(city.cityName, query)}
              value={exportData.shipperCity || ''} onValueChange={(text) => { setField('shipperCity')(text); searchCities(text); }} onSelect={(city) => setField('shipperCity')(city.cityName)} />
          </Field>
          <Field label="State" className="tw:flex-1" note={stateUnknown ? <WarningText>Enter correct exporter state (not in the State master)</WarningText> : null}>
            <ComboInput placeholder="STATE" aria-invalid={stateUnknown} options={states} getValue={(state) => state.stateCode} getLabel={(state) => state.stateName}
              filter={(state, query) => includesText(state.stateName, query) || includesText(state.stateCode, query)}
              value={exportData.shipperState || ''} onValueChange={setField('shipperState')} onSelect={(state) => setField('shipperState')(state.stateCode)} />
          </Field>
        </div>
        <div className={HALF_ROW}>
          <TextField label="PinCode" name="shipperPin" required labelWidth={RIGHT_LABEL} className="tw:md:w-[220px]" exportData={exportData} onChange={handleChange} />
          <AdCodeField exportData={exportData} setField={setField} shipperAdCodes={shipperAdCodes} />
        </div>
      </div>

      <div className={FIELD_ROW}>
        <div className={HALF_ROW}>
          <Field label="GSTN Type" labelWidth={LEFT_LABEL} className="tw:md:w-[290px]">
            <SelectBox className="tw:w-full" options={GSTN_TYPES} value={exportData.shipperGstinType || 'GSTIN'} onValueChange={setField('shipperGstinType')} />
          </Field>
          <GstinField exportData={exportData} setField={setField} states={states} />
        </div>
        <div className={HALF_ROW}>
          <Field label="Class" labelWidth={RIGHT_LABEL} className="tw:flex-1"
            note={['U', 'O'].includes(exportData.shipperClass) ? <WarningText>Not allowed for an exporter - pick Private or Government</WarningText> : null}>
            <SelectBox className="tw:w-full" options={EXPORTER_CLASSES} value={exportData.shipperClass || 'P'} onValueChange={setField('shipperClass')} />
          </Field>
          <Field label="Merchant / Manufacturer" className="tw:flex-1">
            <SelectBox className="tw:w-full" options={MERC_MANUF} value={exportData.mercManuf || 'M'} onValueChange={setField('mercManuf')} />
          </Field>
        </div>
      </div>

      {/* three small Y/N boxes on one line; the NFEI boxes come on a line of their own when NFEI is Yes */}
      <div className={HALF_ROW}>
        <Field label="Govt. IEC [Y/N]" labelWidth={LEFT_LABEL}>
          <SelectBox className="tw:w-[64px]" options={YES_NO} value={exportData.govtIec || 'N'} onValueChange={setField('govtIec')} />
        </Field>
        <Field label="MOOWR [Y/N]">
          <SelectBox className="tw:w-[72px]" options={NO_YES} value={exportData.autoField_31 || 'No'} onValueChange={changeMoowr} />
        </Field>
        <Field label="NFEI">
          <SelectBox className="tw:w-[72px]" options={NO_YES} value={nfei ? 'Yes' : 'No'} onValueChange={changeNfei} />
        </Field>
      </div>
      {nfei && <NfeiFields exportData={exportData} setField={setField} setIsCategoryModalOpen={setIsCategoryModalOpen} />}
    </Section>
  );
}
