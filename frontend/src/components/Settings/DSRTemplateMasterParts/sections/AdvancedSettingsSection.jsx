import { Plus, Settings, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Checkbox, Field, FieldGrid, Input, Section, SelectBox, fieldGridClass, gridSpan } from '@/components/ui';
import { CHART_FLAGS, COLOR_RULE_STATUSES, FORMAT_FLAGS, GROUP_BY_OPTIONS, ROW_COLORS } from '../dsrOptions';

const HINT = 'tw:text-[10px] tw:text-slate-500';
const CODE = 'tw:rounded tw:bg-slate-100 tw:px-1 tw:py-0.5 tw:text-slate-900';

function FlagField({ label, checked, onCheckedChange, labelClassName, note }) {
  return (
    <Field label={label} labelClassName={labelClassName} note={note}>
      <Checkbox checked={checked} onCheckedChange={(value) => onCheckedChange(value === true)} />
    </Field>
  );
}

function flagFields(flags, template, onUpdate) {
  return flags.map((flag) => (
    <FlagField
      key={flag.key}
      label={flag.label}
      labelClassName={flag.className}
      checked={flag.onByDefault ? template[flag.key] !== false : Boolean(template[flag.key])}
      onCheckedChange={(checked) => onUpdate(flag.key, checked)}
    />
  ));
}

// one colour rule: a line of the grid, its row colour shown in the colour box
function ColorRuleRow({ rule, index, onUpdateColorRule, onRemoveColorRule }) {
  return (
    <div className={fieldGridClass()} style={{ '--row-color': rule.color }}>
      <Field label="If Status is">
        <SelectBox className="tw:w-full" options={COLOR_RULE_STATUSES} value={rule.status} onValueChange={(value) => onUpdateColorRule(index, 'status', value)} />
      </Field>
      <Field label="Excel Row Color">
        <SelectBox className="tw:w-full tw:bg-(--row-color)" options={ROW_COLORS} value={rule.color} onValueChange={(value) => onUpdateColorRule(index, 'color', value)} />
      </Field>
      <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
        <Button variant="destructive" size="icon" title="Remove rule" onClick={() => onRemoveColorRule(index)}><Trash2 /></Button>
      </div>
    </div>
  );
}

export default function AdvancedSettingsSection({ template, onUpdate, onAddColorRule, onUpdateColorRule, onRemoveColorRule }) {
  const colorRules = template.colorRules || [];
  return (
    <div className="tw:flex tw:flex-col tw:gap-4 tw:rounded-lg tw:border tw:border-border tw:bg-page tw:p-4">
      <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-sm tw:text-slate-800">
        <Settings className="tw:size-4 tw:text-violet-500" /> Advanced Enterprise Settings
      </h3>

      <Section title="File Attachments & Format" bodyClassName={fieldGridClass()}>
        {flagFields(FORMAT_FLAGS, template, onUpdate)}
        <FlagField
          label="📎 Auto-Attach BOE / OOC Docs (Zip Bundle)"
          labelClassName="tw:font-semibold tw:text-indigo-700"
          note="System will scan completed jobs and attach their respective PDF documents"
          checked={Boolean(template.attachDocs)}
          onCheckedChange={(checked) => onUpdate('attachDocs', checked)}
        />
      </Section>

      <Section title="Visual Analytics & Embedded Charts" bodyClassName={fieldGridClass()}>
        {flagFields(CHART_FLAGS, template, onUpdate)}
        <span className={cn(gridSpan(5), HINT)}>Selected charts will be dynamically generated and embedded at the top of the PDF Report and Email Body.</span>
      </Section>

      <FieldGrid>
        <Field label="Data Grouping (Smart Pivot)">
          <SelectBox className="tw:w-full" options={GROUP_BY_OPTIONS} value={template.groupBy || ''} clearable clearLabel="None (Flat Standard Table)"
            placeholder="None (Flat Standard Table)" onValueChange={(value) => onUpdate('groupBy', value)} />
        </Field>

        <Field label="Smart Exclusion Rule (SQL/Logic)" span={2}
          note={(
            <span className="tw:mt-1 tw:block tw:text-[10px] tw:leading-snug tw:text-slate-500">
              Use this to prevent sending already delivered or cleared jobs in daily reports.<br />
              <strong>💡 Hint / Examples:</strong> <br />
              <code className={CODE}>Job.status != 'CLEARED'</code> (Hides cleared jobs) <br />
              <code className={CODE}>Job.customsPort == 'INNSA1' AND Job.shipmentMode == 'SEA'</code> (Filters by Port & Mode)
            </span>
          )}
        >
          <Input data-allow-text="" className="tw:font-mono tw:text-xs tw:text-slate-900"
            placeholder="e.g. Job.status != 'CLEARED' AND Job.isAmended == false (Leave empty to send all client jobs)"
            value={template.exclusionRule || ''} onChange={(event) => onUpdate('exclusionRule', event.target.value)} />
        </Field>
      </FieldGrid>

      <Section title="🎨 Excel Row Color Coding (By Status)"
        actions={<Button variant="secondary" size="sm" className="tw:text-[10px]" onClick={onAddColorRule}><Plus className="tw:size-3" /> Add Color Rule</Button>}>
        {colorRules.map((rule, index) => (
          <ColorRuleRow key={index} rule={rule} index={index} onUpdateColorRule={onUpdateColorRule} onRemoveColorRule={onRemoveColorRule} />
        ))}
        {colorRules.length === 0 && <span className={HINT}>No color rules defined. All Excel rows will have a white background.</span>}
      </Section>
    </div>
  );
}
