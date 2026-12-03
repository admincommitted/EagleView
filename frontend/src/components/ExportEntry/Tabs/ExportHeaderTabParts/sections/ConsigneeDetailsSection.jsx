import { Field, Input, Section } from '@/components/ui';
import { NameCodeField, PartySelect, TextField } from '../helpers';
import { COUNTRY_LIST } from '../headerLists';

export default function ConsigneeDetailsSection({ ctx }) {
  const { exportData, setExportData, handleChange, setField, parties, countries } = ctx;
  const countryCode = exportData.consigneeCountryCode || '';
  const consigneeInIndia = String(countryCode).toUpperCase() === 'IN';

  return (
    <Section title="Consignee Details" bodyClassName="tw:grid tw:grid-cols-1 tw:items-start tw:gap-x-1.5 tw:gap-y-1.5 tw:sm:grid-cols-2">
      <Field label="Consignee Name" required>
        <PartySelect type="CONSIGNEE" parties={parties} exportData={exportData} setExportData={setExportData} />
      </Field>
      <TextField label="Address 1" name="consigneeAddress1" required exportData={exportData} onChange={handleChange} />
      <TextField label="Address 2" name="consigneeAddress2" exportData={exportData} onChange={handleChange} />
      <TextField label="Address 3" name="consigneeAddress3" exportData={exportData} onChange={handleChange} />
      <TextField label="Address 4" name="consigneeAddress4" exportData={exportData} onChange={handleChange} />
      <NameCodeField label="Country" placeholder="Country" options={countries} {...COUNTRY_LIST}
        value={exportData.consigneeCountry || ''} onValueChange={setField('consigneeCountry')}
        onSelect={(country) => setExportData((prev) => ({ ...prev, consigneeCountry: country.name, consigneeCountryCode: country.code }))}
        code={<Input name="consigneeCountryCode" readOnly aria-invalid={consigneeInIndia} className="tw:w-[36px] tw:flex-none" value={countryCode}
          title={consigneeInIndia ? 'Consignee of an export is abroad - check the country' : ''} />} />
    </Section>
  );
}
