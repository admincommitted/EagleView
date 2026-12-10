import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { ActionMenu, Button, ComboInput, DateInput, Field, FieldGrid, fieldGridClass, FlagInput, gridSpan, Input, NumberInput, Section, SelectBox } from '@/components/ui';
import { cn } from '@/lib/utils';
import { jobEntryApi } from '../../../jobEntryApi';
import { loadForeignPorts } from '../../../../../utils/foreignPorts';
import { RichPartySelect } from '../RichPartySelect';
import { RichPortSelect } from '../helpers';
import { CTX_OPTIONS, ctxCode } from '../ctxCodes';

const SHIPMENT_MODES = [{ value: 'S', label: 'SEA' }, { value: 'A', label: 'AIR' }, { value: 'L', label: 'LAND' }];
const BE_TYPES = [{ value: 'H', label: 'HOME (H)' }, { value: 'W', label: 'WAREHOUSE (W)' }, { value: 'X', label: 'EX-BOND (X)' }];
const EX_BOND_FIELDS = [
  { key: 'warehouseBENo', label: 'WH BE No', maxLength: 7, digitsOnly: true, half: true },
  { key: 'warehouseBEDate', label: 'WH BE Date', isDate: true },
  { key: 'warehouseCode', label: 'Warehouse Code', maxLength: 8 },
  { key: 'warehouseCustomSiteId', label: 'WH Site', maxLength: 6, half: true },
];
const FILLED_FROM_MASTER = 'This code is filled from the party / branch master when you pick the importer';
const INDIA_UTC_OFFSET_MS = 19800000;
const EARLIEST_JOB_DATE = '2015-01-01';
const NO_ROWS = [];

const upper = (value) => String(value || '').trim().toUpperCase();
const includesText = (text, query) => String(text || '').toLowerCase().includes(query.toLowerCase());
const matchCountry = (country, query) => includesText(country.name, query) || includesText(country.code, query);
const matchPort = (port, query) => includesText(port.portName, query) || includesText(port.portCode, query) || includesText(port.extra, query);
const portLabel = (port) => port.portName + (port.extra && port.extra !== port.portName ? ` - ${port.extra}` : '');
const todayInIndia = () => new Date(Date.now() + INDIA_UTC_OFFSET_MS).toISOString().slice(0, 10);
const firstFilled = (...values) => values.map((value) => (value == null ? '' : String(value))).find((value) => value !== '') || '';

// the date box wants YYYY-MM-DD; a WH BE date may come as YYYYMMDD or dd/mm/yyyy
const isoDate = (value) => {
  const text = String(value || '').trim();
  let match = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(text);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text);
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : '';
};

const countryNameIn = (countries, code) => (code ? countries.find((country) => upper(country.code) === upper(code))?.name || '' : '');

const portCountry = (port) => {
  if (!port) return '';
  if (port.countryCode) return upper(port.countryCode);
  const fromName = /\(([A-Z]{2})\)\s*$/.exec(upper(port.country));
  if (fromName) return fromName[1];
  const code = upper(port.portCode);
  return code.length === 5 || (code.length === 6 && code.startsWith('IN')) ? code.slice(0, 2) : '';
};

let airportCache = null;
const requestAirportCodes = async () => {
  try {
    const rows = await jobEntryApi.airports();
    const seen = new Set();
    return (Array.isArray(rows) ? rows : [])
      .map((airport) => ({ portCode: upper(airport.iataCode), portName: upper(airport.cityName || airport.airportName), extra: upper(airport.airportName), countryCode: airport.countryCode, category: 'AIRPORT' }))
      .filter((airport) => /^[A-Z]{3}$/.test(airport.portCode) && !seen.has(airport.portCode) && seen.add(airport.portCode));
  } catch {
    airportCache = null;
    return [];
  }
};
const loadAirportCodes = () => {
  airportCache ??= requestAirportCodes();
  return airportCache;
};

