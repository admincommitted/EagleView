import { useRef } from 'react';
import { ChevronDown, Download, FileText, FolderOpen, Plus, Search, Table } from 'lucide-react';
import { ActionMenu, Button, DateInput, Field, FieldGrid, Input, SelectBox, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { BE_TYPE_OPTIONS, MODE_OPTIONS, SEARCH_FIELD_OPTIONS } from './jobList';
import { downloadSampleFile, SAMPLE_FILES } from './sampleFiles';

const SAMPLE_MENU = SAMPLE_FILES.map((sample) => ({
  label: sample.label,
  description: `for ${sample.usedBy}`,
  icon: Download,
  onSelect: () => downloadSampleFile(sample),
}));

export default function QueryToolbar({ draft, onDraftChange, onSearch, viewMode, onViewModeChange, onNewJob, onReadFile, onBulkOocZip }) {
  // Kept outside state: typing in the box would otherwise redraw the whole job list on every key.
  const searchTerm = useRef(draft.searchTerm);
  const setDraft = (key) => (value) => onDraftChange({ ...draft, [key]: value });
  const search = () => onSearch({ ...draft, searchTerm: searchTerm.current });

  return (
    <div className="tw:flex tw:flex-col tw:gap-2 tw:rounded-sm tw:border tw:border-border tw:bg-page tw:px-3 tw:py-2">
      <FieldGrid>
        <Field half label="Mode"><SelectBox className="tw:w-full" value={draft.mode} onValueChange={setDraft('mode')} options={MODE_OPTIONS} /></Field>
        <Field label="BE Type"><SelectBox className="tw:w-full" value={draft.beType} onValueChange={setDraft('beType')} options={BE_TYPE_OPTIONS} /></Field>
        <Field label="Search In"><SelectBox className="tw:w-full" value={draft.searchType} onValueChange={setDraft('searchType')} options={SEARCH_FIELD_OPTIONS} /></Field>
        <Field label="Search Term">
          <Input
            leftIcon={Search}
            placeholder="Enter search term..."
            defaultValue={draft.searchTerm}
            onChange={(event) => { searchTerm.current = event.target.value; }}
            onKeyDown={(event) => event.key === 'Enter' && search()}
          />
        </Field>
        <Field label="From"><DateInput value={draft.fromDate} onValueChange={setDraft('fromDate')} /></Field>
        <Field label="To"><DateInput value={draft.toDate} onValueChange={setDraft('toDate')} /></Field>
        {/* half a box on a compact screen: the 6 filters and Search fit one line */}
        <div className="field-half tw:flex tw:items-end tw:gap-2 tw:pt-2">
          <Button variant="default" className="tw:w-full" onClick={search}><Search /> Search</Button>
        </div>
      </FieldGrid>

      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <Tabs value={viewMode} onValueChange={onViewModeChange}>
          <TabsList variant="pill">
            <TabsTrigger value="list" className="tw:text-[11px]">List View</TabsTrigger>
            <TabsTrigger value="dsr" className="tw:text-[11px]"><Table /> Excel DSR</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="success" onClick={onBulkOocZip}><FolderOpen /> Bulk OOC Zip</Button>
        <Button variant="success" onClick={onNewJob}><Plus /> New Job</Button>
        <Button variant="success" onClick={() => onReadFile('flat')}><FileText /> Read Flat File</Button>
        <Button variant="success" onClick={() => onReadFile('xml')}><FileText /> Read XML</Button>
        <ActionMenu items={SAMPLE_MENU} trigger={<Button variant="warning"><Download /> Download Sample <ChevronDown /></Button>} />
      </div>
    </div>
  );
}
