import { ArrowUpDown, CheckSquare, Copy, Pencil, RefreshCw, Settings2, Trash2, X } from 'lucide-react';
import { Button, ComboInput, Field, fieldGridClass, FlagInput, Input, NumberInput, Section } from '@/components/ui';

export default function ThirdPartyDetailsSection({ ctx }) {
  const { masters, handleArrangeSerial, handleClear, handleDelete, handleDeleteMultiple, handleDuplicateInvoice, handleInvoiceFieldChange, handleModify, handleSave, invoiceFormData, setInvoiceFormData, showAdditionalDetails, showAeoDetails, showThirdPartyDetails } = ctx;
  const form = invoiceFormData || {};
  const setField = (name) => (value) => handleInvoiceFieldChange({ target: { name, value } });
  const text = (name, props = {}) => <Input name={name} value={form[name] || ''} onChange={handleInvoiceFieldChange} {...props} />;
  const country = (name) => (
    <ComboInput name={name} upper placeholder="Country" options={masters?.countries || []} getValue={(option) => option.code} getLabel={(option) => option.name}
      value={form[name] || ''} onValueChange={setField(name)} />
  );
  const toggleOther = () => setInvoiceFormData((previous) => ({ ...previous, additionalDetailsFlag: showAdditionalDetails ? '' : 'Y' }));
  const docFields = (title, noKey, dateKey) => (
    <>
      <Field label={`${title} No`}>{text(noKey, { placeholder: 'No' })}</Field>
      <Field label={`${title} Date`}>{text(dateKey, { placeholder: 'Date' })}</Field>
    </>
  );

  return (
    <>
      {(showThirdPartyDetails || showAeoDetails || showAdditionalDetails) && (
        <div className="tw:mt-2 tw:flex tw:flex-col tw:gap-3 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:p-3">
          {showThirdPartyDetails && (
            <Section title="Third Party Details" bodyClassName={fieldGridClass()}>
              <Field label="Name">{text('thirdPartyName', { placeholder: 'Name' })}</Field>
              <Field label="Address1">{text('thirdPartyAddress1')}</Field>
              <Field label="Address2">{text('thirdPartyAddress2', { placeholder: 'Address2' })}</Field>
              <Field label="City">{text('thirdPartyCity', { placeholder: 'City' })}</Field>
              <Field label="Sub-Division">{text('thirdPartyCntrySubDvsn', { placeholder: 'Sub-division' })}</Field>
              <Field label="Pin">{text('thirdPartyPin', { placeholder: 'Pin' })}</Field>
              <Field label="Country">{country('thirdPartyCountryCode')}</Field>
              <Field label="Terms Place">{text('termsPlace', { placeholder: 'Terms place' })}</Field>
            </Section>
          )}

          {showAeoDetails && (
            <Section title="AEO Details" bodyClassName={fieldGridClass()}>
              <Field label="AEO Code">{text('authorizedEconomicOperatorCode', { placeholder: 'AEO code' })}</Field>
              <Field label="AEO Country">{country('authorizedEconomicOperatorCountry')}</Field>
              <Field label="AEO Role">{text('authorizedEconomicOperatorRole', { placeholder: 'AEO role' })}</Field>
            </Section>
          )}

          {showAdditionalDetails && (
            <Section title="Additional Details" bodyClassName={fieldGridClass()}>
              <Field label="Revenue (%)"><NumberInput name="revenuePercent" value={form.revenuePercent || ''} onValueChange={setField('revenuePercent')} /></Field>
              <Field label="Revenue Deposit On [Ass. Val/Duty/Both]" hint="A = assessable value, D = duty, B = both">
                <FlagInput allowed="ADB" name="revenueDepositOn" value={form.revenueDepositOn || ''} onValueChange={setField('revenueDepositOn')} />
              </Field>
              <Field label="Description">{text('additionalDescription', { placeholder: 'Description' })}</Field>
              <Field label="Relationship [B/W Buyer & Seller]">{text('buyerSellerRelationship')}</Field>
              <Field label="Hand Carriage [Y/N]">
                <FlagInput name="handCarriage" value={form.handCarriage || ''} onValueChange={setField('handCarriage')} />
              </Field>
              {docFields('Purchase Order', 'purchaseOrderNumber', 'purchaseOrderDate')}
              {docFields('Contract', 'contractNumber', 'contractDate')}
              {docFields('Letter Of Credit', 'lcNumber', 'lcDate')}
            </Section>
          )}
        </div>
      )}

      <div className="tw:mt-auto tw:flex tw:flex-wrap tw:items-center tw:justify-center tw:gap-1.5 tw:border-t tw:border-border tw:pt-3 tw:pb-1">
        <Button variant="success" onClick={handleSave} title="Add this invoice to the job"><CheckSquare /> Save</Button>
        <Button variant="success" onClick={handleModify} title="Put the changes into the selected invoice"><Pencil /> Modify</Button>
        <Button variant="destructive" onClick={handleDelete}><X /> Delete</Button>
        <Button variant="destructive" onClick={handleDeleteMultiple} title="Delete the invoices ticked in the grid"><Trash2 /> Delete Multiple Invoice</Button>
        <Button variant="default" onClick={handleClear} title="Empty the form for a new invoice"><RefreshCw /> Clear</Button>
        <Button onClick={handleDuplicateInvoice}><Copy /> Duplicate Invoice</Button>
        <Button variant="success" onClick={handleArrangeSerial}><ArrowUpDown /> Arrange Invoice Serial No</Button>
        <Button variant={showAdditionalDetails ? 'secondary' : 'success'} onClick={toggleOther} title="Revenue deposit, description, PO / contract / LC, hand carriage"><Settings2 /> Other Details</Button>
      </div>
    </>
  );
}