function NameCodeField({ label, required, code, ...combo }) {
  return (
    <Field label={label} required={required}>
      <ComboInput required={required} {...combo} />
      <Input placeholder="CODE" required={required} className="tw:w-[70px] tw:flex-none tw:uppercase" {...code} />
    </Field>
  );
}

export default function ShipmentModeSection({ ctx }) {
  const { chaList = [], beType, handleChange, handleImporterBranchChange, importerBranches, jobData, masters, parties, ports, setBeType, setIsBondModalOpen, setIsCertModalOpen, setIsWarehouseModalOpen, setJobData, setSubAgent, setTransportMode, subAgent, subagentBranches = [], handleSubagentBranchChange, transportMode } = ctx;
  const countries = masters?.countries || NO_ROWS;
  const states = masters?.states || NO_ROWS;
  const setField = (name) => (value) => handleChange({ target: { name, value } });

  const [foreignPorts, setForeignPorts] = useState([]);
  useEffect(() => {
    const loadPorts = async () => setForeignPorts(await loadForeignPorts());
    loadPorts();
  }, []);

  // an Air BE files the 3-letter airport code as Origin / Shipment Port: airports come first, UN/LOCODEs below
  const [airports, setAirports] = useState([]);
  useEffect(() => {
    if (transportMode !== 'A') return;
    const loadAirports = async () => setAirports(await loadAirportCodes());
    loadAirports();
  }, [transportMode]);

  const portOptions = useMemo(() => {
    const air = transportMode === 'A' ? airports : [];
    const airCodes = new Set(air.map((port) => port.portCode));
    const masterPorts = (ports || []).filter((port) => !airCodes.has(upper(port.portCode)));
    const known = new Set([...airCodes, ...masterPorts.map((port) => upper(port.portCode))]);
    return [...air, ...masterPorts, ...foreignPorts.filter((port) => !known.has(port.portCode))];
  }, [ports, foreignPorts, airports, transportMode]);

  const originCountryCode = upper(jobData.countryOfOrigin || jobData.autoField_20);
  const consignmentCountryCode = upper(jobData.countryOfConsignment || jobData.autoField_21);
  const originPortCode = upper(jobData.portOfOrigin || jobData.autoField_22);
  const shipmentPortCode = upper(jobData.portOfShipment);

  // ports of the Country of Consignment first, then of the Country of Origin, then the rest; Indian ports last
  const portsByCountry = useMemo(() => {
    const consignment = [], origin = [], others = [], indian = [];
    for (const port of portOptions) {
      const country = portCountry(port);
      if (consignmentCountryCode && country === consignmentCountryCode) consignment.push(port);
      else if (originCountryCode && country === originCountryCode) origin.push(port);
      else if (country === 'IN') indian.push(port);
      else others.push(port);
    }
    return [...consignment, ...origin, ...others, ...indian];
  }, [portOptions, consignmentCountryCode, originCountryCode]);

  const portNotes = useMemo(() => {
    const notes = [];
    const countryOfPort = (code) => (code ? portCountry(portOptions.find((port) => upper(port.portCode) === code)) : '');
    const countryLabel = (code) => countryNameIn(countries, code) || code;
    const originPortCountry = countryOfPort(originPortCode);
    const shipmentPortCountry = countryOfPort(shipmentPortCode);
    if (originPortCountry === 'IN') notes.push(`Origin Port ${originPortCode} is an Indian port - an import comes from a port abroad.`);
    else if (originPortCountry && (originCountryCode || consignmentCountryCode) && originPortCountry !== originCountryCode && originPortCountry !== consignmentCountryCode) {
      notes.push(`Origin Port ${originPortCode} is in ${countryLabel(originPortCountry)} - not the Country of Origin${originCountryCode ? ` (${countryLabel(originCountryCode)})` : ''} or of Consignment${consignmentCountryCode ? ` (${countryLabel(consignmentCountryCode)})` : ''}.`);
    }
    if (shipmentPortCountry === 'IN') notes.push(`Shipment Port ${shipmentPortCode} is an Indian port.`);
    return notes;
  }, [portOptions, originPortCode, shipmentPortCode, originCountryCode, consignmentCountryCode, countries]);

  const portName = (code) => (code ? portOptions.find((port) => upper(port.portCode) === upper(code))?.portName || '' : '');
  // typed text (not picked) keeps the code only when it is an exact name or code - the code is what is filed
  const countryCodeFor = (text) => { const typed = upper(text); return typed ? countries.find((country) => upper(country.name) === typed || upper(country.code) === typed)?.code || '' : ''; };
  const portCodeFor = (text) => { const typed = upper(text); return typed ? portOptions.find((port) => upper(port.portName) === typed || upper(port.portCode) === typed)?.portCode || '' : ''; };

  const countryCombo = (nameKey, codeKey, aliasKey, placeholder) => ({
    placeholder,
    options: countries,
    getValue: (country) => country.code,
    getLabel: (country) => country.name,
    filter: matchCountry,
    value: jobData[nameKey] ?? countryNameIn(countries, jobData[codeKey] || jobData[aliasKey]),
    onValueChange: (text) => setJobData((prev) => ({ ...prev, [nameKey]: text, [codeKey]: countryCodeFor(text), [aliasKey]: countryCodeFor(text) })),
    onSelect: (country) => setJobData((prev) => ({ ...prev, [nameKey]: country.name, [codeKey]: country.code, [aliasKey]: country.code })),
    code: { name: codeKey, readOnly: true, value: jobData[codeKey] || jobData[aliasKey] || '' },
  });

  // a port picked while Country of Consignment is blank fills it (Country of Origin decides the duty: never guessed)
  const consignmentFromPort = (prev, port) => {
    const country = portCountry(port);
    const name = countryNameIn(countries, country);
    return country && country !== 'IN' && !(prev.countryOfConsignment || prev.autoField_21) && name
      ? { countryOfConsignmentName: name, countryOfConsignment: country, autoField_21: country }
      : {};
  };
  const portCombo = (nameKey, codeKey, aliasKey, placeholder) => ({
    placeholder,
    options: portsByCountry,
    getValue: (port) => port.portCode,
    getLabel: portLabel,
    filter: matchPort,
    value: jobData[nameKey] ?? portName(jobData[codeKey] || (aliasKey && jobData[aliasKey])),
    onValueChange: (text) => {
      const code = portCodeFor(text);
      setJobData((prev) => ({ ...prev, [nameKey]: text, [codeKey]: code, ...(aliasKey && { [aliasKey]: code }) }));
    },
    onSelect: (port) => setJobData((prev) => ({ ...prev, ...consignmentFromPort(prev, port), [nameKey]: port.portName, [codeKey]: port.portCode, ...(aliasKey && { [aliasKey]: port.portCode }) })),
  });

  const changeJobDate = (value) => {
    const today = todayInIndia();
    if (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < EARLIEST_JOB_DATE)) return;
    if (value && value > today) { toast.error('Job Date cannot be after today'); return; }
    setJobData((prev) => ({ ...prev, jobDate: value || today }));
  };
  const setExBondField = (key) => (value) => setJobData((prev) => ({ ...prev, [key]: value }));
  const yesNoWithModal = (key, openModal) => (value) => {
    const flag = value || 'N';
    setJobData((prev) => ({ ...prev, [key]: flag }));
    if (flag === 'Y') openModal(true);
  };

  const importerBranchSrNo = firstFilled(jobData.branchSrNo, jobData.autoField_48);
  const importerBranchOptions = [
    ...importerBranches.map((branch) => ({ value: String(branch.branchSrNo), label: `${branch.branchSrNo} - ${branch.branchName || branch.city}` })),
    ...(importerBranchSrNo && !importerBranches.some((branch) => String(branch.branchSrNo) === importerBranchSrNo) ? [{ value: importerBranchSrNo, label: `${importerBranchSrNo} (on this job)` }] : []),
  ];
  const subagentBranchOptions = subagentBranches.map((branch) => ({ value: String(branch.branchSrNo), label: `${branch.branchSrNo} - ${branch.branchName || branch.city}` }));

  return (
    <>
      <FieldGrid className="tw:rounded-sm tw:border tw:border-border tw:bg-page tw:px-2 tw:py-1.5">
        <Field half label="Shipment Mode" required>
          <SelectBox required className="tw:w-full tw:font-semibold" options={SHIPMENT_MODES} value={transportMode} onValueChange={setTransportMode} />
        </Field>
        <Field label="BE Type [H/W/X]" required>
          <SelectBox required className="tw:w-full tw:font-semibold" options={BE_TYPES} value={beType}
            onValueChange={(value) => { setBeType(value); if (value.toUpperCase() === 'W') setIsWarehouseModalOpen(true); }} />
        </Field>
        <Field label="Job Date" required>
          <DateInput name="jobDate" required value={isoDate(jobData.jobDate)} onValueChange={changeJobDate} />
        </Field>
        <Field label="CHA Details" required>
          <ComboInput name="chaCode" required placeholder="Select from CHA Master" title="CHA Master (Settings) - NAME - CODE"
            options={chaList.map((cha) => `${cha.chaName} - ${cha.chaCode}`)}
            value={jobData.chaCode || jobData.autoField_3 || ''} onValueChange={setField('chaCode')} />
        </Field>
        {beType === 'X' && (
          <>
            <span className={cn(gridSpan(5), 'tw:pt-1 tw:text-entry tw:font-bold tw:text-head')}>Ex-Bond of WH BE{jobData.inBondJobNo ? ` (job ${jobData.inBondJobNo})` : ''}</span>
            {EX_BOND_FIELDS.map(({ key, label, maxLength, digitsOnly, isDate, half }) => (
              <Field key={key} half={half} label={label} required>
                {isDate ? (
                  <DateInput name={key} required value={isoDate(jobData[key])} onValueChange={setExBondField(key)} />
                ) : digitsOnly ? (
                  <NumberInput name={key} required decimals={0} maxLength={maxLength} value={jobData[key] || ''} onValueChange={setExBondField(key)} />
                ) : (
                  <Input name={key} required maxLength={maxLength} value={jobData[key] || ''} onChange={(e) => setExBondField(key)(e.target.value.toUpperCase())} />
                )}
              </Field>
            ))}
          </>
        )}
      </FieldGrid>

      <Section title="Importer Details" bodyClassName={fieldGridClass()}>
        <Field label="Location" required>
          <RichPortSelect ports={ports} jobData={jobData} setJobData={setJobData} />
        </Field>
        <Field half label="Govt. IEC">
          <FlagInput name="autoField_46" value={jobData.autoField_46 || 'N'} onValueChange={(value) => setField('autoField_46')(value || 'N')} />
        </Field>

        <Field label="IEC Name" required>
          <RichPartySelect parties={parties} jobData={jobData} setJobData={setJobData} masters={masters} />
        </Field>
        <Field half label="IEC Code" required>
          <Input name="iecCode" required value={jobData.iecCode || jobData.autoField_5 || ''} onChange={handleChange} />
        </Field>
        <Field label="Branch Sr. No." required>
          <SelectBox name="branchSrNo" required clearable clearLabel="Select Branch" placeholder="Select Branch" className="tw:w-full"
            options={importerBranchOptions} value={importerBranchSrNo}
            onValueChange={(value) => handleImporterBranchChange({ target: { name: 'branchSrNo', value } })} />
        </Field>

        <Field label="Address 1" required>
          <Input name="address1" required value={jobData.address1 || jobData.autoField_6 || ''} onChange={handleChange} />
        </Field>
        <Field label="Address 2">
          <Input name="address2" value={jobData.address2 || jobData.autoField_7 || ''} onChange={handleChange} />
        </Field>

        <Field label="City" required>
          <Input name="city" required value={jobData.city || jobData.autoField_8 || ''} onChange={handleChange} />
        </Field>
        <Field label="State" required>
          <ComboInput name="state" required options={states} getValue={(state) => state.stateName} getLabel={(state) => `${state.stateCode} - GST ${state.taxCode}`}
            value={jobData.state || jobData.autoField_9 || ''} onValueChange={setField('state')} />
        </Field>
        <Field half label="Pin" required>
          <Input name="pin" required value={jobData.pin || jobData.autoField_10 || ''} onChange={handleChange} />
          <PinSuggest jobData={jobData} handleChange={handleChange} />
        </Field>
        <Field half label="AD Code" hint={FILLED_FROM_MASTER}>
          <Input name="aeoCode" value={jobData.aeoCode || jobData.autoField_49 || ''} onChange={handleChange} />
        </Field>

        <Field label="CTX Type" required>
          <SelectBox name="autoField_50" required clearable clearLabel="Select" placeholder="Select" className="tw:w-full"
            options={CTX_OPTIONS} value={ctxCode(jobData.autoField_50)} onValueChange={setField('autoField_50')} />
        </Field>
        <Field label="CTX State" required>
          <ComboInput name="autoField_11" required options={states} getValue={(state) => state.stateName} getLabel={(state) => `${state.stateCode} - GST ${state.taxCode}`}
            value={jobData.autoField_11 || ''} onValueChange={setField('autoField_11')} />
        </Field>
        <Field half label="State Code" required>
          <ComboInput name="autoField_12" required options={states} getValue={(state) => state.taxCode} getLabel={(state) => state.stateName}
            value={jobData.autoField_12 || ''} onValueChange={setField('autoField_12')} />
        </Field>
        <Field label="Registration No" required>
          <Input name="autoField_13" required value={jobData.autoField_13 || ''} onChange={handleChange} />
        </Field>
      </Section>

      <Section title="SubAgent Details" bodyClassName={fieldGridClass()}>
        <Field half label="SubAgent">
          <FlagInput value={subAgent} onValueChange={(value) => setSubAgent(value || 'N')} />
        </Field>
        {subAgent === 'Y' && (
          <>
            <Field label="SubAgent Name" required>
              <RichPartySelect parties={parties} jobData={jobData} setJobData={setJobData} type="SUBAGENT" masters={masters} />
            </Field>
            <Field label="SubAgent Branch"
              hint={subagentBranches.length ? 'Branch of the sub-agent as in its party master' : 'Pick the sub-agent first - its branches come from the party master'}>
              <SelectBox name="subagentBranchSrNo" clearable clearLabel="Select Branch" placeholder="Select Branch" className="tw:w-full"
                options={subagentBranchOptions} value={jobData.subagentBranchSrNo || ''}
                onValueChange={(value) => handleSubagentBranchChange({ target: { name: 'subagentBranchSrNo', value } })} />
            </Field>
            <Field label="SubAgent Address" hint={FILLED_FROM_MASTER}>
              <Input name="subagentAddress" placeholder="SUBAGENT ADDRESS" value={jobData.subagentAddress || ''} onChange={handleChange} />
            </Field>
          </>
        )}
      </Section>

      <Section title="Shipment Details" bodyClassName={fieldGridClass()}>
        <Field label="User Job No">
          <Input name="userJobNo" placeholder="USER JOB NO" value={jobData.userJobNo || ''} onChange={handleChange} />
        </Field>
        <Field half label="Port Code" required>
          <ComboInput name="portCode" required placeholder="PORT CODE" options={ports || []} getValue={(port) => port.portCode} getLabel={(port) => port.portName}
            value={jobData.portCode || ''} onValueChange={setField('portCode')} />
        </Field>
        <Field half label="Trans. Mode">
          <Input name="trans" placeholder="TRANS" value={jobData.trans || ''} onChange={handleChange} />
        </Field>

        <NameCodeField label="Country Of Origin" required {...countryCombo('countryOfOriginName', 'countryOfOrigin', 'autoField_20', 'COUNTRY OF ORIGIN')} />
        <NameCodeField label="Origin Port" required {...portCombo('portOfOriginName', 'portOfOrigin', 'autoField_22', 'PORT OF ORIGIN')}
          code={{ name: 'portOfOrigin', readOnly: true, value: jobData.portOfOrigin || jobData.autoField_22 || '' }} />
        {/* ICES: the origin port is where the goods come from, the shipment port is where they were loaded */}
        <NameCodeField label="Shipment Port" {...portCombo('portOfShipmentName', 'portOfShipment', undefined, 'PORT OF SHIPMENT')}
          code={{
            name: 'portOfShipment', maxLength: 6, title: 'Blank = the Origin Port is filed as the port of shipment', value: jobData.portOfShipment || '',
            onChange: (e) => { const code = e.target.value.toUpperCase(); setJobData((prev) => ({ ...prev, portOfShipment: code, portOfShipmentName: portName(code) })); },
          }} />

        <NameCodeField label="Country Of Consignment" required {...countryCombo('countryOfConsignmentName', 'countryOfConsignment', 'autoField_21', 'COUNTRY OF CONSIGNMENT')} />
        <Field half label="Bond">
          <FlagInput value={jobData.bond || 'N'} onValueChange={yesNoWithModal('bond', setIsBondModalOpen)} onPopup={() => setIsBondModalOpen(true)} />
        </Field>
        <Field half label="Certificate">
          <FlagInput value={jobData.certificate || 'N'} onValueChange={yesNoWithModal('certificate', setIsCertModalOpen)} onPopup={() => setIsCertModalOpen(true)} />
        </Field>
        {/* the port warnings take a whole line under the port boxes */}
        {portNotes.length > 0 && <p className={cn(gridSpan(5), 'tw:m-0 tw:text-[11px] tw:text-warning')}>{portNotes.join('  ')}</p>}
      </Section>
    </>
  );
}

