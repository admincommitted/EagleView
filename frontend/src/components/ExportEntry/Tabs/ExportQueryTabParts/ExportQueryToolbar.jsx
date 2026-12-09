import toast from 'react-hot-toast';
import { ChevronDown, Download, FileSpreadsheet, FileText, FolderOpen, Plus, Search } from 'lucide-react';
import { ActionMenu, Button, ComboInput, DateInput, Field, FieldGrid, FileButton, SelectBox } from '@/components/ui';
import { matchesTypeAhead, MODE_OPTIONS, NO_FILTERS, SEARCH_FIELD_OPTIONS, STATUS_OPTIONS } from './exportJobList';
import { downloadExportSample, readExportJobExcel, SAMPLE_FILES } from './exportJobExcel';

const SAMPLE_MENU = SAMPLE_FILES.map((sample) => ({
  label: sample.title,
  description: sample.note,
  icon: Download,
  onSelect: async () => {
    await downloadExportSample(sample);
    toast.success(`${sample.title} sample downloaded`);
  },
}));

// a button cell lines up with the floating boxes beside it
const BUTTON_CELL = 'tw:flex tw:flex-wrap tw:items-end tw:gap-2 tw:pt-2';

const hasFilters = (filters) => Object.keys(NO_FILTERS).some((key) => filters[key] !== NO_FILTERS[key]);

export default function ExportQueryToolbar({ jobs, filters, onFiltersChange, onSearch, onBulkLeoZip, onAction }) {
  const setFilter = (key) => (value) => onFiltersChange({ ...filters, [key]: value });
  const searchMatches = filters.searchTerm ? jobs.filter((job) => matchesTypeAhead(job, filters.searchTerm)) : [];

  const createJobFromExcel = async ([file]) => {
    if (!file) return;
    try {
      onAction('excel-job', await readExportJobExcel(file));
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-2 tw:rounded-sm tw:border tw:border-border tw:bg-background tw:px-3 tw:py-2">
      {/* the filters and Search on one line (half-width Mode and Search), the other buttons on the next */}
      <FieldGrid>
        <Field half label="Mode"><SelectBox value={filters.mode} onValueChange={setFilter('mode')} options={MODE_OPTIONS} /></Field>
        <Field label="Search Term">
          <ComboInput
            leftIcon={Search}
            listClassName="tw:min-w-72"
            placeholder="Enter Search Term..."
            options={searchMatches}
            filter={() => true}
            limit={Infinity}
            getValue={(job) => job.jobNo}
            getLabel={(job) => job.exporter}
            value={filters.searchTerm}
            onValueChange={setFilter('searchTerm')}
            onSelect={(job) => setFilter('searchTerm')(job.jobNo)}
          />
        </Field>
        <Field label="Search In"><SelectBox className="tw:w-full" value={filters.searchType} onValueChange={setFilter('searchType')} options={SEARCH_FIELD_OPTIONS} /></Field>
        <Field label="From"><DateInput value={filters.fromDate} onValueChange={setFilter('fromDate')} /></Field>
        <Field label="To"><DateInput value={filters.toDate} onValueChange={setFilter('toDate')} /></Field>
        <Field label="Status"><SelectBox value={filters.status} onValueChange={setFilter('status')} options={STATUS_OPTIONS} /></Field>

        <div className={`field-half ${BUTTON_CELL}`}>
          <Button variant="default" className="tw:w-full" onClick={onSearch}><Search /> Search</Button>
        </div>
      </FieldGrid>
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        {hasFilters(filters) && <Button onClick={() => onFiltersChange(NO_FILTERS)}>Clear Filters</Button>}
        <Button variant="success" onClick={onBulkLeoZip}><FolderOpen /> Bulk LEO Zip</Button>
        <Button variant="success" onClick={() => onAction('new')}><Plus /> New Job</Button>
        <Button variant="success" onClick={() => onAction('import-file', 'flat')}><FileText /> Read Flat File</Button>
        <FileButton variant="success" accept=".xlsx,.xls,.csv" onFiles={createJobFromExcel}><FileSpreadsheet /> Create Job from Excel</FileButton>
        <ActionMenu items={SAMPLE_MENU} className="tw:w-72" trigger={<Button variant="warning"><Download /> Download Sample <ChevronDown /></Button>} />
      </div>
    </div>
  );
}
