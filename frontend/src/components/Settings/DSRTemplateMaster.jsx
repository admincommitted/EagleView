import { FileText, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button, Card, Page, PageHeader } from '@/components/ui';
import useDSRTemplateMaster from './DSRTemplateMasterParts/useDSRTemplateMaster';
import TemplateConfigurationSection from './DSRTemplateMasterParts/sections/TemplateConfigurationSection';
import DatabaseFieldSelectorSection from './DSRTemplateMasterParts/sections/DatabaseFieldSelectorSection';

// the template list, drawn like the record list of the other masters (left, on top on a phone)
function TemplateList({ templates, activeId, onSelect, onAdd }) {
  return (
    <Card className="tw:flex tw:max-h-[40vh] tw:flex-col tw:gap-0 tw:overflow-hidden tw:p-0 tw:lg:max-h-none tw:lg:w-[300px] tw:lg:shrink-0">
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:border-b tw:border-border tw:p-3">
        <h3 className="tw:m-0 tw:flex tw:items-center tw:gap-2 tw:text-[13px] tw:font-bold tw:tracking-[0.5px] tw:text-head tw:uppercase">
          <FileText className="tw:size-4 tw:text-primary" /> Templates ({templates.length})
        </h3>
        <Button variant="default" size="icon" title="New template" onClick={onAdd}><Plus className="tw:size-4" /></Button>
      </div>
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-y-auto">
        {templates.map((template) => {
          const active = template.id === activeId;
          return (
            <Button
              key={template.id}
              variant="ghost"
              size="block"
              className={cn('tw:gap-3 tw:rounded-none tw:border-0 tw:border-b tw:border-l-4 tw:border-b-border tw:border-l-transparent tw:py-2.5', active && 'tw:border-l-primary tw:bg-accent')}
              onClick={() => onSelect(template.id)}
            >
              <span className={cn('tw:truncate tw:text-entry tw:font-semibold', active && 'tw:font-bold tw:text-primary')}>{template.name}</span>
            </Button>
          );
        })}
      </div>
    </Card>
  );
}

export default function DSRTemplateMaster() {
  const dsr = useDSRTemplateMaster();

  return (
    <Page className="master-screens tw:lg:h-full tw:lg:min-h-0">
      <PageHeader icon={FileText} title="DSR Template Settings" />
      <div className="tw:flex tw:flex-col tw:gap-3 tw:lg:min-h-0 tw:lg:flex-1 tw:lg:flex-row">
        <TemplateList templates={dsr.templates} activeId={dsr.activeId} onSelect={dsr.setActiveId} onAdd={dsr.handleAddTemplate} />

        <TemplateConfigurationSection
          template={dsr.activeTemplate}
          onUpdate={dsr.handleUpdateActive}
          onDelete={dsr.handleDeleteTemplate}
          onSave={dsr.handleSaveTemplate}
          onOpenFieldSelector={() => dsr.setIsModalOpen(true)}
          columnHandlers={{
            onAddColumn: dsr.handleAddColumn,
            onMoveColumn: dsr.handleMoveColumn,
            onUpdateColumn: dsr.handleUpdateColumn,
            onRemoveColumn: dsr.handleRemoveColumn,
          }}
          colorRuleHandlers={{
            onAddColorRule: dsr.handleAddColorRule,
            onUpdateColorRule: dsr.handleUpdateColorRule,
            onRemoveColorRule: dsr.handleRemoveColorRule,
          }}
        />
      </div>

      <DatabaseFieldSelectorSection
        open={dsr.isModalOpen}
        onClose={() => dsr.setIsModalOpen(false)}
        searchQuery={dsr.searchQuery}
        onSearchChange={dsr.setSearchQuery}
        selectedFieldIds={dsr.selectedFieldIds}
        onToggleField={dsr.handleToggleField}
      />
    </Page>
  );
}
