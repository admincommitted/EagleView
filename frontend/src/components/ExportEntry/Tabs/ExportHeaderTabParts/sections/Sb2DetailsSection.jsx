import { Fragment, useRef } from 'react';
import { Button, ComboInput, DateInput, Field, fieldGridClass, FlagInput, focusFromPopup, Input, Section, SelectBox } from '@/components/ui';
import { TextField } from '../helpers';
import { includesText, UQC_LIST } from '../headerLists';

const NO_YES = ['No', 'Yes'];
const YES_NO_SWITCH = ['N', 'Y'];
const SEAL_TYPES = ['A', 'S', 'W'];
const PACKAGED_CARGO = [{ value: 'P', label: 'P - Packaged' }];
// ICEGATE codes; an air SB takes only P
const SEA_CARGO = [
  ...PACKAGED_CARGO,
  { value: 'C', label: 'C - Containerised' },
  { value: 'CP', label: 'CP - Containerised & Packaged' },
  { value: 'LB', label: 'LB - Liquid Bulk' },
  { value: 'DB', label: 'DB - Dry Bulk' },
];

const MODE_TEXT = {
  SEA: { units: 'No Of Containers', unitPkgs: 'Total Pkgs in MBL', masterNo: 'MBL No', masterDate: 'MBL Date', houseNo: 'HBL No', houseDate: 'HBL Date', carrier: 'Vessel Name' },
  AIR: { units: 'No Of ULDs', unitPkgs: 'Total Pkgs in MAWB', masterNo: 'MAWB No', masterDate: 'MAWB Date', houseNo: 'HAWB No', houseDate: 'HAWB Date', carrier: 'Airline Name' },
  OTHER: { units: 'No Of ULDs', unitPkgs: 'Total Pkgs in MAWB', masterNo: 'LWB No', masterDate: 'LWB Date', houseNo: 'Truck No', houseDate: 'Truck Date', carrier: 'Transporter Name' },
};

const isoDay = (value) => {
  const match = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(String(value || ''));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : '';
};

// 6 boxes per line; weights, counts and units take half a box (field-half), the long ones two (field-span-2)
const fieldsFor = (text) => [
  { name: 'autoField_17', label: 'Loose Pkgs', className: 'field-half' },
  { name: 'autoField_18', label: 'Gross Wt.', className: 'field-half' },
  { name: 'autoField_19', label: 'Net Wt.', className: 'field-half' },
  { name: 'grWtUnit', special: 'uqc', className: 'field-half' },
  { name: 'sealType', special: 'sealType' },
  { name: 'autoField_20', label: text.units, className: 'field-half' },
  { name: 'autoField_21', label: text.unitPkgs },
  { name: 'transshipperCode', label: 'TransShipper Cd', placeholder: 'TRANSSHIPPER CODE' },
  { name: 'gatewayPort', special: 'gatewayPort' },
  { name: 'warehouseCode', label: 'Warehouse Code', placeholder: 'WAREHOUSE CODE' },
  { name: 'autoField_22', label: text.masterNo, placeholder: text.masterNo.toUpperCase() },
  { name: 'autoField_23', label: text.masterDate, special: 'date' },
  { name: 'autoField_24', label: text.houseNo, placeholder: text.houseNo.toUpperCase() },
  { name: 'autoField_25', label: text.houseDate, special: 'date' },
  { name: 'carrierName', special: 'carrier' },
  { name: 'sbNumber', special: 'sbNumber' },
  { name: 'autoField_26', special: 'sbDate' },
  { name: 'epCopyNo', label: 'EP Copy No', placeholder: 'EP COPY NO' },
  { name: 'autoField_27', label: 'EP Copy Date', special: 'date' },
  { name: 'grnNo', label: 'GRN No', placeholder: 'GRN NO' },
  { name: 'poNo', label: 'PO No.', placeholder: 'PO NO.' },
  { name: 'serviceType', label: 'Service Type', placeholder: 'SERVICE TYPE' },
  { name: 'headDesc', label: 'Head Desc', placeholder: 'HEAD DESC' },
  { name: 'referenceNo1', label: 'Refernce No1', placeholder: 'REFERENCE NO1' },
  { name: 'packingDetails', special: 'packing' },
  { name: 'containerDetails', special: 'containers' },
  { name: 'referenceNo2', label: 'Refernce No2', placeholder: 'REFERENCE NO2' },
  { name: 'etpDetails', special: 'etp', className: 'field-half' },
];

