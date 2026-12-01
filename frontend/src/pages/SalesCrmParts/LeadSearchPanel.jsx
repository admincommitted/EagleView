import { Button, Field, FieldGrid, Input, SelectBox } from '@/components/ui';
import { LEAD_STATUSES } from './crmFormat';

export default function LeadSearchPanel({ search, onSearch, statusFilter, onStatusFilter, loading, leadCount, leadCounts }) {
  const summary = leadCounts
    ? ` · new ${leadCounts.NEW || 0}, quoted ${leadCounts.QUOTED || 0}, won ${leadCounts.WON || 0}, lost ${leadCounts.LOST || 0}`
    : '';
  return (
    <div className="tw:flex tw:flex-col tw:gap-1.5 tw:rounded-lg tw:border tw:border-border tw:bg-page tw:px-4 tw:py-3.5">
      <FieldGrid>
        <Field label="Client / enquiry no / route / commodity">
          <Input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="e.g. Jebel Ali" />
        </Field>
        <Field label="Status">
          <SelectBox options={LEAD_STATUSES} value={statusFilter} onValueChange={onStatusFilter} placeholder="All" clearable clearLabel="All" />
        </Field>
        <div className="tw:flex tw:items-end tw:gap-2 tw:pt-2">
          <Button onClick={() => { onSearch(''); onStatusFilter(''); }}>Clear</Button>
        </div>
      </FieldGrid>
      <div className="tw:text-entry tw:text-muted-foreground">
        {loading ? 'Searching...' : `${leadCount} lead(s)`}
        {summary}
      </div>
    </div>
  );
}
