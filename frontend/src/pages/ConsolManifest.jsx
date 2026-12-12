// Freight > Air Consol Manifest (CGM) - the register of consol manifests on the left (one per MAWB) and the one that is
// open on the right: the MAWB, its HAWB lines, the checks, the .cgm files made and the replies of customs.
import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { Badge, Button, DataTable, Input, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { cn } from '@/lib/utils';
import { consolManifestApi } from '../components/ConsolManifest/consolManifestApi';
import ManifestForm from '../components/ConsolManifest/ManifestForm';
import { dayText, LIST_TABS, mawbText, statusOf } from '../components/ConsolManifest/manifestConfig';

const listColumns = (narrow) => [
  { key: 'manifestNo', header: 'Manifest', className: 'tw:font-bold tw:whitespace-nowrap' },
  { key: 'mawbNo', header: 'MAWB', className: 'tw:whitespace-nowrap', cell: (row) => mawbText(row.mawbNo) },
  { key: 'flightNo', header: 'Flight', cell: (row) => row.flightNo || '-' },
  ...(narrow ? [] : [
    { key: 'ports', header: 'From / to', cell: (row) => `${row.originPort || '-'} / ${row.destinationPort || '-'}` },
    { key: 'houseCount', header: 'HAWBs', align: 'right' },
    { key: 'totalPackages', header: 'Pkgs', align: 'right', cell: (row) => row.totalPackages ?? '-' },
    { key: 'grossWeight', header: 'Gross wt', align: 'right', cell: (row) => (row.grossWeight != null ? Number(row.grossWeight).toFixed(3) : '-') },
    { key: 'customHouse', header: 'Custom house' },
  ]),
  { key: 'igmNo', header: 'IGM', cell: (row) => (row.igmNo ? `${row.igmNo}${row.igmDate ? ' / ' + dayText(row.igmDate) : ''}` : '-') },
  { key: 'status', header: 'Status', cell: (row) => { const status = statusOf(row.status); return <Badge variant={status.variant}>{status.label}</Badge>; } },
];

export default function ConsolManifest() {
  const [tab, setTab] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(null); // a manifest id, or 'new'
  const [hasUnsaved, setHasUnsaved] = useState(false);

  // opens another manifest (or closes this one); asks first when what is on screen was not saved
  const open = async (nextId) => {
    if (nextId === selectedId) return;
    if (hasUnsaved) {
      const leave = await askConfirm({ title: 'Leave without saving?', message: 'The changes on this manifest were not saved.', okLabel: 'Leave', cancelLabel: 'Stay', tone: 'warn' });
      if (!leave) return;
    }
    setHasUnsaved(false);
    setSelectedId(nextId);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const filters = { status: tab };
      if (searchText.trim()) filters.q = searchText.trim();
      const answer = await consolManifestApi.list(filters);
      setRows(answer.data || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [tab, searchText]);

  // reloads on a tab change only: what is typed in the search box waits for the Search button
  useEffect(() => { load(); }, [tab]);

  // a saved manifest is put into the list at once (a new one on top), and stays the one that is open
  const afterSave = (manifest) => {
    setRows((current) => {
      const row = { ...manifest, houseCount: (manifest.houses || []).filter((house) => house.state !== 'DELETED').length };
      return current.some((one) => one.id === manifest.id) ? current.map((one) => (one.id === manifest.id ? row : one)) : [row, ...current];
    });
    setSelectedId(manifest.id);
  };
  const afterDelete = (id) => {
    setRows((current) => current.filter((row) => row.id !== id));
    setHasUnsaved(false);
    setSelectedId(null);
  };

  return (
    <div className="tw:flex tw:h-full tw:flex-col tw:gap-2.5 tw:bg-page tw:px-4 tw:py-3">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
        <h2 className="tw:m-0 tw:text-[16px] tw:text-foreground">Air Consol Manifest (CGM)</h2>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList variant="pill">
            {LIST_TABS.map((listTab) => <TabsTrigger key={listTab.value} value={listTab.value} className="tw:font-semibold">{listTab.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <form onSubmit={(event) => { event.preventDefault(); load(); }} className="tw:flex tw:w-full tw:flex-wrap tw:items-center tw:gap-1.5 tw:md:w-auto">
          <Input leftIcon={Search} className="tw:w-full tw:md:w-[240px]" placeholder="MAWB no, manifest no, flight, IGM no" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          <Button type="submit" variant="default">{loading ? 'Loading…' : 'Search'}</Button>
        </form>
        <Button variant="success" className="tw:ml-auto" onClick={() => open('new')}><Plus /> New manifest</Button>
      </div>

      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-3 tw:lg:flex-row">
        <div className={cn('tw:min-w-0 tw:overflow-auto tw:rounded-md tw:border tw:border-border tw:bg-card', selectedId ? 'tw:lg:basis-[32%] tw:lg:shrink-0' : 'tw:flex-1')}>
          <DataTable
            columns={listColumns(Boolean(selectedId))}
            rows={rows}
            selectedKey={selectedId}
            onRowClick={(row) => open(row.id)}
            emptyText={loading ? 'Loading...' : 'No consol manifest here yet. "New manifest" starts one for an MAWB.'}
          />
        </div>
        {selectedId && (
          <div className="tw:relative tw:min-w-0 tw:flex-1 tw:overflow-auto tw:rounded-md tw:border tw:border-border tw:bg-page tw:p-3">
            <Button variant="ghost" size="icon" aria-label="Close" className="tw:absolute tw:top-2 tw:right-2" onClick={() => open(null)}><X /></Button>
            <ManifestForm id={selectedId} onSaved={afterSave} onDeleted={afterDelete} onDirtyChange={setHasUnsaved} />
          </div>
        )}
      </div>
    </div>
  );
}
