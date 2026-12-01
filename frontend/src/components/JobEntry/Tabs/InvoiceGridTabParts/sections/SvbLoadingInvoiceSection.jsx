import { useMemo } from 'react';
import { DateInput, Field, FieldGrid, FlagInput, Input, Modal, NumberInput, SearchSelect, Textarea } from '@/components/ui';

const CONDITION_LINES = [1, 2, 3, 4, 5];
const ADDRESS_LINES = [1, 2, 3];

function AddressFields({ prefix, countryKey, form, onChange, onCountryChange, countryOptions }) {
  const valueOf = (key) => form[`${prefix}${key}`] ?? '';
  return (
    <FieldGrid>
      <Field label="Name">
        <Input name={`${prefix}Name`} value={valueOf('Name')} onChange={onChange} placeholder="Name" />
      </Field>
      {ADDRESS_LINES.map((line) => (
        <Field key={line} label={`Address${line}`}>
          <Input name={`${prefix}Address${line}`} value={valueOf(`Address${line}`)} onChange={onChange} placeholder={`Address${line}`} />
        </Field>
      ))}
      <Field label="Country">
        <SearchSelect options={countryOptions} value={form[countryKey] ?? ''} onValueChange={onCountryChange} placeholder="Country" allowCustom />
      </Field>
      <Field label="Pin">
        <Input name={`${prefix}Pin`} value={valueOf('Pin')} onChange={onChange} />
      </Field>
    </FieldGrid>
  );
}

export default function SvbLoadingInvoiceSection({ ctx }) {
  const {
    handleInvoiceFieldChange, masters, invoiceFormData: form, setInvoiceFormData,
    isSvbModalOpen, setIsSvbModalOpen, isOtherInfoModalOpen, setIsOtherInfoModalOpen,
    isConditionsModalOpen, setIsConditionsModalOpen, isSellerModalOpen, setIsSellerModalOpen,
    isBrokerModalOpen, setIsBrokerModalOpen,
  } = ctx;

  const setField = (key) => (value) => setInvoiceFormData((previous) => ({ ...previous, [key]: value }));
  const countryOptions = useMemo(
    () => (masters?.countries || []).map((country) => ({ value: country.code, label: `${country.code} - ${country.name}` })),
    [masters?.countries]
  );

  const confirmSvb = () => {
    setInvoiceFormData((previous) => ({ ...previous, svbLoadingFlag: previous.svbReferenceNumber ? 'Y' : previous.svbLoadingFlag }));
    setIsSvbModalOpen(false);
  };

  const closeOnly = (setOpen) => ({ onClose: () => setOpen(false), onOk: () => setOpen(false), closeOnOutside: false });

  return (
    <>
      <Modal open={isSvbModalOpen} title="SVB Loading Invoice" width={650} onClose={() => setIsSvbModalOpen(false)} onOk={confirmSvb} closeOnOutside={false}>
        <FieldGrid>
          <Field label="Ref No." required>
            <Input required value={form.svbReferenceNumber || ''} onChange={(event) => setField('svbReferenceNumber')(event.target.value)} />
          </Field>
          <Field label="Custom House" required>
            <Input required maxLength={6} placeholder="e.g. INDEL4" value={form.customHouseCodeWhichHasImposedLoad || ''}
              onChange={(event) => setField('customHouseCodeWhichHasImposedLoad')(event.target.value.toUpperCase())} />
          </Field>
          <Field label="Date" required>
            <DateInput required value={form.svbReferenceDate || ''} onValueChange={setField('svbReferenceDate')} />
          </Field>
          <Field label="SVB load on ass. value / duty / both [A/D/B]" required hint="A = on the assessable value, D = on the duty, B = on both">
            <FlagInput allowed="ADB" required value={form.svbFlag || ''} onValueChange={setField('svbFlag')} />
          </Field>
        </FieldGrid>

        <span className="tw:mt-1.5 tw:text-entry tw:font-semibold tw:text-head">SVB load on</span>
        <FieldGrid>
          <Field label="Ass. Value (%)">
            <NumberInput value={form.svbLoadAssessableValue || ''} onValueChange={setField('svbLoadAssessableValue')} />
          </Field>
          <Field label="SVB Load Status [F/P]" hint="F = final, P = provisional">
            <FlagInput allowed="FP" value={form.whetherloadProvisionalOnAssValue || ''} onValueChange={setField('whetherloadProvisionalOnAssValue')} />
          </Field>
          <Field label="Duty (%)">
            <NumberInput value={form.svbLoadOnDuty || ''} onValueChange={setField('svbLoadOnDuty')} />
          </Field>
          <Field label="SVB Load Status [F/P]" hint="F = final, P = provisional">
            <FlagInput allowed="FP" value={form.whetherProvisionalOnDuty || ''} onValueChange={setField('whetherProvisionalOnDuty')} />
          </Field>
        </FieldGrid>
      </Modal>

      <Modal open={isOtherInfoModalOpen} title="Other Relevant Information" width={500} {...closeOnly(setIsOtherInfoModalOpen)}>
        <FieldGrid>
          <Field label="Other Relevant Information" span={5}>
            <Textarea name="otherRelevantInform" value={form.otherRelevantInform ?? ''} onChange={handleInvoiceFieldChange} className="tw:h-[150px] tw:resize-none" />
          </Field>
        </FieldGrid>
      </Modal>

      <Modal open={isConditionsModalOpen} title="Conditions of Restrictions Attached with Sale" width={600} {...closeOnly(setIsConditionsModalOpen)}>
        <FieldGrid>
          {CONDITION_LINES.map((line) => (
            <Field key={line} label={`${line}. Condition`} span={5}>
              <Input name={`conditionsAttachedWithSale${line}`} value={form[`conditionsAttachedWithSale${line}`] ?? ''} onChange={handleInvoiceFieldChange} />
            </Field>
          ))}
        </FieldGrid>
      </Modal>

      <Modal open={isSellerModalOpen} title="Seller Details" width={700} {...closeOnly(setIsSellerModalOpen)}>
        <AddressFields prefix="seller" countryKey="sellerCountryName" form={form} onChange={handleInvoiceFieldChange}
          onCountryChange={setField('sellerCountryName')} countryOptions={countryOptions} />
      </Modal>

      <Modal open={isBrokerModalOpen} title="Broker's Details" width={700} {...closeOnly(setIsBrokerModalOpen)}>
        <AddressFields prefix="broker" countryKey="brokerCountry" form={form} onChange={handleInvoiceFieldChange}
          onCountryChange={setField('brokerCountry')} countryOptions={countryOptions} />
      </Modal>
    </>
  );
}
