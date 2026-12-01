// Voucher type, cost category, cost centre, currency and TDS nature forms, with Cancel / Save
import { Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, FieldGrid, gridSpan } from '@/components/ui';
import { chartTabOf } from '../chartTabs';
import { CheckField, NumberField, SelectField, TextField } from '../formFields';

const BASE_TYPES = ['Receipt', 'Payment', 'Contra', 'Journal', 'Sales', 'Purchase', 'Credit Note', 'Debit Note'];
const NUMBERING_METHODS = ['Automatic', 'Manual', 'None'];
const editorOf = (setForm) => (key) => (value) => setForm((form) => ({ ...form, [key]: value }));
const idOptions = (list) => list.map((entry) => ({ value: String(entry.id), label: entry.name }));

function VoucherTypeForm({ form, setForm }) {
  const set = editorOf(setForm);
  return (
    <FieldGrid>
      <TextField label="Voucher Name" required value={form.name} onChange={set('name')} placeholder="e.g. Custom Receipt" />
      <SelectField label="Base Type" value={form.baseType} onChange={set('baseType')} options={BASE_TYPES} />
      <SelectField label="Method of Numbering" value={form.numberingMethod} onChange={set('numberingMethod')} options={NUMBERING_METHODS} />
      {form.numberingMethod === 'Automatic' && (
        <>
          <h5 className={cn('tw:m-0 tw:pt-2 tw:text-[13px] tw:font-semibold tw:text-foreground', gridSpan(5))}>Advanced Configuration (Prefix/Suffix)</h5>
          <TextField label="Prefix" value={form.prefix} onChange={set('prefix')} placeholder="e.g. REC/" />
          <NumberField label="Start No." decimals={0} value={form.startingNumber} onChange={(text) => set('startingNumber')(parseInt(text) || 1)} />
          <TextField label="Suffix" value={form.suffix} onChange={set('suffix')} placeholder="e.g. /26-27" />
        </>
      )}
    </FieldGrid>
  );
}

function CategoryForm({ form, setForm }) {
  const set = editorOf(setForm);
  return (
    <FieldGrid>
      <TextField label="Category Name" required value={form.name} onChange={set('name')} placeholder="e.g. Marketing Projects" />
      <CheckField label="Allocate Revenue Items" checked={form.allocateRevenue} onChange={set('allocateRevenue')} />
      <CheckField label="Allocate Non-Revenue Items" checked={form.allocateNonRevenue} onChange={set('allocateNonRevenue')} />
    </FieldGrid>
  );
}

function CentreForm({ form, setForm, masterData }) {
  const set = editorOf(setForm);
  return (
    <FieldGrid>
      <TextField label="Cost Centre Name" required value={form.name} onChange={set('name')} placeholder="e.g. Website Overhaul" />
      <SelectField label="Category" value={form.categoryId} onChange={set('categoryId')} options={idOptions(masterData.costCategories)} emptyLabel="-- Select Category --" />
      <SelectField label="Under (Parent Centre)" value={form.parentId} onChange={set('parentId')} options={idOptions(masterData.costCentresFlat)} emptyLabel="-- Primary --" />
    </FieldGrid>
  );
}

function CurrencyForm({ form, setForm }) {
  const set = editorOf(setForm);
  return (
    <FieldGrid>
      <TextField label="Symbol" required value={form.symbol} onChange={set('symbol')} placeholder="e.g. $" />
      <TextField label="Formal Name" required value={form.formalName} onChange={set('formalName')} placeholder="e.g. US Dollar" />
      <NumberField label="Decimal Places" decimals={0} value={form.decimalPlaces} onChange={set('decimalPlaces')} />
      <NumberField label="Standard Rate (₹)" value={form.standardRate} onChange={set('standardRate')} />
    </FieldGrid>
  );
}

function TdsNatureForm({ form, setForm }) {
  const set = editorOf(setForm);
  return (
    <FieldGrid>
      <TextField label="Nature of Payment" required value={form.name} onChange={set('name')} placeholder="e.g. Payment to Contractors" />
      <TextField label="Section" value={form.section} onChange={set('section')} placeholder="e.g. 194C" />
      <NumberField label="Rate (%)" value={form.rate} onChange={set('rate')} />
      <NumberField label="Rate (without PAN)" value={form.rateWithoutPan} onChange={set('rateWithoutPan')} />
      <NumberField label="Exemption Limit (₹)" value={form.exemptionLimit} onChange={set('exemptionLimit')} />
    </FieldGrid>
  );
}

export default function VoucherNameSection({ chart }) {
  const { activeTab, editMode, handleSave, masterData, setShowForm } = chart;
  return (
    <>
      {activeTab === 'vouchers' && <VoucherTypeForm form={chart.voucherForm} setForm={chart.setVoucherForm} />}
      {activeTab === 'categories' && <CategoryForm form={chart.categoryForm} setForm={chart.setCategoryForm} />}
      {activeTab === 'centres' && <CentreForm form={chart.centreForm} setForm={chart.setCentreForm} masterData={masterData} />}
      {activeTab === 'currencies' && <CurrencyForm form={chart.currencyForm} setForm={chart.setCurrencyForm} />}
      {activeTab === 'tds' && <TdsNatureForm form={chart.tdsForm} setForm={chart.setTdsForm} />}

      <div className="tw:mt-3 tw:flex tw:gap-3 tw:border-t tw:border-border/60 tw:pt-5">
        <Button size="lg" onClick={() => setShowForm(false)} className="tw:h-10 tw:flex-1 tw:rounded-lg tw:text-foreground/75">Cancel</Button>
        <Button variant="default" size="lg" onClick={handleSave} className="tw:h-10 tw:flex-2 tw:rounded-lg">
          <Save className="tw:size-4.5" /> {editMode ? 'Update' : 'Save'} {chartTabOf(activeTab).entryLabel}
        </Button>
      </div>
    </>
  );
}
