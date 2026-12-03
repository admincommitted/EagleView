import { CheckCircle2, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, Field, Input, Label, Section, SelectBox } from '@/components/ui';
import { mercView } from '../dgftMatch';
import { CLASS_OPTIONS, MERC_OPTIONS, PARTY_FLAGS } from '../partyMasterData';
import { ButtonCell, CheckField, PARTY_FLEX_ROW, PARTY_GRID_5, RecordTextField } from './formBits';

// ICEGATE takes 50 characters of the party name; AWB / IATA EDI keeps the first 35
const NAME_RULE = 'ICEGATE takes 50 characters; AWB / IATA EDI keeps the first 35';

export default function PartyDetailsSection({ ctx }) {
  const { formData, setFormField, setKycApproved, openDgft } = ctx;
  const nameLength = (formData.name || '').length;
  const iecRequired = Boolean(formData.iecNoReqd);
  const textField = (field, label, placeholder, extra) => (
    <RecordTextField label={label} field={field} placeholder={placeholder} record={formData} onChange={setFormField} {...extra} />
  );
  const checkField = (field, label, extra) => (
    <CheckField label={label} checked={formData[field]} onCheckedChange={(checked) => setFormField(field, checked)} {...extra} />
  );
  const nameNote = nameLength > 35 && <span className="tw:text-[10px] tw:normal-case tw:text-warning" title={NAME_RULE}>{nameLength}/50, AWB keeps 35</span>;

  return (
    <>
      <Section title="Party Type" bodyClassName="tw:flex-row tw:flex-wrap tw:items-center tw:gap-x-3 tw:gap-y-1 tw:py-0.5">
        {PARTY_FLAGS.map((flag) => (
          <Label key={flag.key} className="tw:cursor-pointer tw:gap-1.5 tw:normal-case">
            <Checkbox
              checked={Boolean(formData[flag.key])}
              onCheckedChange={(checked) => setFormField(flag.key, checked === true)}
            />
            {flag.label}
          </Label>
        ))}
      </Section>

      <Section title="Party Details">
        <div className={PARTY_FLEX_ROW}>
          <Field label="Party Name" required note={nameNote} className="tw:min-w-[180px] tw:flex-[1.5]">
            <Input required data-allow-text="" maxLength={50} title={NAME_RULE} placeholder="NAME" value={formData.name}
              className={cn(nameLength >= 50 && 'tw:ring-2 tw:ring-destructive/50')} onChange={(event) => setFormField('name', event.target.value)} />
          </Field>
          <CheckField label={<>KYC APPROVED <CheckCircle2 className="tw:inline tw:size-3.5" /></>} title="Mark as KYC Verified" labelClassName="tw:font-bold tw:text-success"
            checked={formData.kycApproved} onCheckedChange={setKycApproved} />
          {checkField('iecNoReqd', 'IEC No. Reqd.', { title: 'IEC No. Reqd.' })}
          <Field label="IEC / Tax ID / EORI" className="tw:min-w-[155px] tw:flex-1">
            <Input required={iecRequired} disabled={!iecRequired} data-allow-text="" placeholder="IEC / EORI / VAT" value={formData.taxId}
              onChange={(event) => setFormField('taxId', event.target.value)} />
          </Field>
          <ButtonCell>
            <Button variant="default" size="sm" onClick={openDgft} title="Opens the DGFT captcha here and lists all IEC branches">
              <Search /> Fetch from DGFT
            </Button>
          </ButtonCell>
        </div>

        <div className={PARTY_GRID_5}>
          <Field label="Class">
            <SelectBox required options={CLASS_OPTIONS} value={formData.classType} onValueChange={(value) => setFormField('classType', value)} />
          </Field>
          {textField('extendedName', 'Extended Name', 'EXTENDED NAME')}
          <Field label="PAN Number" hint="Optional - individuals may have only Aadhar or a passport">
            <Input data-allow-text="" placeholder="PAN NUMBER (IF ANY)" value={formData.panNumber} onChange={(event) => setFormField('panNumber', event.target.value)} />
          </Field>
          <Field label="[R]Merc / [F]Manuf">
            <SelectBox required options={MERC_OPTIONS} value={mercView(formData.mercManuf)} onValueChange={(value) => setFormField('mercManuf', value)} />
          </Field>
          {textField('rbiNumber', 'RBI Number', 'RBI NUMBER')}

          {textField('marketingPerson1', 'Marketing Person1', 'MARKETING PERSON1')}
          {textField('marketingPerson2', 'Marketing Person2', 'MARKETING PERSON2')}
          {textField('marketingPerson3', 'Marketing Person3', 'MARKETING PERSON3')}
          <Field label="Branch">
            <Input data-allow-text="" placeholder="BRANCH" />
          </Field>
          {textField('sezWarehouseCode', 'SEZ Warehouse Code', 'SEZ WAREHOUSE CODE')}
        </div>

        <div className={PARTY_FLEX_ROW}>
          {textField('insuranceRate', 'Insurance Rate(%)', 'INSURANCE RATE', { className: 'tw:w-[125px] tw:shrink-0' })}
          {textField('remarks', 'Remarks', '', { className: 'tw:min-w-[200px] tw:flex-1' })}
          {checkField('paymentDeferred', 'Payment Method Deffered?')}
          {checkField('blackList', 'Black List')}
        </div>
      </Section>
    </>
  );
}
