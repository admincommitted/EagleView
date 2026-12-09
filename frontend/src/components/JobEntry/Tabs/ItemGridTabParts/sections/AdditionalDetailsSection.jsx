import { ArrowUpDown, CheckSquare, Pencil, RefreshCw, X } from 'lucide-react';
import { Button, Field, fieldGridClass, Input, Section } from '@/components/ui';
import PopupFlagField from './PopupFlagField';

// The item particulars ICEGATE wants on every BE item: brand, model and end use are mandatory.
const itemParticulars = (headerOrigin) => [
  { name: 'brandName', label: 'Brand', maxLength: 20, required: true, placeholder: 'N.A. when none', title: 'Mandatory on every item - type N.A. when the goods have no brand' },
  { name: 'model', label: 'Model', maxLength: 20, required: true, placeholder: 'N.A. when none', title: 'Mandatory - N.A. when none' },
  { name: 'endUse', label: 'End use', maxLength: 20, required: true, placeholder: 'e.g. GNX200', title: 'ICEGATE end-use code, e.g. GNX200 (general), GNX100...' },
  { name: 'countryOfOrigin', label: 'Origin Ctry', maxLength: 2, half: true, placeholder: headerOrigin || 'CC', title: `Two-letter code; blank = the country of origin on the Job Header (${headerOrigin || '-'})` },
  { name: 'genericDesc', label: 'Generic description', maxLength: 60, span: 2, title: 'Generic name of the goods for ICEGATE (60 characters)' },
  { name: 'manufacturer', label: 'Manufacturer', maxLength: 50 },
  { name: 'accessories', label: 'Accessories', maxLength: 2000, span: 2, placeholder: 'accessories supplied with the item, if any' },
  { name: 'sourceCountry', label: 'Source Ctry', maxLength: 2, half: true, placeholder: 'CC', title: 'Country the goods were bought from, when different' },
  { name: 'transitCountry', label: 'Transit Ctry', maxLength: 2, half: true, placeholder: 'CC' },
];

const ITEM_ACTIONS = [
  { label: 'Save', icon: CheckSquare, variant: 'success', handler: 'handleSave' },
  { label: 'Modify', icon: Pencil, variant: 'success', handler: 'handleModify' },
  { label: 'Delete', icon: X, variant: 'destructive', handler: 'handleDelete' },
  { label: 'Delete Multiple Item', icon: X, variant: 'destructive', handler: 'handleDeleteMultiple' },
  { label: 'Arrange Item Serial No', icon: ArrowUpDown, variant: 'success', handler: 'handleArrangeItemSerial', title: 'Re-number the items of each invoice 1, 2, 3 ... in their present order' },
  { label: 'Clear', icon: RefreshCw, variant: 'default', handler: 'handleClear' },
  { label: 'Validate Job', icon: CheckSquare, variant: 'destructive', handler: 'onValidate', title: 'Check this job against the ICEGATE rules without saving or sending' },
];

export default function AdditionalDetailsSection({ ctx }) {
  const { addInMiddle, openPolicyParaModal, openPreviousBeModal, saveItemTemplate, selectedItem, setAddInMiddle, useItemTemplate, jobData, askItemHistory } = ctx;
  const headerOrigin = jobData?.autoField_20 || jobData?.countryOfOrigin || '';

  return (
    <>
      <Section title="Item Particulars (ICEGATE)" bodyClassName={fieldGridClass()}>
        {itemParticulars(headerOrigin).map((particular) => (
          <Field key={particular.name} label={particular.label} required={particular.required} span={particular.span} half={particular.half}>
            <Input name={particular.name} maxLength={particular.maxLength} required={particular.required} placeholder={particular.placeholder}
              title={particular.title} defaultValue={selectedItem[particular.name] || ''} className="tw:uppercase"
              onBlur={particular.name === 'model' ? () => askItemHistory(false) : undefined} />
          </Field>
        ))}
      </Section>

      <Section title="Additional Details" bodyClassName={fieldGridClass()}>
        <PopupFlagField half label="Policy Para" name="policyParaFlag"
          defaultValue={selectedItem.policyParaFlag || ''} onOpen={openPolicyParaModal} />
        <PopupFlagField label="Central Excise Exempt (C)" name="exciseFlag"
          defaultValue={selectedItem.exciseFlag || ''} />
        <PopupFlagField half label="Print Gen Desc" name="printGenDescFlag" defaultValue={selectedItem.printGenDescFlag || ''} />
        <PopupFlagField half label="Previous BE" name="previousBeFlag"
          defaultValue={selectedItem.previousBeFlag || ''} onOpen={openPreviousBeModal} />
        <PopupFlagField half label="FOC" name="foc" defaultValue={selectedItem.foc || 'N'} />
        <Field half label="Add In Middle"
          note={addInMiddle === 'Y' && <span className="tw:text-warning">Type the wanted Item Sr. No. in the box on the first row - later items move down</span>}>
          <Input value={addInMiddle} onChange={(event) => setAddInMiddle(event.target.value.toUpperCase())} />
        </Field>
        {/* the Item Template master (Masters > Item Template) */}
        <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:pt-2">
          <Button size="sm" onClick={saveItemTemplate} title="Save this item in the Item Template master so it can be used in any job">Add to Template</Button>
          <Button size="sm" onClick={useItemTemplate} title="Add an item from the Item Template master to this invoice">Use Template</Button>
        </div>
      </Section>

      <div className="tw:mt-auto tw:flex tw:flex-wrap tw:items-center tw:justify-center tw:gap-1.5 tw:pt-3 tw:pb-6">
        {ITEM_ACTIONS.map(({ label, icon: Icon, variant, handler, title }) => (
          <Button key={label} variant={variant} title={title} onClick={ctx[handler]}><Icon /> {label}</Button>
        ))}
      </div>
    </>
  );
}
