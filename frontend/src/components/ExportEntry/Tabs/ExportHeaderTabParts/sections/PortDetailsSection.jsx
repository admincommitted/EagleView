import { Input, Section } from '@/components/ui';
import { NameCodeField, PortCodeInput } from '../helpers';
import { COUNTRY_LIST, includesText, PORT_LIST } from '../headerLists';

const STATE_LIST = {
  getValue: (state) => state.stateName,
  getLabel: (state) => `Code: ${state.taxCode}`,
  filter: (state, query) => includesText(state.stateName, query) || String(state.taxCode || '').includes(query),
};

function ReadOnlyCode({ value, width = 'tw:w-[36px]' }) {
  return <Input readOnly required className={`${width} tw:flex-none`} value={value || ''} />;
}

export default function PortDetailsSection({ ctx }) {
  const { exportData, setExportData, setField, countries, states, indianPorts, foreignPorts } = ctx;
  const countryName = (code) => countries.find((country) => country.code === code)?.name || code;

  const countryCombo = (nameKey, codeKey) => ({
    ...COUNTRY_LIST,
    placeholder: 'Country Name',
    options: countries,
    value: exportData[nameKey] || '',
    onValueChange: setField(nameKey),
    onSelect: (country) => setExportData((prev) => ({ ...prev, [nameKey]: country.name, [codeKey]: country.code })),
    code: <ReadOnlyCode value={exportData[codeKey]} />,
  });

  // a foreign port picked while its country box is empty fills the country too
  const foreignPortCombo = (nameKey, codeKey, countryNameKey, countryCodeKey) => ({
    ...PORT_LIST,
    placeholder: 'Port Name',
    options: foreignPorts,
    value: exportData[nameKey] || '',
    onValueChange: setField(nameKey),
    onSelect: (port) => setExportData((prev) => ({
      ...prev, [nameKey]: port.portName, [codeKey]: port.portCode,
      ...(!prev[countryCodeKey] && port.countryCode ? { [countryCodeKey]: port.countryCode, [countryNameKey]: countryName(port.countryCode) } : {}),
    })),
    code: <PortCodeInput name={codeKey} exportData={exportData} setExportData={setExportData} />,
  });

  return (
    <Section title="Port Details" bodyClassName="tw:grid tw:grid-cols-1 tw:items-start tw:gap-x-1.5 tw:gap-y-1.5 tw:sm:grid-cols-2 tw:md:grid-cols-3 tw:lg:grid-cols-6">
      <NameCodeField label="Loading Port" required {...PORT_LIST} placeholder="Port Name" options={indianPorts}
        value={exportData.loadingPortName || ''} onValueChange={setField('loadingPortName')}
        onSelect={(port) => setExportData((prev) => ({ ...prev, loadingPortName: port.portName, loadingPortCode: port.portCode }))}
        code={<PortCodeInput name="loadingPortCode" exportData={exportData} setExportData={setExportData} />} />
      <NameCodeField label="Country Of Destination" required {...countryCombo('destCountryName', 'destCountryCode')} />
      <NameCodeField label="Destination Port" required {...foreignPortCombo('destPortName', 'destPortCode', 'destCountryName', 'destCountryCode')} />
      <NameCodeField label="State Origin" required {...STATE_LIST} placeholder="State Name" options={states}
        value={exportData.stateOriginName || ''} onValueChange={setField('stateOriginName')}
        onSelect={(state) => setExportData((prev) => ({ ...prev, stateOriginName: state.stateName, stateOriginCode: state.taxCode }))}
        code={<ReadOnlyCode value={exportData.stateOriginCode} width="tw:w-[46px]" />} />
      <NameCodeField label="Country Of Discharge" required {...countryCombo('discCountryName', 'discCountryCode')} />
      <NameCodeField label="Discharge Port" required {...foreignPortCombo('discPortName', 'discPortCode', 'discCountryName', 'discCountryCode')} />
    </Section>
  );
}
