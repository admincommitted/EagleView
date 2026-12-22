import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, FileText, Package, RotateCcw, Search, Undo2, UserPlus } from 'lucide-react';
import { errorMessage } from '@/services/axiosInstance';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, DateInput, Field, Input, SelectBox, Tabs, TabsList, TabsTrigger } from '@/components/ui';
import { purchaseApi } from './PurchaseParts/purchaseApi';
import AssetDialog from './PurchaseParts/AssetDialogs';
import AssetHistoryTab from './PurchaseParts/AssetHistoryTab';
import PageHeader from './PurchaseParts/PageHeader';
import { AssetDirectoryTable, AssetInwardTable } from './PurchaseParts/assetTables';
import { ASSET_STATUS_OPTIONS, NO_ASSET_FILTERS, assetsToExcel, filterAssets, inwardRows } from './PurchaseParts/assetStock';

const TABS = [
  { value: 'GRN', label: 'Stock Inward (GRN)' },
  { value: 'DIRECTORY', label: 'Asset Directory', heading: 'ASSET DIRECTORY' },
  { value: 'HISTORY', label: 'Assignment History' },
  { value: 'DISCARDED', label: 'Discarded Assets', heading: 'DISCARDED ASSETS' },
];

const isOnTab = (asset, tab) => (tab === 'DIRECTORY' ? asset.status !== 'DISCARDED' : asset.status === 'DISCARDED');

/** From / To (inward date), Status, Department, search and the Excel of what is shown. */
function AssetFilters({ filters, setFilters, departments, showStatus, onExcel }) {
  const set = (key) => (value) => setFilters((current) => ({ ...current, [key]: value }));
  const filtered = Object.keys(NO_ASSET_FILTERS).some((key) => filters[key] !== NO_ASSET_FILTERS[key]);
  return (
    <div className="tw:flex tw:flex-wrap tw:items-end tw:gap-3 tw:rounded-md tw:border tw:border-border tw:bg-card tw:p-2.5">
      <Field label="Inward From" layout="col"><DateInput value={filters.from} onValueChange={set('from')} /></Field>
      <Field label="To" layout="col"><DateInput value={filters.to} onValueChange={set('to')} /></Field>
      {showStatus && <Field label="Status" layout="col"><SelectBox className="tw:w-32" options={ASSET_STATUS_OPTIONS} value={filters.status} onValueChange={set('status')} /></Field>}
      <Field label="Department" layout="col">
        <SelectBox className="tw:w-40" clearable clearLabel="All" placeholder="All" options={departments} value={filters.department} onValueChange={(value) => set('department')(value || '')} />
      </Field>
      <Field label="Search" layout="col">
        <Input leftIcon={Search} data-allow-text="" className="tw:w-full tw:sm:w-[260px]" placeholder="Code, name, person..." value={filters.search}
          onChange={(event) => set('search')(event.target.value)} />
      </Field>
      {filtered && <Button onClick={() => setFilters(NO_ASSET_FILTERS)}><RotateCcw /> Clear</Button>}
      <Button className="tw:ml-auto" onClick={onExcel}><Download className="tw:text-success" /> Export Excel</Button>
    </div>
  );
}

