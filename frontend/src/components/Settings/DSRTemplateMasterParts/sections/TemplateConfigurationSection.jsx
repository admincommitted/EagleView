import { Save, Settings, Trash2 } from 'lucide-react';
import { Button, Card, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import CustomAutocomplete from '../../../CustomAutocomplete';
import { partyOptions, RECIPIENT_FIELDS, SCHEDULE_OPTIONS, WEEK_DAYS } from '../dsrOptions';
import AdvancedSettingsSection from './AdvancedSettingsSection';
import SelectedColumnsSection from './SelectedColumnsSection';

function ScheduleFields({ template, onUpdate }) {
  const scheduleType = template.scheduleType || 'MANUAL';
  return (
    <>
      <Field label="Auto-Dispatch Schedule">
        <SelectBox className="tw:w-full" options={SCHEDULE_OPTIONS} value={scheduleType} onValueChange={(value) => onUpdate('scheduleType', value)} />
      </Field>
      {scheduleType !== 'MANUAL' && (
        <>
          <Field label="Dispatch Time">
            <Input type="time" value={template.scheduleTime || '18:00'} onChange={(event) => onUpdate('scheduleTime', event.target.value)} />
          </Field>
          {scheduleType === 'WEEKLY' && (
            <Field label="Day of Week">
              <SelectBox className="tw:w-full" options={WEEK_DAYS} value={template.scheduleDay || 'Monday'} onValueChange={(value) => onUpdate('scheduleDay', value)} />
            </Field>
          )}
          {scheduleType === 'MONTHLY' && (
            <Field label="Date of Month">
              <Input type="number" min="1" max="31" placeholder="e.g. 1" value={template.scheduleDate || 1} onChange={(event) => onUpdate('scheduleDate', event.target.value)} />
            </Field>
          )}
        </>
      )}
    </>
  );
}

function RecipientFields({ template, onUpdate }) {
  return RECIPIENT_FIELDS.map((field) => (
    <Field key={field.key} label={field.label}>
      <Input data-allow-text="" className={field.inputClassName} placeholder={field.placeholder} value={template[field.key] || ''}
        onChange={(event) => onUpdate(field.key, event.target.value)} />
    </Field>
  ));
}

function EscalationFields({ template, onUpdate }) {
  return (
    <>
      <Field label="🚨 Internal Escalation Rules (Logic)" span={2}>
        <Input data-allow-text="" className="tw:border-red-300 tw:font-mono tw:text-xs tw:text-red-900" placeholder="e.g. Job.status == 'QUERY' OR Job.tatDays > 3"
          value={template.escalationRule || ''} onChange={(event) => onUpdate('escalationRule', event.target.value)} />
      </Field>
      <Field label="Manager CC / BCC Emails">
        <Input data-allow-text="" className="tw:border-red-300" placeholder="manager@company.com"
          value={template.escalationEmails || ''} onChange={(event) => onUpdate('escalationEmails', event.target.value)} />
      </Field>
    </>
  );
}

export default function TemplateConfigurationSection({ template, onUpdate, onDelete, onSave, onOpenFieldSelector, columnHandlers, colorRuleHandlers }) {
  if (!template) {
    return (
      <Card className="tw:flex tw:min-w-0 tw:flex-1 tw:items-center tw:justify-center tw:p-4 tw:text-muted-foreground">
        Select a template from the left or create a new one.
      </Card>
    );
  }

  return (
    <Card className="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-4 tw:p-4 tw:md:p-6 tw:lg:overflow-y-auto">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-2">
        <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-[15px] tw:font-bold tw:tracking-[0.5px] tw:text-head tw:uppercase">
          <span className="tw:h-[18px] tw:w-2 tw:rounded tw:bg-primary" />
          <Settings className="tw:size-5 tw:text-primary" /> Template Configuration
        </h3>
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          <Button variant="destructive" size="lg" onClick={onDelete}><Trash2 /> Delete</Button>
          <Button variant="success" size="lg" onClick={onSave}><Save /> Save Template</Button>
        </div>
      </div>

      <div className="tw:rounded-lg tw:border tw:border-border tw:bg-page tw:p-4">
        <FieldGrid>
          <Field label="Template Name">
            <Input data-allow-text="" value={template.name} onChange={(event) => onUpdate('name', event.target.value)} />
          </Field>
          <Field label="Target Client (Optional)">
            <CustomAutocomplete
              fetchUrl="/masters/parties"
              mapData={partyOptions}
              value={template.client}
              onChange={(event) => onUpdate('client', event.target.value)}
              onSelect={(option) => onUpdate('client', option.title)}
              placeholder="Search Party Master..."
            />
          </Field>
          <ScheduleFields template={template} onUpdate={onUpdate} />
          <RecipientFields template={template} onUpdate={onUpdate} />
          <EscalationFields template={template} onUpdate={onUpdate} />
        </FieldGrid>
      </div>

      <AdvancedSettingsSection template={template} onUpdate={onUpdate} {...colorRuleHandlers} />
      <SelectedColumnsSection columns={template.columns} onOpenFieldSelector={onOpenFieldSelector} {...columnHandlers} />
    </Card>
  );
}
