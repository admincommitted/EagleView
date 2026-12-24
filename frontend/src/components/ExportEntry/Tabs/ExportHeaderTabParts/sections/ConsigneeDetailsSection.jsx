import toast from 'react-hot-toast';
import { Field, Input, Section } from '@/components/ui';
import { countryByName } from '@/utils/nameAndCode';
import { NameCodeField, PartySelect, TextField } from '../helpers';
import { COUNTRY_LIST, FIELD_ROW, LEFT_LABEL, RIGHT_LABEL } from '../headerLists';

export default function ConsigneeDetailsSection({ ctx }) {
  const { exportData, setExportData, handleChange, parties, countries } = ctx;
  const countryCode = exportData.consigneeCountryCode || '';
  const consigneeInIndia = String(countryCode).toUpperCase() === 'IN';
  // the code always belongs to the name in the box (the Shipping Bill takes the code)
  const setCountry = (country) => setExportData((prev) => ({ ...prev, consigneeCountry: country.name, consigneeCountryCode: country.code }));
  const typeCountry = (name) => setExportData((prev) => ({ ...prev, consigneeCountry: name, consigneeCountryCode: countryByName(countries, name)?.code || '' }));
  const completeCountry = () => {
    const typed = String(exportData.consigneeCountry || '').trim();
    if (!typed || !countries.length) return;
    const country = countryByName(countries, typed, !countryCode);
    if (country && (country.name !== exportData.consigneeCountry || country.code !== countryCode)) setCountry(country);
    else if (!country && !countryCode) toast.error(`"${typed}" is not a country - pick it from the list`);
  };

  return (
    <Section variant="panel" title="Consignee Details">
      {/* name, the four address lines, then the country: the order in which an address is read and typed */}
      <div className={FIELD_ROW}>
        <Field label="Consignee Name" required labelWidth={LEFT_LABEL} className="tw:flex-1">
          <PartySelect type="CONSIGNEE" parties={parties} countries={countries} exportData={exportData} setExportData={setExportData} />
        </Field>
        <TextField label="Address 1" name="consigneeAddress1" required labelWidth={RIGHT_LABEL} className="tw:flex-1" exportData={exportData} onChange={handleChange} />
      </div>
      <div className={FIELD_ROW}>
        <TextField label="Address 2" name="consigneeAddress2" labelWidth={LEFT_LABEL} className="tw:flex-1" exportData={exportData} onChange={handleChange} />
        <TextField label="Address 3" name="consigneeAddress3" labelWidth={RIGHT_LABEL} className="tw:flex-1" exportData={exportData} onChange={handleChange} />
      </div>
      <div className={FIELD_ROW}>
        <TextField label="Address 4" name="consigneeAddress4" labelWidth={LEFT_LABEL} className="tw:flex-1" exportData={exportData} onChange={handleChange} />
        <NameCodeField label="Country" labelWidth={RIGHT_LABEL} placeholder="Country" options={countries} {...COUNTRY_LIST}
          value={exportData.consigneeCountry || ''} onValueChange={typeCountry} onSelect={setCountry} onBlur={completeCountry}
          code={<Input name="consigneeCountryCode" readOnly aria-invalid={consigneeInIndia} className="tw:w-[40px] tw:flex-none" value={countryCode}
            title={consigneeInIndia ? 'Consignee of an export is abroad - check the country' : ''} />} />
      </div>
    </Section>
  );
}