// ICEGATE: "PIN is mandatory". The PINs known for the same IEC + branch are offered, never filled on their own
// (iCAFFE's own data sometimes has two PINs for one address).
function PinSuggest({ jobData, handleChange }) {
  const pin = String(jobData.pin || jobData.autoField_10 || '').trim();
  const iec = String(jobData.iecCode || jobData.autoField_5 || '').trim();
  const branchSrNo = String(jobData.branchSrNo ?? jobData.autoField_48 ?? '').trim();
  const address1 = String(jobData.address1 || jobData.autoField_6 || '').trim();
  const state = String(jobData.state || jobData.autoField_9 || '').trim();
  const needsPin = !/^[1-9]\d{5}$/.test(pin) && !!iec;
  const [knownPins, setKnownPins] = useState([]);

  useEffect(() => {
    if (!needsPin) { setKnownPins([]); return undefined; }
    let current = true;
    const loadKnownPins = async () => {
      try {
        const response = await jobEntryApi.pinSuggestions({ iec, branchSrNo: branchSrNo || '0', address1, state, jobId: String(jobData.id || '') });
        if (current) setKnownPins(response?.success && Array.isArray(response.data) ? response.data : []);
      } catch {
        if (current) setKnownPins([]);
      }
    };
    loadKnownPins();
    return () => { current = false; };
  }, [needsPin, iec, branchSrNo, address1, state, jobData.id]);

  if (!needsPin || !knownPins.length) return null;

  const pinDetails = (known) => [
    known.stateOk === false ? `not a ${state || 'state'} PIN` : '',
    known.master ? 'Party master' : '',
    known.jobs ? `${known.jobs} job${known.jobs > 1 ? 's' : ''}` : '',
    known.sameAddress ? `${known.sameAddress} same address` : '',
  ].filter(Boolean).join(' · ');

  const items = [
    ...knownPins.map((known) => ({
      label: known.pin,
      note: pinDetails(known),
      tone: known.stateOk === false ? 'danger' : undefined,
      onSelect: () => handleChange({ target: { name: 'pin', value: known.pin } }),
    })),
    { separator: true },
    { heading: 'Check the PIN against the importer branch address before filing' },
  ];

  return (
    <ActionMenu align="end" items={items}
      trigger={<Button size="sm" variant="warning" title="PINs used before for this importer and branch">Known PINs ({knownPins.length})</Button>} />
  );
}