// Y opens the window; while it says Y, Tab out of the switch opens it too (once - after that Tab moves on). The button
// opens it by mouse and is no Tab stop. Coming back to the switch (a click, Tab / Shift+Tab into it) lets Tab open it again.
function WindowSwitch({ label, flag, onFlagChange, onOpen, buttonText, title, className }) {
  const shown = useRef(false);
  const changeFlag = (value) => {
    shown.current = String(value || '').toUpperCase() === 'Y';
    onFlagChange(value);
  };
  const tabOpens = (event) => {
    if (event.key !== 'Tab' || event.shiftKey || flag !== 'Y' || shown.current) return;
    event.preventDefault();
    shown.current = true;
    onOpen();
  };
  const rearm = (event) => {
    // the cursor a closing window or the closing Y/N list gives back is not the user coming back
    if (event.type === 'focus' && (focusFromPopup(event) || event.relatedTarget?.closest?.('[role="listbox"]'))) return;
    shown.current = false;
  };
  return (
    <Field label={label} className={className}>
      <SelectBox className="tw:w-[54px] tw:shrink-0" options={YES_NO_SWITCH} value={flag === 'Y' ? 'Y' : 'N'} onValueChange={changeFlag} onKeyDown={tabOpens}
        onFocus={rearm} onPointerDown={rearm} />
      <Button size="sm" variant="secondary" tabIndex={-1} title={title} onClick={onOpen}>{buttonText}</Button>
    </Field>
  );
}

function UqcField({ label, name, ctx, className }) {
  const { exportData, setField, uqcs } = ctx;
  return (
    <Field label={label} className={className}>
      <ComboInput placeholder="UQC" options={uqcs} {...UQC_LIST} value={exportData[name] || ''} onValueChange={setField(name)} onSelect={(uqc) => setField(name)(uqc.uqcCode)} />
    </Field>
  );
}

function specialFieldsFor(ctx, text) {
  const {
    exportData, setExportData, setField, handleChange, shipmentMode, indianPorts, vessels, airlines,
    packingFlag, containerFlag, etpFlag, packingList, containerList, changePackingFlag, changeContainerFlag, changeEtpFlag,
    setIsPackingModalOpen, setIsContainerModalOpen,
  } = ctx;
  const isSea = shipmentMode === 'SEA';
  const carrierName = (carrier) => (isSea ? carrier.vesselName : carrier.name);

  return {
    uqc: (className) => <UqcField label="Unit" name="grWtUnit" ctx={ctx} className={className} />,
    sealType: (className) => (
      <Field label="Seal Type [A/S/W]" className={className}>
        <SelectBox clearable clearLabel="Select" placeholder="Select" className="tw:w-full" options={SEAL_TYPES} value={exportData.sealType || ''} onValueChange={setField('sealType')} />
      </Field>
    ),
    gatewayPort: (className) => (
      <Field label="Gateway Port" className={className}>
        <ComboInput placeholder="GATEWAY PORT" options={indianPorts} getValue={(port) => port.portCode} getLabel={(port) => port.portName}
          filter={(port, query) => includesText(port.portName, query) || includesText(port.portCode, query)}
          value={exportData.gatewayPort || ''} onValueChange={setField('gatewayPort')} onSelect={(port) => setField('gatewayPort')(port.portCode)} />
      </Field>
    ),
    date: (name, label, className) => (
      <Field label={label} className={className}>
        <DateInput name={name} value={exportData[name] || ''} onChange={handleChange} />
      </Field>
    ),
    carrier: (className) => (
      <Field label={text.carrier} className={className}>
        <ComboInput placeholder={text.carrier.toUpperCase()} options={isSea ? vessels : airlines} getValue={carrierName} getLabel={() => ''}
          filter={(carrier, query) => includesText(carrierName(carrier), query)}
          value={exportData.carrierName || ''} onValueChange={setField('carrierName')} onSelect={(carrier) => setField('carrierName')(carrierName(carrier))} />
      </Field>
    ),
    // one SB No for the whole system: SB Track / ICEGATE fill sbNo, the job list and dashboard read it
    sbNumber: (className) => (
      <Field label="SB Number" className={className}>
        <Input name="sbNumber" placeholder="SB NUMBER" maxLength={10} value={exportData.sbNo || exportData.sbNumber || ''}
          onChange={(event) => { const sbNo = event.target.value.replace(/\D/g, ''); setExportData((prev) => ({ ...prev, sbNo, sbNumber: sbNo })); }} />
      </Field>
    ),
    sbDate: (className) => (
      <Field label="SB Date" className={className}>
        <DateInput name="autoField_26" value={isoDay(exportData.autoField_26 || exportData.sbDate)}
          onValueChange={(sbDate) => setExportData((prev) => ({ ...prev, autoField_26: sbDate, sbDate }))} />
      </Field>
    ),
    packing: (className) => (
      <WindowSwitch label="Packing Details" className={className} flag={packingFlag} onFlagChange={changePackingFlag} onOpen={() => setIsPackingModalOpen(true)}
        title="Open packing details" buttonText={packingList.length ? `${packingList.length} row(s)` : 'Open'} />
    ),
    containers: (className) => (
      <WindowSwitch label={isSea ? 'Container Details' : 'ULD Details'} className={className} flag={containerFlag} onFlagChange={changeContainerFlag} onOpen={() => setIsContainerModalOpen(true)}
        title="Open the list" buttonText={containerList.length ? `${containerList.length} ${isSea ? 'cont.' : 'ULD'}` : 'Open'} />
    ),
    etp: (className) => (
      <Field label="ETP Details" className={className}>
        <FlagInput value={etpFlag} onValueChange={changeEtpFlag} />
      </Field>
    ),
  };
}

