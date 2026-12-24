import toast from 'react-hot-toast';
import { Input, Section } from '@/components/ui';
import { indianStates, stateByName } from '@/utils/exportItemForm';
import { countryByName } from '@/utils/nameAndCode';
import { withFollowers } from '../followFields';
import { NameCodeField, PortCodeInput } from '../helpers';
import { COUNTRY_LIST, FIELD_ROW, includesText, PORT_LIST } from '../headerLists';

const STATE_LIST = {
  getValue: (state) => state.stateName,
  getLabel: (state) => `Code: ${state.taxCode}`,
  filter: (state, query) => includesText(state.stateName, query) || String(state.taxCode || '').includes(query),
};

function ReadOnlyCode({ value, width = 'tw:w-[40px]' }) {
  return <Input readOnly required className={`${width} tw:flex-none`} value={value || ''} />;
}

export default function PortDetailsSection({ ctx }) {
  const { exportData, setExportData, setField, countries, states, indianPorts, foreignPorts } = ctx;
  const countryName = (code) => countries.find((country) => country.code === code)?.name || code;
  // what is entered on the destination side is taken to the discharge side too, until that is changed by hand
  const change = (changes) => setExportData((prev) => withFollowers(prev, changes));

  const countryCombo = (nameKey, codeKey) => ({
    ...COUNTRY_LIST,
    placeholder: 'Country Name',
    options: countries,
    value: exportData[nameKey] || '',
    // the code always belongs to the name in the box: a name that is no country leaves it empty, never the old one
    onValueChange: (name) => change({ [nameKey]: name, [codeKey]: countryByName(countries, name)?.code || '' }),
    onSelect: (country) => change({ [nameKey]: country.name, [codeKey]: country.code }),
    onBlur: () => completeCountry(nameKey, codeKey),
    code: <ReadOnlyCode value={exportData[codeKey]} />,
  });
  // leaving the box: the code or the start of a name is enough when it points to one country
  const completeCountry = (nameKey, codeKey) => {
    const typed = String(exportData[nameKey] || '').trim();
    if (!typed || !countries.length) return;
    const country = countryByName(countries, typed, !exportData[codeKey]);
    if (country && (country.name !== exportData[nameKey] || country.code !== exportData[codeKey])) change({ [nameKey]: country.name, [codeKey]: country.code });
    else if (!country && !exportData[codeKey]) toast.error(`"${typed}" is not a country - pick it from the list`);
  };

  const setOriginState = (state) => setExportData((prev) => ({ ...prev, stateOriginName: state.stateName, stateOriginCode: state.taxCode }));
  const typeOriginState = (name) => setExportData((prev) => ({ ...prev, stateOriginName: name, stateOriginCode: stateByName(states, name)?.taxCode || '' }));
  const completeOriginState = () => {
    const typed = String(exportData.stateOriginName || '').trim();
    if (!typed || !states.length) return;
    const state = stateByName(states, typed, !exportData.stateOriginCode);
    if (state && (state.stateName !== exportData.stateOriginName || state.taxCode !== exportData.stateOriginCode)) setOriginState(state);
    else if (!state && !exportData.stateOriginCode) toast.error(`"${typed}" is not a state - pick it from the list`);
  };

  // a foreign port picked while its country box is empty fills the country too
  const foreignPortCombo = (nameKey, codeKey, countryNameKey, countryCodeKey) => ({
    ...PORT_LIST,
    placeholder: 'Port Name',
    options: foreignPorts,
    value: exportData[nameKey] || '',
    onValueChange: (name) => change({ [nameKey]: name }),
    onSelect: (port) => setExportData((prev) => withFollowers(prev, {
      [nameKey]: port.portName, [codeKey]: port.portCode,
      ...(!prev[countryCodeKey] && port.countryCode ? { [countryCodeKey]: port.countryCode, [countryNameKey]: countryName(port.countryCode) } : {}),
    })),
    code: <PortCodeInput name={codeKey} exportData={exportData} setExportData={setExportData} />,
  });

  return (
    <Section variant="panel" title="Port Details">
      <div className={FIELD_ROW}>
        <NameCodeField label="Loading Port" required labelWidth="100px" {...PORT_LIST} placeholder="Port Name" options={indianPorts}
          value={exportData.loadingPortName || ''} onValueChange={setField('loadingPortName')}
          onSelect={(port) => setExportData((prev) => ({ ...prev, loadingPortName: port.portName, loadingPortCode: port.portCode }))}
          code={<PortCodeInput name="loadingPortCode" exportData={exportData} setExportData={setExportData} />} />
        <NameCodeField label="Country Of Destination" required labelWidth="150px" {...countryCombo('destCountryName', 'destCountryCode')} />
        <NameCodeField label="Destination Port" required labelWidth="110px" {...foreignPortCombo('destPortName', 'destPortCode', 'destCountryName', 'destCountryCode')} />
      </div>
      <div className={FIELD_ROW}>
        <NameCodeField label="State Origin" required labelWidth="100px" {...STATE_LIST} placeholder="State Name" options={indianStates(states)}
          value={exportData.stateOriginName || ''} onValueChange={typeOriginState} onSelect={setOriginState} onBlur={completeOriginState}
          code={<ReadOnlyCode value={exportData.stateOriginCode} width="tw:w-[60px]" />} />
        <NameCodeField label="Country Of Discharge" required labelWidth="150px" {...countryCombo('discCountryName', 'discCountryCode')} />
        <NameCodeField label="Discharge Port" required labelWidth="110px" {...foreignPortCombo('discPortName', 'discPortCode', 'discCountryName', 'discCountryCode')} />
      </div>
    </Section>
  );
}
