// Freight > SCMTR CSN - the register of Cargo Summary Notifications on the left and the one that is open on the right:
// the vessel call, its master and house BLs, the checks, the JSON files made and the replies of customs.
import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import askConfirm from '@/components/common/askConfirm';
import { Badge, Button, DataTable, Input, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { cn } from '@/lib/utils';
import { csnApi } from '../components/Csn/csnApi';
import CsnForm from '../components/Csn/CsnForm';
import { dayText, LIST_TABS, statusOf } from '../components/Csn/csnConfig';

const listColumns = (narrow) => [
  { key: 'jobNo', header: 'CSN job', className: 'tw:font-bold tw:whitespace-nowrap' },
  { key: 'direction', header: 'Cargo', cell: (row) => (row.direction === 'EXPORT' ? 'Export' : 'Import') },
  { key: 'masterBls', header: 'Master BL', cell: (row) => (row.masterBls || []).join(', ') || '-' },
  ...(narrow ? [] : [
    { key: 'vessel', header: 'Vessel / voyage', cell: (row) => [row.vesselName, row.voyageNo].filter(Boolean).join(' / ') || '-' },
    { key: 'customHouse', header: 'Custom house' },
    { key: 'houseCount', header: 'House BLs', align: 'right' },
  ]),
  { key: 'csnNo', header: 'CSN no', cell: (row) => (row.csnNo ? `${row.csnNo}${row.csnDate ? ' / ' + dayText(row.csnDate) : ''}` : '-') },
  { key: 'status', header: 'Status', cell: (row) => { const status = statusOf(row.status); return <Badge variant={status.variant}>{status.label}</Badge>; } },
];

// a saved CSN as a row of the register
const rowOf = (job) => {
  const masters = (job.masters || []).filter((master) => master.state !== 'DELETED');
  return {
    ...job,
    masterBls: masters.map((master) => master.blNo).filter(Boolean),
    masterCount: masters.length,
    houseCount: masters.reduce((total, master) => total + (master.houses || []).filter((house) => house.state !== 'DELETED').length, 0),
  };
};

export default function CsnFiling() {
  const [tab, setTab] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(null); // a CSN id, or 'new'
  const [hasUnsaved, setHasUnsaved] = useState(false);

  // opens another CSN (or closes this one); asks first when what is on screen was not saved
  const open = async (nextId) => {
    if (nextId === selectedId) return;
    if (hasUnsaved) {
      const leave = await askConfirm({ title: 'Leave without saving?', message: 'The changes on this CSN were not saved.', okLabel: 'Leave', cancelLabel: 'Stay', tone: 'warn' });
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
      const answer = await csnApi.list(filters);
      setRows(answer.data || []);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [tab, searchText]);

  // reloads on a tab change only: what is typed in the search box waits for the Search button
  useEffect(() => { load(); }, [tab]);

  // a saved CSN is put into the list at once (a new one on top), and stays the one that is open
  const afterSave = (job) => {
    setRows((current) => (current.some((one) => one.id === job.id) ? current.map((one) => (one.id === job.id ? rowOf(job) : one)) : [rowOf(job), ...current]));
    setSelectedId(job.id);
  };
  const afterDelete = (id) => {
    setRows((current) => current.filter((row) => row.id !== id));
    setHasUnsaved(false);
    setSelectedId(null);
  };

  return (
    <div className="tw:flex tw:h-full tw:flex-col tw:gap-2.5 tw:bg-page tw:px-4 tw:py-3">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
        <h2 className="tw:m-0 tw:text-[16px] tw:text-foreground">SCMTR CSN (Cargo Summary Notification)</h2>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList variant="pill">
            {LIST_TABS.map((listTab) => <TabsTrigger key={listTab.value} value={listTab.value} className="tw:font-semibold">{listTab.label}</TabsTrigger>)}
          </TabsList>
        </Tabs>
        <form onSubmit={(event) => { event.preventDefault(); load(); }} className="tw:flex tw:w-full tw:flex-wrap tw:items-center tw:gap-1.5 tw:md:w-auto">
          <Input leftIcon={Search} className="tw:w-full tw:md:w-[240px]" placeholder="BL no, CSN no, job no, vessel" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          <Button type="submit" variant="default">{loading ? 'Loading…' : 'Search'}</Button>
        </form>
        <Button variant="success" className="tw:ml-auto" onClick={() => open('new')}><Plus /> New CSN</Button>
      </div>

      <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-3 tw:lg:flex-row">
        <div className={cn('tw:min-w-0 tw:overflow-auto tw:rounded-md tw:border tw:border-border tw:bg-card', selectedId ? 'tw:lg:basis-[28%] tw:lg:shrink-0' : 'tw:flex-1')}>
          <DataTable
            columns={listColumns(Boolean(selectedId))}
            rows={rows}
            selectedKey={selectedId}
            onRowClick={(row) => open(row.id)}
            emptyText={loading ? 'Loading...' : 'No CSN here yet. "New CSN" starts one for a vessel call.'}
          />
        </div>
        {selectedId && (
          <div className="tw:relative tw:min-w-0 tw:flex-1 tw:overflow-auto tw:rounded-md tw:border tw:border-border tw:bg-page tw:p-3">
            <Button variant="ghost" size="icon" aria-label="Close" className="tw:absolute tw:top-2 tw:right-2" onClick={() => open(null)}><X /></Button>
            <CsnForm id={selectedId} onSaved={afterSave} onDeleted={afterDelete} onDirtyChange={setHasUnsaved} />
          </div>
        )}
      </div>
    </div>
  );
}