// Marks No + Show Marks button share one track so row 1 stays compact, followed by Checklist Only
function MarksFields({ exportData, handleChange, setIsMarksNoModalOpen }) {
  return (
    <>
      <div className="field-span-2 tw:flex tw:items-start tw:gap-1.5">
        <Field label="Marks No" className="tw:min-w-0 tw:flex-1">
          <Input name="autoField_16" value={exportData.autoField_16 || ''} onChange={handleChange} />
        </Field>
        <div className="tw:flex tw:h-[34px] tw:shrink-0 tw:items-center tw:pt-2">
          <Button variant="default" size="sm" onClick={() => setIsMarksNoModalOpen(true)}>Show Marks</Button>
        </div>
      </div>
      <Field label="Checklist Only (Not in Flat File)" span={2}>
        <Input name="thisDisplayOnlyInChecklistNotInCustomFlatFile" className="tw:text-muted-foreground" title="Shown only on the checklist, not sent to Customs"
          placeholder="THIS DISPLAY ONLY IN CHECKLIST NOT IN CUSTOM FLAT FILE." value={exportData.thisDisplayOnlyInChecklistNotInCustomFlatFile || ''} onChange={handleChange} />
      </Field>
    </>
  );
}

export default function Sb2DetailsSection({ ctx }) {
  const { exportData, handleChange, setField, shipmentMode, factoryStuffed, changeFactoryStuffed, setIsMarksNoModalOpen } = ctx;
  const text = MODE_TEXT[shipmentMode] || MODE_TEXT.OTHER;
  const specialFields = specialFieldsFor(ctx, text);
  const drawField = ({ special, ...field }) => {
    if (special === 'date') return specialFields.date(field.name, field.label, field.className);
    if (special) return specialFields[special](field.className);
    return <TextField {...field} exportData={exportData} onChange={handleChange} />;
  };

  return (
    <Section title="SB2 Details" bodyClassName={fieldGridClass()}>
      {/* goes to the SB JSON as stuffModel.sampleAccompanied */}
      <Field half label="Sample Accomp.">
        <SelectBox className="tw:w-full" options={NO_YES} value={/^Y/i.test(String(exportData.autoField_32 || '')) ? 'Yes' : 'No'} onValueChange={setField('autoField_32')} />
      </Field>
      <Field half label="Factory Stuffed">
        <SelectBox className="tw:w-full" options={NO_YES} value={factoryStuffed} onValueChange={changeFactoryStuffed} />
      </Field>
      <Field label="Nature Of Cargo" required>
        <SelectBox required clearable clearLabel="Select" placeholder="Select" className="tw:w-full" options={shipmentMode === 'AIR' ? PACKAGED_CARGO : SEA_CARGO}
          value={exportData.natureOfCargo || ''} onValueChange={setField('natureOfCargo')} />
      </Field>
      <TextField label="Total Pkgs" name="autoField_14" className="field-half" exportData={exportData} onChange={handleChange} />
      <UqcField label="Unit" name="pkgsUnit" ctx={ctx} className="field-half" />

      <MarksFields exportData={exportData} handleChange={handleChange} setIsMarksNoModalOpen={setIsMarksNoModalOpen} />

      {fieldsFor(text).map((field) => <Fragment key={field.name}>{drawField(field)}</Fragment>)}
    </Section>
  );
}