export default function AssetManagement() {
  const [assets, setAssets] = useState([]);
  const [approvedPOs, setApprovedPOs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('GRN');
  const [filters, setFilters] = useState(NO_ASSET_FILTERS);
  const [ticked, setTicked] = useState([]);
  const [dialog, setDialog] = useState(null);

  const loadAssets = async () => {
    setLoading(true);
    try {
      setAssets(await purchaseApi.assets());
    } catch (error) {
      console.error(errorMessage(error));
    }
    setLoading(false);
  };

  const loadApprovedPOs = async () => {
    try {
      const purchaseOrders = await purchaseApi.purchaseOrders();
      setApprovedPOs(purchaseOrders.filter((po) => po.status === 'Approved'));
    } catch (error) {
      console.error(errorMessage(error));
    }
  };

  useEffect(() => {
    loadAssets();
    loadApprovedPOs();
  }, []);

  // every unit still to come on the PO line becomes its own asset
  const receiveItem = async ({ item, toReceive }) => {
    try {
      const reply = await purchaseApi.receiveAssetUnits(item.id);
      toast.success(`${reply.created} unit(s) of ${item.itemName} added to stock (${reply.units} in all)`);
      await loadAssets();
      loadApprovedPOs();
      setActiveTab('DIRECTORY');
    } catch (error) {
      toast.error(errorMessage(error) || `Could not add the ${toReceive} unit(s) to stock`);
    }
  };

  const changeTab = (tab) => { setActiveTab(tab); setTicked([]); };
  const dialogSaved = () => { setDialog(null); setTicked([]); loadAssets(); };

  const inward = inwardRows(approvedPOs, assets);
  const tabAssets = assets.filter((asset) => isOnTab(asset, activeTab));
  const shownAssets = filterAssets(tabAssets, activeTab === 'DIRECTORY' ? filters : { ...filters, status: 'ALL' });
  const departments = useMemo(
    () => [...new Set(assets.map((asset) => String(asset.assignedDepartment || '').trim()).filter(Boolean))].sort(),
    [assets],
  );
  const tab = TABS.find((entry) => entry.value === activeTab);
  const tickedAssets = shownAssets.filter((asset) => ticked.includes(asset.id));
  const selection = activeTab === 'DIRECTORY' ? {
    keys: tickedAssets.map((asset) => asset.id),
    onToggle: (id) => setTicked((current) => (current.includes(id) ? current.filter((key) => key !== id) : [...current, id])),
    onToggleAll: () => setTicked(tickedAssets.length === shownAssets.length ? [] : shownAssets.map((asset) => asset.id)),
  } : undefined;
  const assignedTicked = tickedAssets.filter((asset) => asset.status === 'ASSIGNED');

  const exportExcel = async () => {
    if (!shownAssets.length) { toast.error('Nothing to export'); return; }
    try {
      await assetsToExcel(shownAssets);
    } catch (error) {
      toast.error(`Could not make the Excel file: ${error.message}`);
    }
  };

  return (
    <div className="tw:flex tw:min-h-screen tw:flex-col tw:gap-4 tw:bg-page tw:p-3 tw:md:p-5">
      <PageHeader icon={Package} title="Asset & Stock Management" subtitle="Goods Receipt Note (GRN), Asset Assignment and History" />

      <Tabs value={activeTab} onValueChange={changeTab}>
        <TabsList className="tw:flex-wrap">
          {TABS.map((entry) => <TabsTrigger key={entry.value} value={entry.value} className="tw:font-bold">{entry.label}</TabsTrigger>)}
        </TabsList>
      </Tabs>

      {activeTab === 'GRN' && (
        <Card>
          <CardHeader><CardTitle>Pending Stock Inwards (Approved POs)</CardTitle></CardHeader>
          <CardContent>
            <AssetInwardTable rows={inward} onReceive={receiveItem} />
            {inward.length > 0 && <div className="tw:text-right tw:font-bold tw:text-muted-foreground">Total Count: {inward.length}</div>}
          </CardContent>
        </Card>
      )}

      {activeTab === 'HISTORY' && <AssetHistoryTab />}

      {(activeTab === 'DIRECTORY' || activeTab === 'DISCARDED') && (loading ? <div>Loading assets...</div> : (
        <>
          <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-3">
            <h3 className="tw:m-0 tw:text-sm tw:font-bold">{tab.heading}</h3>
            <Badge variant="info" className="tw:text-[11px]">Showing: {shownAssets.length} of {tabAssets.length}</Badge>
            {activeTab === 'DIRECTORY' && (
              <div className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:gap-2">
                <span className="tw:text-[11px] tw:text-muted-foreground">{tickedAssets.length ? `${tickedAssets.length} ticked` : 'Tick assets to work on several at once'}</span>
                <Button variant="default" disabled={!tickedAssets.length} onClick={() => setDialog({ kind: 'assign', assets: tickedAssets })}>
                  <UserPlus /> Assign Ticked
                </Button>
                <Button disabled={!assignedTicked.length} onClick={() => setDialog({ kind: 'return', assets: assignedTicked })}>
                  <Undo2 className="tw:text-warning" /> Return Ticked
                </Button>
                <Button disabled={!tickedAssets.length} onClick={() => setDialog({ kind: 'bill', assets: tickedAssets })}>
                  <FileText className="tw:text-primary" /> Upload Bill Ticked
                </Button>
              </div>
            )}
          </div>
          <AssetFilters filters={filters} setFilters={setFilters} departments={departments} showStatus={activeTab === 'DIRECTORY'} onExcel={exportExcel} />
          <Card>
            <CardContent className="tw:p-3 tw:md:p-5">
              <AssetDirectoryTable assets={shownAssets} selection={selection} onOpenDialog={(kind, asset) => setDialog({ kind, asset })} />
            </CardContent>
          </Card>
        </>
      ))}

      {dialog && <AssetDialog dialog={dialog} allAssets={assets} onClose={() => setDialog(null)} onSaved={dialogSaved} />}
    </div>
  );
}
